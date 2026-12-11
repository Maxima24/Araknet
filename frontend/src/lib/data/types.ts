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
  receipt?: Receipt;
}

export interface BalanceResponse {
  answersLeft: number;
}

export interface ModelChoice {
  name: string;
  label: string;
}

export interface ModelsResponse {
  models: ModelChoice[];
  default: string;
}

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
