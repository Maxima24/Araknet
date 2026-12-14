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
  role            TEXT NOT NULL CHECK (role IN ('answer','commission','topup','refund','smoke')),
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
);`;

let db;
export function openLedger() {
  if (db) return db;
  db = new Database(config.dbPath);
  db.pragma("journal_mode = WAL"); // multi-process readers (failure lab) see commits live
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
       (SELECT 1 FROM payments c WHERE c.role='commission' AND c.session_id=a.session_id AND c.message_n=a.message_n)`,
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
