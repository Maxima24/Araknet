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
  /** the site turned Araknet's reader away: this is the Internet Archive's saved copy */
  archived?: { at: string; copy: string };
}

export interface ReaderPdf {
  kind: "pdf";
  url: string;
  title: string;
  framable: boolean;
}

/* A text file: CSV/TSV, JSON, Markdown, code or plain text. Shown as text, never run. */
export interface ReaderText {
  kind: "text";
  url: string;
  title: string;
  format: "csv" | "tsv" | "json" | "markdown" | "plain";
  body: string;
  truncated: boolean;
  framable: boolean;
}

/* A Word, Excel or PowerPoint file. */
export interface ReaderOffice {
  kind: "office";
  url: string;
  title: string;
  size: number | null;
  framable: boolean;
}

/* What a page with no article says about itself (its meta tags). */
export interface SitePreview {
  title: string;
  description: string;
  image: string;
  siteName: string;
}

/* A YouTube search, channel or playlist page, as the videos it lists */
export interface ReaderVideo {
  id: string;
  title: string;
  channel: string;
  length: string;
  meta: string;
}
export interface ReaderVideos {
  kind: "videos";
  url: string;
  title: string;
  list: "search" | "channel" | "playlist";
  videos: ReaderVideo[];
  framable: false;
}

/* Whether a YouTube video exists and may play inside other apps (null: couldn't ask) */
export interface VideoCheck {
  id: string;
  playable: boolean | null;
  reason?: "missing" | "not-allowed";
  title?: string;
  channel?: string;
}

/* A list: from a site's public feed where its pages turn the reader away (Devpost), or a page
   that is a list of links rather than an article (a front page), as its headlines (total null) */
export interface ListingItem {
  title: string;
  url: string;
  image: string;
  by: string;
  facts: string[];
  tags: string[];
  state: "open" | "upcoming" | "ended" | "";
}
export interface ReaderListing {
  kind: "listing";
  url: string;
  title: string;
  source: string;
  total: number | null;
  items: ListingItem[];
  next: string | null;
  note?: string; // set when the list stands in for a page the site and the Archive couldn't give
  archived?: { at: string; copy: string }; // the headlines on the Internet Archive's copy
  framable: false;
}

export type ReaderResponse = ReaderArticle | ReaderPdf | ReaderText | ReaderOffice | ReaderVideos | ReaderListing;

export interface TopupResponse {
  answersLeft: number;
}

export interface CashoutResponse {
  refundedShannons: string;
  receipt: unknown;
}

/* ---------- ways into CKB: for people who already use Fiber ---------- */

/* POST /api/wallet/invoice — an invoice on Araknet's paymaster node. */
export interface WalletInvoiceResponse {
  invoice: string;
  paymentHash: string;
  answers: number;
  amountShannons: string;
  expiresAt: number; // ms since epoch
  /** the paymaster's node key, hex without 0x (null if the node couldn't be read) */
  payee: string | null;
  /** how to reach the paymaster from outside, once it is public */
  nodeAddress: string | null;
}

/* GET /api/wallet/invoice/:paymentHash?userId= */
export interface WalletInvoiceStatus {
  status: "waiting" | "paid" | "expired";
  answers: number;
  answersLeft: number;
}

/* POST /api/cashout with an invoice from the user's own wallet. */
export interface WalletCashoutResponse {
  paidOutShannons: string;
  answers: number;
  answersLeft: number;
  receipt: { paymentHash: string; amountShannons: string; feeShannons: string };
}

/* POST /api/referral — the first reseller code a user brings stays. */
export interface ReferralResponse {
  code: string;
  name: string;
  applied: boolean;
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
  /** The one-time starter grant (a topup row with message_n 0). */
  welcome?: boolean;
}

export interface ReceiptsResponse {
  receipts: ReceiptRow[];
}

/* POST /api/welcome — granted is 0 for anyone who isn't new. */
export interface WelcomeResponse {
  granted: number;
  answersLeft: number;
}

/* GET /api/status — public, read-only, cached a few seconds server-side. */
export type NodeRole = "paymaster" | "service" | "reseller";

export interface NodeStatus {
  role: NodeRole;
  online: boolean;
  name: string | null;
  pubkey: string | null;
  channelsReady: number;
  /** ready channels to nodes that aren't Araknet's own */
  outsideChannels?: number;
}

/* A reseller who runs their own node, outside the team. Never an address. */
export interface OutsideReseller {
  name: string;
  pubkey: string;
  /** their node is connected to Araknet's paymaster right now */
  online: boolean;
  channelReady: boolean;
}

export interface StatusResponse {
  nodes: NodeStatus[];
  outsideResellers?: OutsideReseller[];
  /** null: the books can't be checked right now (a node is unreachable) */
  booksBalanced: boolean | null;
  answers: {
    settled: number;
    lastSettledAt: number | null;
    lastSettleMs: number | null;
    medianSettleMs: number | null;
    sample: number;
  };
  checkedAt: number;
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
  /** the original three-node books alone */
  balancedInternal?: boolean;
  /** money through channels to outside nodes: wallets and outside resellers */
  outside?: {
    walletIn: string;
    walletOut: string;
    commissionsOutside: string;
    feesPaid: string;
    lateChannels: number;
    balanced: boolean;
  };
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
