// Araknet's profit at 1,000 to 10 million users, from stated inputs. Prints a markdown table.
// Usage: node scripts/business/scale-model.mjs
// MEASURED: model cost per typical answer, 36 answers through backend/src/llm.js on Dec 14 2026
// (knowledge/business-case.md §4). LIST: OpenRouter prices, Dec 15. FX: Rp18,387 per US$
// (JISDOR, 10 Dec 2026). ASSUMED: everything marked so; change it here and re-run.

const RP_PER_USD = 18_387;
const ANSWER_USD = 90 / RP_PER_USD; // 1 answer = Rp90
const RESELLER = 0.10; // the counter's cut of every answer it sold

// A light top-model user (ASSUMED, as in the business case): 3 Sonnet-class questions a day.
const user = { questionsPerDay: 3, answersPerQuestion: 5, costPerQuestion: 0.0082 /* MEASURED, Sonnet median */ };
const DAYS = 30;
const SALES_SHARE_VIA_RESELLERS = 1.0; // ASSUMED: every pack is sold at a counter (worst case for margin)
const TOPUP_FEE = 0.007; // ASSUMED: 0.7% to collect rupiah (QRIS-class merchant fee)

// Infrastructure (ASSUMED, generous): what it takes to serve peak load. Today one c7i-flex.large
// (~US$60/month) runs everything. Payments per node pair per second are NOT measured yet; 20/s is
// assumed. Peak = 3× the daily average.
const SERVER_USD = 60;
const PAYMENTS_PER_PAIR_PER_S = 20;
const QUESTIONS_PER_APP_SERVER_PER_S = 20;
const PEAK = 3;
const DB_USD = (users) => (users < 100_000 ? 0 : users < 1_000_000 ? 500 : 5_000);

function month(users) {
  const questions = users * user.questionsPerDay * DAYS;
  const revenue = questions * user.answersPerQuestion * ANSWER_USD;
  const models = questions * user.costPerQuestion;
  const resellers = revenue * RESELLER * SALES_SHARE_VIA_RESELLERS;
  const fees = revenue * TOPUP_FEE;
  const peakQps = (questions / (DAYS * 86_400)) * PEAK;
  const nodePairs = Math.max(1, Math.ceil((peakQps * 2) / PAYMENTS_PER_PAIR_PER_S)); // 2 payments per answer
  const appServers = Math.max(1, Math.ceil(peakQps / QUESTIONS_PER_APP_SERVER_PER_S));
  const infra = users < 10_000 ? SERVER_USD : (nodePairs + appServers) * SERVER_USD + DB_USD(users);
  const profit = revenue - models - resellers - fees - infra;
  return { users, questions, revenue, models, resellers, fees, infra, profit, peakQps, nodePairs };
}

// Each model's price per answer in Araknet, and its OpenRouter list price per million tokens
// (input / output) on Dec 15 2026. Thinking tokens are billed as output.
const MODELS = [
  { name: "DeepSeek", answers: 1, inUsd: 0.05, outUsd: 0.48 },
  { name: "Claude Haiku 5.5", answers: 1, inUsd: 0.10, outUsd: 0.50 },
  { name: "GPT-6.2 Sol", answers: 5, inUsd: 2, outUsd: 10 },
  { name: "Claude Sonnet 5.5", answers: 5, inUsd: 2, outUsd: 10 },
  { name: "Gemini 4 Neon", answers: 7, inUsd: 3, outUsd: 15 },
  { name: "Claude Opus 5.5", answers: 10, inUsd: 4, outUsd: 20 },
];
const WORDS_PER_TOKEN = 0.75; // English prose, roughly
const INPUT_TOKENS = 1_000; // ASSUMED, generous: the question plus earlier turns
const CEILING = 8_192; // the most one answer may write today (MAX_ANSWER_TOKENS)
const marginOf = (m, outTokens) => {
  const price = m.answers * ANSWER_USD;
  const cost = (INPUT_TOKENS * m.inUsd + outTokens * m.outUsd) / 1e6;
  return (price * (1 - RESELLER) - cost) / price;
};

const usd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `$${Math.round(v / 1e3)}k` : v >= 100 ? `$${Math.round(v).toLocaleString("en-US")}` : `$${v.toFixed(2)}`);
console.log(`1 answer = Rp90 = $${ANSWER_USD.toFixed(4)} · a light user: ${user.questionsPerDay} Sonnet-class questions a day = ${usd(user.questionsPerDay * DAYS * user.answersPerQuestion * ANSWER_USD)} a month\n`);
console.log("| Users | Answers sold a month | Revenue a month | Model cost | Resellers' 10% | Top-up fees | Infrastructure | Profit before staff | Margin | Peak payments/s |");
console.log("|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const n of [1_000, 100_000, 1_000_000, 10_000_000]) {
  const m = month(n);
  console.log(`| ${n.toLocaleString("en-US")} | ${(m.questions * user.answersPerQuestion).toLocaleString("en-US")} | ${usd(m.revenue)} | ${usd(m.models)} | ${usd(m.resellers)} | ${usd(m.fees)} | ${usd(m.infra)} | **${usd(m.profit)}** | ${Math.round((m.profit / m.revenue) * 100)}% | ${m.peakQps * 2 < 10 ? (m.peakQps * 2).toFixed(1) : Math.round(m.peakQps * 2)} |`);
}
console.log(`\nOne answer at its longest, and with length pricing (${INPUT_TOKENS.toLocaleString("en-US")} input tokens, after the reseller's 10%):\n`);
console.log("| Model | Price (answers) | Margin at 1,000 words | Margin at the 8,192-token ceiling, one price | Margin at the ceiling, priced per 1,000 words |");
console.log("|---|---:|---:|---:|---:|");
const pct = (v) => `${Math.round(v * 100)}%`;
for (const m of MODELS) {
  const thousand = Math.round(1_000 / WORDS_PER_TOKEN);
  const units = Math.ceil((CEILING * WORDS_PER_TOKEN) / 1_000);
  const atCeiling = marginOf(m, CEILING);
  const pricedMargin = (units * m.answers * ANSWER_USD * (1 - RESELLER) - (INPUT_TOKENS * m.inUsd + CEILING * m.outUsd) / 1e6) / (units * m.answers * ANSWER_USD);
  console.log(`| ${m.name} | ${m.answers} | ${pct(marginOf(m, thousand))} | ${pct(atCeiling)} | ${pct(pricedMargin)} (${units}× the price) |`);
}

const perUser = month(1).revenue - month(1).models - month(1).resellers - month(1).fees;
console.log(`\nBreak-even on today's server: ${Math.ceil(SERVER_USD / perUser)} light users (each leaves ${usd(perUser)} a month after model cost, the reseller and fees).`);
