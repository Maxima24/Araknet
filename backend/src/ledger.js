// SQLite storage. The idempotency guarantee lives in the schema: the
// (session_id, message_n, role) primary key makes a duplicate charge a constraint
// violation, not a code path. One payment = one state machine: PENDING → SETTLED | FAILED.
import Database from "better-sqlite3";
import { config } from "./config.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS payments (
  user_id         TEXT NOT NULL,
  session_id      TEXT NOT NULL,
  message_n       INTEGER NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('answer','commission','topup','refund','smoke','wallet_in','wallet_out','commission_ext')),
  payment_hash    TEXT UNIQUE,
  invoice         TEXT,
  preimage        TEXT,
  amount_shannons TEXT NOT NULL,
  qa_sha256       TEXT,
  answer          TEXT,
  status          TEXT NOT NULL CHECK (status IN ('PENDING','SETTLED','FAILED')),
  result_json     TEXT,
  created_at      INTEGER NOT NULL,
  settled_at      INTEGER,
  PRIMARY KEY (session_id, message_n, role)
);
CREATE TABLE IF NOT EXISTS balances (
  user_id      TEXT PRIMARY KEY,
  answers_left INTEGER NOT NULL CHECK (answers_left >= 0)
);
-- Channels to nodes that aren't ours (Amendment 3, ways into CKB). Our side's balance when the
-- channel opened is the baseline the books measure outside money against. Before a channel is
-- ready no payment can move, so the last reading taken before ready is exact; "late" marks a
-- channel first seen already ready, whose opening balance had to be read then.
CREATE TABLE IF NOT EXISTS external_channels (
  channel_id    TEXT PRIMARY KEY,
  node          TEXT NOT NULL,
  peer_pubkey   TEXT NOT NULL,
  opening_local TEXT NOT NULL,
  ready         INTEGER NOT NULL DEFAULT 0,
  late          INTEGER NOT NULL DEFAULT 0,
  recorded_at   INTEGER NOT NULL
);
-- A user who arrived through an outside reseller: that reseller earns the commission on each
-- of the user's answers. First code wins and never changes.
CREATE TABLE IF NOT EXISTS referrals (
  user_id    TEXT PRIMARY KEY,
  code       TEXT NOT NULL,
  pubkey     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);`;

const PAYMENT_COLUMNS =
  "user_id, session_id, message_n, role, payment_hash, invoice, preimage, amount_shannons, qa_sha256, answer, status, result_json, created_at, settled_at";

// SQLite can't change a CHECK constraint in place: a ledger made before the new roles existed
// is rebuilt once, inside one transaction, keeping every row.
function migrateRoles(d) {
  const sql = d.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='payments'").get()?.sql ?? "";
  if (!sql || sql.includes("'wallet_in'")) return;
  const create = SCHEMA.slice(SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS payments"), SCHEMA.indexOf(");") + 2)
    .replace("CREATE TABLE IF NOT EXISTS payments", "CREATE TABLE payments_next");
  d.transaction(() => {
    d.exec(create);
    d.exec(`INSERT INTO payments_next (${PAYMENT_COLUMNS}) SELECT ${PAYMENT_COLUMNS} FROM payments`);
    d.exec("DROP TABLE payments");
    d.exec("ALTER TABLE payments_next RENAME TO payments");
  })();
}

let db;
export function openLedger() {
  if (db) return db;
  db = new Database(config.dbPath);
  db.pragma("journal_mode = WAL"); // multi-process readers (failure lab) see commits live
  db.pragma("busy_timeout = 5000");
  migrateRoles(db);
  db.exec(SCHEMA);
  return db;
}

// Returns true if inserted, false if the (session, message, role) row already exists.
export function insertPending(row) {
  try {
    openLedger()
      .prepare(
        `INSERT INTO payments (user_id, session_id, message_n, role, payment_hash, invoice,
         preimage, amount_shannons, qa_sha256, answer, status, created_at)
         VALUES (@userId, @sessionId, @messageN, @role, @paymentHash, @invoice,
         @preimage, @amountShannons, @qaSha256, @answer, 'PENDING', @createdAt)`,
      )
      .run({ qaSha256: null, answer: null, ...row, createdAt: Date.now() });
    return true;
  } catch (e) {
    if (String(e.code).startsWith("SQLITE_CONSTRAINT")) return false;
    throw e;
  }
}

export const getRow = (sessionId, messageN, role) =>
  openLedger()
    .prepare("SELECT * FROM payments WHERE session_id=? AND message_n=? AND role=?")
    .get(sessionId, messageN, role);

export function markTerminal(sessionId, messageN, role, status, resultJson) {
  openLedger()
    .prepare("UPDATE payments SET status=?, result_json=?, settled_at=? WHERE session_id=? AND message_n=? AND role=?")
    .run(status, JSON.stringify(resultJson ?? null), Date.now(), sessionId, messageN, role);
}

// Retry path (runbook §3.2: never re-send a Failed hash — mint a fresh invoice).
export function retryWith(sessionId, messageN, role, { paymentHash, invoice, preimage }) {
  openLedger()
    .prepare(
      `UPDATE payments SET payment_hash=?, invoice=?, preimage=?, status='PENDING',
       result_json=NULL, settled_at=NULL, created_at=? WHERE session_id=? AND message_n=? AND role=?`,
    )
    .run(paymentHash, invoice, preimage, Date.now(), sessionId, messageN, role);
}

// SETTLED answer + balance debit of `answers` (the model's price), atomically.
export function settleAnswer(sessionId, messageN, userId, resultJson, answers = 1) {
  const d = openLedger();
  d.transaction(() => {
    markTerminal(sessionId, messageN, "answer", "SETTLED", resultJson);
    const r = d
      .prepare("UPDATE balances SET answers_left = answers_left - ? WHERE user_id=? AND answers_left >= ?")
      .run(answers, userId, answers);
    if (r.changes !== 1) throw new Error(`debit for ${userId} changed ${r.changes} rows`);
  })();
}

export const pendingRows = () => openLedger().prepare("SELECT * FROM payments WHERE status='PENDING'").all();

export const settledAnswersMissingCommission = () =>
  openLedger()
    .prepare(
      `SELECT a.* FROM payments a WHERE a.role='answer' AND a.status='SETTLED' AND NOT EXISTS
       (SELECT 1 FROM payments c WHERE c.role IN ('commission','commission_ext') AND c.session_id=a.session_id AND c.message_n=a.message_n)`,
    )
    .all();

export const receipts = (userId) =>
  userId
    ? openLedger().prepare("SELECT * FROM payments WHERE user_id=? ORDER BY created_at").all(userId)
    : openLedger().prepare("SELECT * FROM payments ORDER BY created_at").all();

// The latest settled payments of a role, newest first (for the public status panel).
export const recentSettled = (role, limit) =>
  openLedger()
    .prepare(
      "SELECT created_at, settled_at FROM payments WHERE role=? AND status='SETTLED' AND settled_at IS NOT NULL ORDER BY settled_at DESC LIMIT ?",
    )
    .all(role, limit);

export const countSettled = (role) =>
  openLedger().prepare("SELECT COUNT(*) AS n FROM payments WHERE role=? AND status='SETTLED'").get(role).n;

// BigInt-safe sum of SETTLED amounts for a role.
export const settledTotal = (role) =>
  openLedger()
    .prepare("SELECT amount_shannons FROM payments WHERE role=? AND status='SETTLED'")
    .all(role)
    .reduce((s, r) => s + BigInt(r.amount_shannons), 0n);

export const answersLeft = (userId) =>
  openLedger().prepare("SELECT answers_left FROM balances WHERE user_id=?").get(userId)?.answers_left ?? 0;

export function creditAnswers(userId, n) {
  openLedger()
    .prepare(
      `INSERT INTO balances (user_id, answers_left) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET answers_left = answers_left + excluded.answers_left`,
    )
    .run(userId, n);
  return answersLeft(userId);
}

export function zeroAnswers(userId) {
  const prior = answersLeft(userId);
  openLedger().prepare("UPDATE balances SET answers_left = 0 WHERE user_id=?").run(userId);
  return prior;
}

export const getByHash = (paymentHash) =>
  openLedger().prepare("SELECT * FROM payments WHERE payment_hash=?").get(paymentHash);

// Settled rows of a role with their stored payment result (fees live there).
export const settledRows = (role) =>
  openLedger().prepare("SELECT * FROM payments WHERE role=? AND status='SETTLED'").all(role);

// Move a PENDING row to a terminal status exactly once. Returns false if it was already terminal,
// so a second poller, a retry or a restart can never apply the same outcome twice.
function finishOnce(d, row, status, resultJson) {
  return (
    d
      .prepare(
        "UPDATE payments SET status=?, result_json=?, settled_at=? WHERE session_id=? AND message_n=? AND role=? AND status='PENDING'",
      )
      .run(status, JSON.stringify(resultJson ?? null), Date.now(), row.session_id, row.message_n, row.role).changes === 1
  );
}

// A wallet top-up was paid: SETTLED and the answers credited, in one transaction, once.
export function settleWalletIn(row, resultJson, answers) {
  const d = openLedger();
  return d.transaction(() => {
    if (!finishOnce(d, row, "SETTLED", resultJson)) return false;
    creditAnswers(row.user_id, answers);
    return true;
  })();
}

// A payout to the user's wallet: the answers leave the balance when the row is written, so
// they can't be spent while the payment is in flight. Returns false if the balance is short
// or the invoice was used before.
export function reserveWalletOut(row, answers) {
  const d = openLedger();
  return d.transaction(() => {
    const r = d
      .prepare("UPDATE balances SET answers_left = answers_left - ? WHERE user_id=? AND answers_left >= ?")
      .run(answers, row.userId, answers);
    if (r.changes !== 1) return false;
    if (!insertPending(row)) throw Object.assign(new Error("invoice already used"), { reused: true });
    return true;
  })();
}

// Terminal outcome of a payout: a failed one gives the reserved answers back, once.
export function finishWalletOut(row, status, resultJson, answers) {
  const d = openLedger();
  return d.transaction(() => {
    if (!finishOnce(d, row, status, resultJson)) return false;
    if (status === "FAILED") creditAnswers(row.user_id, answers);
    return true;
  })();
}

export const finishPending = (row, status, resultJson) => finishOnce(openLedger(), row, status, resultJson);

// Keysend: the payment hash is only known once the node has accepted the payment.
export function recordHash(row, paymentHash, preimage) {
  openLedger()
    .prepare("UPDATE payments SET payment_hash=?, preimage=? WHERE session_id=? AND message_n=? AND role=?")
    .run(paymentHash, preimage ?? null, row.session_id, row.message_n, row.role);
}

// --- channels to outside nodes ---
export function noteExternalChannel({ channelId, node, peerPubkey, local, ready }) {
  const d = openLedger();
  const prior = d.prepare("SELECT * FROM external_channels WHERE channel_id=?").get(channelId);
  if (!prior) {
    d.prepare(
      "INSERT INTO external_channels (channel_id, node, peer_pubkey, opening_local, ready, late, recorded_at) VALUES (?,?,?,?,?,?,?)",
    ).run(channelId, node, peerPubkey, String(local), ready ? 1 : 0, ready ? 1 : 0, Date.now());
  } else if (!prior.ready && !ready) {
    // still opening: the newest reading before ready is the opening balance
    d.prepare("UPDATE external_channels SET opening_local=?, recorded_at=? WHERE channel_id=?").run(String(local), Date.now(), channelId);
  } else if (!prior.ready) {
    // now ready: keep the reading taken while it was opening — a payment may already have crossed
    d.prepare("UPDATE external_channels SET ready=1 WHERE channel_id=?").run(channelId);
  }
}
export const externalChannels = () => openLedger().prepare("SELECT * FROM external_channels").all();

// --- outside resellers ---
export function setReferral(userId, code, pubkey) {
  openLedger()
    .prepare("INSERT OR IGNORE INTO referrals (user_id, code, pubkey, created_at) VALUES (?,?,?,?)")
    .run(userId, code, pubkey, Date.now());
  return getReferral(userId);
}
export const getReferral = (userId) => openLedger().prepare("SELECT * FROM referrals WHERE user_id=?").get(userId);

// A FAILED outside commission that moved no money goes back to PENDING for a fresh keysend.
export function reopenForRetry(row) {
  return (
    openLedger()
      .prepare(
        `UPDATE payments SET status='PENDING', payment_hash=NULL, preimage=NULL, result_json=NULL, settled_at=NULL, created_at=?
         WHERE session_id=? AND message_n=? AND role=? AND status='FAILED'`,
      )
      .run(Date.now(), row.session_id, row.message_n, row.role).changes === 1
  );
}

export const rowsWith = (role, status) =>
  openLedger().prepare("SELECT * FROM payments WHERE role=? AND status=?").all(role, status);
