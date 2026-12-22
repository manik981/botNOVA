export type BotPlan = "free" | "paid" | "byok";
export type BotStatus = "draft" | "active" | "expired" | "suspended";
export type WidgetPosition = "right" | "left";
export type DocumentStatus = "uploading" | "pending" | "processing" | "ready" | "failed";

export interface BotRow {
  id: string;
  public_bot_id: string;
  owner_id: string;
  name: string;
  primary_color: string;
  welcome_msg: string;
  avatar_url: string | null;
  position: WidgetPosition;
  allowed_domains: string[];
  plan: BotPlan;
  status: BotStatus;
  api_key_encrypted: string | null;
  msg_limit: number;
  msg_used: number;
  max_file_bytes: number;
  max_pages: number;
  max_tokens_ingested: number;
  expires_at: string;
  created_at: string;
}

export interface DocumentRow {
  id: string;
  bot_id: string;
  file_name: string;
  storage_path: string;
  size_bytes: number;
  page_count: number | null;
  token_count: number | null;
  status: DocumentStatus;
  error_msg: string | null;
  created_at: string;
}

export interface LeadRow {
  id: string;
  bot_id: string;
  contact: string;
  question: string | null;
  created_at: string;
}

export interface UnansweredLogRow {
  id: string;
  bot_id: string;
  question: string;
  top_similarity: number | null;
  created_at: string;
}

export interface AccessRequestRow {
  id: string;
  bot_id: string | null;
  contact: string;
  expected_monthly_budget: string | null;
  note: string | null;
  created_at: string;
}

export interface HybridChunkMatch {
  chunk_id: string;
  document_id: string;
  file_name: string;
  content: string;
  page_number: number | null;
  cosine_similarity: number;
  kw_matched: boolean;
  rrf_score: number;
}

export interface PublicWidgetConfig {
  botId: string;
  name: string;
  primaryColor: string;
  welcomeMsg: string;
  avatarUrl: string | null;
  position: WidgetPosition;
  status: BotStatus;
  expired: boolean;
  expiredReason: "time" | "quota" | "suspended" | null;
}

export interface Citation {
  documentId: string;
  fileName: string;
  pageNumber: number | null;
}

export interface ChatResponsePayload {
  abstained: boolean;
  expired?: boolean;
  expiredReason?: "time" | "quota" | "suspended";
  showLeadCapture: boolean;
  showAccessRequest?: boolean;
  message: string;
  citations: Citation[];
}

export interface BotCreationQuota {
  used: number;
  limit: number;
  remaining: number;
  windowDays: number;
  resetAt: string | null;
}
