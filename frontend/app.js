"use strict";

/* ---------- identity & session ----------
   userId survives reloads; sessionId is fresh per page load.
   messageN starts at 1 per session and only advances when a slot is
   actually consumed (success) or deliberately abandoned after a
   settlement failure, so retries can never double-charge. */
const userId = localStorage.araknetUser ??= "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let sessionId = newSessionId();
let nextN = 1;
let busy = false;
let messages = []; // completed turns this session: {role:"user"|"bot", text, ref?}

function newSessionId() { return userId + "." + Date.now().toString(36); }

/* Conversation survives an accidental reload (same tab only). `guardN`
   reserves a slot before the request leaves, so a reload mid-request can
   never reuse a slot the server may already have consumed. */
const SAVE_KEY = "araknetChat";
function save(guardN) {
  try {
    sessionStorage.setItem(SAVE_KEY, JSON.stringify({
      sessionId,
      nextN: Math.max(nextN, (guardN ?? 0) + 1),
      messages,
    }));
  } catch { /* storage full or blocked: the chat just won't survive a reload */ }
}

const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- api ---------- */
async function api(path, body) {
  const res = await fetch(path, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
    : undefined);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Raw server detail is for the console only — never for the chat.
    console.debug("api", path, res.status, data.error);
    const e = new Error(data.error?.message || "HTTP " + res.status);
    e.cls = data.error?.class;
    throw e;
  }
  return data;
}

/* ---------- small ui helpers ---------- */
let toastTimer;
function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

let answersLeft = null;
function setLeft(n) {
  answersLeft = n;
  $("left").textContent = n;
  $("counter").classList.toggle("zero", n === 0);
}

function scrollToEnd(el) {
  el.scrollIntoView({ block: "end", behavior: reducedMotion.matches ? "auto" : "smooth" });
}

function addMsg(kind) {
  $("welcome").hidden = true;
  const m = document.createElement("div");
  m.className = "msg " + kind;
  const b = document.createElement("div");
  b.className = "bubble";
  m.appendChild(b);
  $("chat").appendChild(m);
  return m;
}

function addUserBubble(text) {
  const m = addMsg("user");
  m.querySelector(".bubble").textContent = text;
  scrollToEnd(m);
}

const THINKING = '<span class="dots" role="img" aria-label="Thinking"><i></i><i></i><i></i></span>';

function addThinking() {
  const m = addMsg("bot");
  m.querySelector(".bubble").innerHTML = THINKING;
  scrollToEnd(m);
  return m;
}

/* ---------- ask flow ---------- */
function setBusy(b) {
  busy = b;
  $("send").disabled = b;
}

/* Wordless check: the consumer sees a quiet tick, nothing more. */
function addChip(holder, ref) {
  if (!ref) return;
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "chip";
  chip.title = "Verified";
  chip.setAttribute("aria-label", "Verified");
  chip.innerHTML = '<span class="tick">&#10003;</span>';
  chip.onclick = () => openProof(ref);
  holder.appendChild(chip);
}

function renderAnswer(holder, r) {
  const bubble = holder.querySelector(".bubble");
  bubble.textContent = r.answer;
  bubble.classList.add("reveal");
  addChip(holder, r.receipt?.paymentHash);
  scrollToEnd(holder);
}

/* If a turn didn't complete, hand the question back so one keypress resends it. */
function restoreDraft(question) {
  if (input.value.trim()) return;
  input.value = question;
  autosize();
}

function renderRetry(holder, question, n) {
  holder.classList.remove("bot");
  holder.innerHTML = "";
  const card = document.createElement("div");
  card.className = "oops";
  const text = document.createElement("span");
  text.textContent = "That one's on us — you weren't charged. Try again.";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "retry";
  btn.textContent = "Retry";
  btn.onclick = async () => {
    if (busy) return;
    setBusy(true);
    holder.classList.add("bot");
    holder.innerHTML = '<div class="bubble">' + THINKING + "</div>";
    try { await sendQuestion(question, n, holder); }
    finally { setBusy(false); }
  };
  card.append(text, btn);
  holder.appendChild(card);
  scrollToEnd(holder);
}

function nudgeTopup() {
  const m = addMsg("bot");
  m.innerHTML = "";
  const card = document.createElement("div");
  card.className = "nudge";
  const text = document.createElement("span");
  text.textContent = "You're out of answers.";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Top up";
  btn.onclick = () => $("topup-sheet").showModal();
  card.append(text, btn);
  m.appendChild(card);
  scrollToEnd(m);
  $("topup-sheet").showModal();
}

function sysError(text) {
  const d = document.createElement("div");
  d.className = "sys err";
  d.textContent = text;
  $("chat").appendChild(d);
  scrollToEnd(d);
}

async function sendQuestion(question, n, holder) {
  try {
    const r = await api("/api/ask", { userId, sessionId, messageN: n, question });
    if (n >= nextN) nextN = n + 1;
    messages.push({ role: "user", text: question }, { role: "bot", text: r.answer, ref: r.receipt?.paymentHash });
    save();
    renderAnswer(holder, r);
    setLeft(r.answersLeft);
  } catch (e) {
    console.debug("ask", e.cls || "transport", e.message);
    if (e.cls === "refusal") {           // 402: the slot was not consumed, reuse n
      holder.remove();
      setLeft(0);
      restoreDraft(question);
      nudgeTopup();
    } else if (e.cls === "settlement") { // 502: not charged; retry reuses the same n
      if (n === nextN) nextN = n + 1;    // new questions take a fresh slot meanwhile
      renderRetry(holder, question, n);
    } else {                             // transport / network: nothing consumed
      holder.remove();
      restoreDraft(question);
      sysError("Can't reach Araknet right now — give it a moment and try again.");
    }
  }
}

$("composer").onsubmit = async (ev) => {
  ev.preventDefault();
  const question = input.value.trim();
  if (!question || busy) return;
  const n = nextN;
  input.value = "";
  autosize();
  addUserBubble(question);
  const holder = addThinking();
  setBusy(true);
  save(n); // reserve the slot before the request leaves
  try { await sendQuestion(question, n, holder); }
  finally {
    setBusy(false);
    input.focus();
  }
};

/* composer: Enter sends, Shift+Enter makes a newline; textarea grows */
const input = $("q");
function autosize() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 160) + "px";
}
input.addEventListener("input", autosize);
input.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) {
    ev.preventDefault();
    $("composer").requestSubmit();
  }
});

/* ---------- top up ---------- */
$("topup-btn").onclick = () => $("topup-sheet").showModal();
for (const pack of document.querySelectorAll(".pack")) {
  pack.onclick = async () => {
    const answers = Number(pack.dataset.answers);
    pack.disabled = true;
    try {
      const r = await api("/api/topup", { userId, answers });
      setLeft(r.answersLeft);
      $("topup-sheet").close();
      toast(answers + " answers added");
    } catch (e) {
      toast("Top-up failed — try again");
    } finally {
      pack.disabled = false;
    }
  };
}

/* ---------- menu ---------- */
const menu = $("menu");
const menuBtn = $("menu-btn");
menuBtn.onclick = (ev) => {
  ev.stopPropagation();
  const open = menu.hidden;
  menu.hidden = !open;
  menuBtn.setAttribute("aria-expanded", String(open));
};
document.addEventListener("click", () => { menu.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); });
menu.addEventListener("click", (ev) => {
  const act = ev.target.dataset?.act;
  if (!act) return;
  menu.hidden = true;
  if (act === "new") newConversation();
  if (act === "proof") openProof();
  if (act === "cashout") openCashout();
});

function newConversation() {
  sessionId = newSessionId();
  nextN = 1;
  messages = [];
  sessionStorage.removeItem(SAVE_KEY);
  $("chat").innerHTML = "";
  $("welcome").hidden = false;
  input.focus();
}

/* ---------- cash out ---------- */
function openCashout() {
  const dlg = $("cashout-dialog");
  const text = $("cashout-text");
  const confirmBtn = $("cashout-confirm");
  if (!answersLeft) {
    text.textContent = "You have no unused answers to return.";
    confirmBtn.hidden = true;
  } else {
    text.textContent = "Return your " + answersLeft + " unused answer" + (answersLeft === 1 ? "" : "s") + "?";
    confirmBtn.hidden = false;
  }
  dlg.showModal();
}

$("cashout-confirm").onclick = async () => {
  const btn = $("cashout-confirm");
  const n = answersLeft;
  btn.disabled = true;
  try {
    await api("/api/cashout", { userId });
    setLeft(0);
    $("cashout-text").textContent =
      "Done — your " + n + " unused answer" + (n === 1 ? "" : "s") + " were returned. " +
      "The exact figures are in the proof panel.";
    btn.hidden = true;
  } catch (e) {
    $("cashout-text").textContent = e.cls === "refusal"
      ? "You have no unused answers to return."
      : "Couldn't cash out right now — try again.";
    btn.hidden = true;
  } finally {
    btn.disabled = false;
  }
};

/* ---------- proof panel ---------- */
function copyCell(td, full) {
  td.classList.add("copyable");
  td.title = full;
  td.onclick = async () => {
    try { await navigator.clipboard.writeText(full); toast("Copied"); }
    catch { toast("Press ⌘C to copy: value is selected"); getSelection().selectAllChildren(td); }
  };
}

function truncated(v) {
  if (!v) return null;
  return v.length > 20 ? v.slice(0, 12) + "…" + v.slice(-4) : v;
}

function reconRow(label, value) {
  const row = document.createElement("div");
  row.className = "row";
  const l = document.createElement("span");
  l.textContent = label;
  const r = document.createElement("span");
  r.textContent = value;
  row.append(l, r);
  return row;
}

async function openProof(focusHash) {
  const dlg = $("proof");
  const tbody = $("rtable").querySelector("tbody");
  const recon = $("recon");
  tbody.innerHTML = "";
  recon.textContent = "Loading…";
  dlg.showModal();

  let receipts, rec;
  try {
    [{ receipts }, rec] = await Promise.all([
      api("/api/receipts?userId=" + encodeURIComponent(userId)),
      api("/api/reconcile"),
    ]);
  } catch {
    recon.textContent = "Couldn't load proof data right now.";
    return;
  }

  receipts.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  let hotRow = null;
  for (const r of receipts) {
    const tr = document.createElement("tr");
    for (const v of [r.role, Number(r.amount_shannons).toLocaleString("en-US"), r.status]) {
      const td = document.createElement("td");
      td.textContent = v ?? "—";
      tr.appendChild(td);
    }
    tr.children[2].className = r.status === "SETTLED" ? "status-ok" : "status-warn";
    for (const full of [r.payment_hash, r.preimage]) {
      const td = document.createElement("td");
      td.textContent = truncated(full) ?? "—";
      if (full) copyCell(td, full);
      tr.appendChild(td);
    }
    if (focusHash && r.payment_hash === focusHash) { tr.className = "hot"; hotRow = tr; }
    tbody.appendChild(tr);
  }

  recon.innerHTML = "";
  recon.append(
    reconRow("user spend", rec.userSpend + " shannons"),
    reconRow("service receipts", rec.serviceReceipts),
    reconRow("reseller receipts", rec.resellerReceipts),
    reconRow("refunds", rec.refunds),
  );
  if (rec.smokeTestSpend != null) recon.append(reconRow("self-test spend", rec.smokeTestSpend));
  if (rec.channelDeltas) {
    recon.append(
      reconRow("channel delta: paymaster", rec.channelDeltas.paymaster),
      reconRow("channel delta: service", rec.channelDeltas.service),
      reconRow("channel delta: reseller", rec.channelDeltas.reseller),
    );
  } else {
    recon.append(reconRow("channel deltas", "unavailable"));
  }
  const badge = document.createElement("div");
  badge.className = "balanced " + (rec.balanced ? "yes" : "no");
  badge.textContent = rec.balanced ? "BALANCED ✔" : "NOT BALANCED ✘";
  recon.appendChild(badge);

  if (hotRow) hotRow.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
}

/* dialogs: generic close buttons; closing any dialog hands focus back to the composer */
for (const btn of document.querySelectorAll("dialog [data-close]")) {
  btn.onclick = () => btn.closest("dialog").close();
}
for (const dlg of document.querySelectorAll("dialog")) {
  dlg.addEventListener("close", () => input.focus());
}

/* Escape closes the menu too (dialogs handle Escape natively) */
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && !menu.hidden) {
    menu.hidden = true;
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.focus();
  }
});

/* ---------- boot ---------- */
/* Warm the balance fetch immediately so the counter fills right after first paint. */
api("/api/balance/" + encodeURIComponent(userId))
  .then((b) => setLeft(b.answersLeft))
  .catch(() => { $("left").textContent = "—"; });

/* Restore this tab's conversation after an accidental reload. */
try {
  const s = JSON.parse(sessionStorage.getItem(SAVE_KEY));
  if (s && typeof s.sessionId === "string" && s.sessionId.startsWith(userId + ".") && Array.isArray(s.messages)) {
    sessionId = s.sessionId;
    nextN = Math.max(1, Number(s.nextN) || 1);
    messages = s.messages.filter((m) => m && typeof m.text === "string");
    for (const m of messages) {
      if (m.role === "user") {
        addUserBubble(m.text);
      } else {
        const holder = addMsg("bot");
        holder.querySelector(".bubble").textContent = m.text;
        addChip(holder, m.ref);
      }
    }
    const last = $("chat").lastElementChild;
    if (last) last.scrollIntoView({ block: "end" });
  }
} catch {
  sessionStorage.removeItem(SAVE_KEY);
}
input.focus();
