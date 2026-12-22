export const BOTNOVA_LIMITS = {
  MAX_FILE_BYTES: 10 * 1024 * 1024, // 10 MB total combined across all PDFs per bot
  MAX_DOCS_PER_BOT: 2,
  MAX_PAGES: 50,
  MAX_TOKENS_INGESTED: 20_000,
  MAX_PDF_IMAGES: 6,
  MIN_PDF_IMAGE_BYTES: 6 * 1024, // Skip tiny icons/bullets < 6 KB
  QA_CACHE_MIN_SIMILARITY: 0.92,
  TRIAL_MSG_LIMIT: 20,
  TRIAL_TTL_HOURS: 72,
  MAX_BOT_CREATIONS_PER_WINDOW: 3,
  BOT_CREATION_WINDOW_DAYS: 29,
  CLEANUP_AFTER_HOURS: 48,
  ABANDONED_UPLOAD_HOURS: 24,
  EMBEDDING_DIM: 768,
  EMBEDDING_BATCH_SIZE: 25,
  CHAT_MAX_INPUT_CHARS: 1000,
  CHAT_MAX_HISTORY_TURNS: 3,
  SESSION_TTL_SECONDS: 900, // 15 minutes
  STORAGE_BUCKET: "botnova-pdfs",
  RATE_LIMITS: {
    CHAT_PER_MINUTE: 12,
    LEAD_PER_MINUTE: 5,
    ACCESS_REQUEST_PER_HOUR: 3,
    SESSION_PER_MINUTE: 20,
  },
} as const;

export const PRIVACY_NOTICE =
  "Free trial is for public brochures and FAQs only — please do not upload private or confidential documents.";

export const ABSTENTION_MESSAGE =
  "I don't have that information right now. Leave your email or phone number and the team will get back to you.";

export const DEFAULT_WELCOME_MSG = "Hi! How can I help you today?";

export const PUBLIC_BOT_ID_REGEX = /^pub_[a-f0-9]{16,64}$/;
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const PDF_MAGIC_BYTES = "%PDF-";
