import { z } from "zod";
import {
  BOTNOVA_LIMITS,
  HEX_COLOR_REGEX,
  PUBLIC_BOT_ID_REGEX,
} from "@/lib/constants";
import { sanitizeLinkUrl } from "@/lib/security/markdown";

export const publicBotIdSchema = z
  .string()
  .trim()
  .regex(PUBLIC_BOT_ID_REGEX, "Invalid bot ID format.");

export const uuidSchema = z.string().uuid("Invalid UUID.");

export const optionalAvatarUrlSchema = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return null;
    return val;
  })
  .refine(
    (val) => {
      if (val === null) return true;
      const sanitized = sanitizeLinkUrl(val);
      return sanitized !== null && (sanitized.startsWith("https://") || sanitized.startsWith("http://"));
    },
    { message: "Avatar URL must be a valid http(s) URL." }
  );

export const createBotSchema = z.object({
  name: z.string().trim().min(1, "Bot name is required.").max(80),
  primaryColor: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "Color must be a 6-digit hex code like #2563eb.")
    .optional(),
  welcomeMsg: z.string().trim().min(1).max(400).optional(),
  position: z.enum(["right", "left"]).optional(),
});

export const updateBotSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  primaryColor: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "Color must be a 6-digit hex code like #2563eb.")
    .optional(),
  welcomeMsg: z.string().trim().min(1).max(400).optional(),
  avatarUrl: optionalAvatarUrlSchema,
  position: z.enum(["right", "left"]).optional(),
  allowedDomains: z.array(z.string().trim().max(255)).max(20).optional(),
});

export const uploadUrlSchema = z.object({
  botId: uuidSchema,
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((name) => name.toLowerCase().endsWith(".pdf"), {
      message: "Only .pdf files are supported.",
    }),
  mimeType: z
    .string()
    .trim()
    .refine((mime) => mime.toLowerCase() === "application/pdf", {
      message: "MIME type must be application/pdf.",
    }),
  sizeBytes: z
    .number()
    .int()
    .positive("File cannot be empty.")
    .max(
      BOTNOVA_LIMITS.MAX_FILE_BYTES,
      `File exceeds the 10 MB (${BOTNOVA_LIMITS.MAX_FILE_BYTES} bytes) limit.`
    ),
});

export const ingestDocumentSchema = z.object({
  documentId: uuidSchema,
});

export const sessionRequestSchema = z.object({
  botId: publicBotIdSchema,
});

export const chatTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  // Assistant replies may exceed the 1,000-char user input cap when max_tokens > 1000
  content: z.string().trim().min(1).max(4000),
});

export const chatRequestSchema = z.object({
  botId: publicBotIdSchema,
  sessionToken: z.string().trim().min(10).max(512),
  message: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(
      BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS,
      `Message must be at most ${BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS} characters.`
    ),
  history: z.array(chatTurnSchema).max(12).optional().default([]),
});

export const leadRequestSchema = z.object({
  botId: publicBotIdSchema,
  sessionToken: z.string().trim().min(10).max(512),
  contact: z.string().trim().min(3, "Please enter an email or phone number.").max(200),
  question: z.string().trim().max(1000).optional(),
});

export const accessRequestSchema = z.object({
  botId: publicBotIdSchema.optional(),
  contact: z
    .string()
    .trim()
    .min(3, "Please enter your email or WhatsApp number.")
    .max(200),
  expectedMonthlyBudget: z.string().trim().max(100).optional(),
  note: z.string().trim().max(1000).optional(),
});
