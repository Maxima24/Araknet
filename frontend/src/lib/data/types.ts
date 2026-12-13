/* API shapes — frozen contract with the backend. All amounts are strings. */

export type ErrorClass = "refusal" | "settlement" | "transport";

export interface Receipt {
  paymentHash: string;
  amountShannons: string;
  latencyMs: number;
  qaSha256: string;
}

export interface AskResponse {
  answer: string;
  answersLeft: number;
  /* how many answers this reply cost (the model's price) */
  answersUsed?: number;
  receipt?: Receipt;
}

/* 402 body when the balance is short of the model's price, in answers. */
export interface Shortfall {
  need: number;
  have: number;
}

export interface BalanceResponse {
  answersLeft: number;
}

/* As served by GET /api/models. Older servers send only name + label; the
   chat hooks normalize every entry to a full ModelChoice. */
export interface ModelChoice {
  name: string;
  label: string;
  description: string;
  price: number; // whole answers per reply
  thinking: boolean;
}

export interface ModelsResponse {
  models: ModelChoice[];
  default: string;
}

/* ---------- side-panel reader ---------- */

export interface ReaderArticle {
  kind: "article";
  url: string; // final, after redirects
  title: string;
  siteName: string;
  byline: string;
  excerpt: string;
  lang: string;
  contentHtml: string; // sanitized server-side; still only ever rendered in a sandboxed srcdoc
  framable: boolean;
}

export interface ReaderPdf {
  kind: "pdf";
  url: string;
  title: string;
  framable: boolean;
}

export type ReaderResponse = ReaderArticle | ReaderPdf;

export interface TopupResponse {
  answersLeft: number;
}

export interface CashoutResponse {
  refundedShannons: string;
  receipt: unknown;
}

export interface ReceiptRow {
  user_id: string;
  session_id: string;
  message_n: number;
  role: string;
  payment_hash: string | null;
  preimage: string | null;
  amount_shannons: string;
  /** How many answers this row stands for (a 3-answer reply says 3), from the server. */
  answers: number;
  qa_sha256: string | null;
  status: string;
  created_at: number;
  settled_at: number | null;
}

export interface ReceiptsResponse {
  receipts: ReceiptRow[];
}

export interface ChannelDeltas {
  paymaster: string;
  service: string;
  reseller: string;
}

export interface ReconcileResponse {
  userSpend: string;
  serviceReceipts: string;
  resellerReceipts: string;
  refunds: string;
  smokeTestSpend?: string;
  channelDeltas: ChannelDeltas | null;
  balanced: boolean;
}

export interface HealthResponse {
  nodes: { service: boolean; reseller: boolean; paymaster: boolean };
  reconcilerClean: boolean;
}

/* ---------- operator console ---------- */

export interface AdminProvider {
  name: string;
  provider: "anthropic" | "openai";
  baseUrl: string;
  model: string;
  label: string;
  enabled: boolean;
  keySet: boolean;
  keyHint: string;
  active: boolean;
  maxAnswerTokens?: number;
  price?: number;
  thinking?: boolean;
  description?: string;
}

export interface AdminRoster {
  active: string | null;
  envFallback: boolean;
  providers: AdminProvider[];
}

export interface AdminTestResponse {
  ok: boolean;
  name: string;
  sample: string;
  ms: number;
}
