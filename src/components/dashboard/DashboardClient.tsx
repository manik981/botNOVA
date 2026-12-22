"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import {
  BOTNOVA_LIMITS,
  DEFAULT_WELCOME_MSG,
  PRIVACY_NOTICE,
} from "@/lib/constants";
import { buildCsv } from "@/lib/security/csv";
import { expandSmartDomainInput } from "@/lib/security/domains";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  BotCreationQuota,
  BotRow,
  DocumentRow,
  LeadRow,
  UnansweredLogRow,
  WidgetPosition,
} from "@/lib/supabase/types";
import { BotNovaLogo } from "@/components/brand/BotNovaLogo";
import { EmbedShareTools } from "@/components/dashboard/EmbedShareTools";
import { AccessRequestForm } from "@/components/shared/AccessRequestForm";

type TabId = "overview" | "documents" | "customize" | "leads" | "unanswered";

interface DashboardClientProps {
  userEmail: string;
  initialBot: BotRow | null;
  initialDocuments: DocumentRow[];
  initialLeads: LeadRow[];
  initialUnansweredLogs: UnansweredLogRow[];
  initialCreationQuota: BotCreationQuota;
  configuredAppUrl: string;
}

function formatCountdown(expiresAt: string, nowMs: number): {
  label: string;
  isExpired: boolean;
  isNearExpiry: boolean;
} {
  const diffMs = Date.parse(expiresAt) - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return { label: "Expired", isExpired: true, isNearExpiry: true };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return {
    label: `${hours}h ${minutes}m remaining`,
    isExpired: false,
    isNearExpiry: hours < 24,
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DashboardClient({
  userEmail,
  initialBot,
  initialDocuments,
  initialLeads,
  initialUnansweredLogs,
  initialCreationQuota,
  configuredAppUrl,
}: DashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [bot, setBot] = useState<BotRow | null>(initialBot);
  const [creationQuota, setCreationQuota] =
    useState<BotCreationQuota>(initialCreationQuota);
  const [documents, setDocuments] = useState<DocumentRow[]>(initialDocuments);
  const [leads, setLeads] = useState<LeadRow[]>(initialLeads);
  const [unansweredLogs, setUnansweredLogs] =
    useState<UnansweredLogRow[]>(initialUnansweredLogs);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [appOrigin, setAppOrigin] = useState(configuredAppUrl);

  // Bot creation state
  const [newBotName, setNewBotName] = useState("");
  const [creatingBot, setCreatingBot] = useState(false);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingBot, setDeletingBot] = useState(false);

  // Customize form state
  const [editName, setEditName] = useState(initialBot?.name ?? "");
  const [editColor, setEditColor] = useState(initialBot?.primary_color ?? "#0f5c4d");
  const [editWelcome, setEditWelcome] = useState(
    initialBot?.welcome_msg ?? DEFAULT_WELCOME_MSG
  );
  const [editAvatar, setEditAvatar] = useState(initialBot?.avatar_url ?? "");
  const [editPosition, setEditPosition] = useState<WidgetPosition>(
    initialBot?.position ?? "right"
  );
  const [editDomains, setEditDomains] = useState<string[]>(
    initialBot?.allowed_domains ?? []
  );
  const [domainInput, setDomainInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);

  // Shared banners
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const browserOrigin = window.location.origin;
    const configuredIsLocal =
      !appOrigin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(appOrigin);
    const browserIsLocal =
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(browserOrigin);
    // Never show localhost embed snippets when opened on a live production domain
    if (configuredIsLocal && !browserIsLocal) {
      setAppOrigin(browserOrigin);
    } else if (!appOrigin) {
      setAppOrigin(browserOrigin);
    }
  }, [appOrigin]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const refreshDocuments = useCallback(async (botId: string) => {
    try {
      const supabase = createSupabaseBrowserClient();
      const { data } = await supabase
        .from("documents")
        .select(
          "id, bot_id, file_name, storage_path, size_bytes, page_count, token_count, status, error_msg, created_at"
        )
        .eq("bot_id", botId)
        .order("created_at", { ascending: false });
      if (data) setDocuments(data as DocumentRow[]);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  const refreshAnalytics = useCallback(async (botId: string) => {
    try {
      const supabase = createSupabaseBrowserClient();
      const [leadsRes, logsRes, botRes] = await Promise.all([
        supabase
          .from("leads")
          .select("id, bot_id, contact, question, created_at")
          .eq("bot_id", botId)
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("unanswered_logs")
          .select("id, bot_id, question, top_similarity, created_at")
          .eq("bot_id", botId)
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("bots")
          .select(
            "id, public_bot_id, owner_id, name, primary_color, welcome_msg, avatar_url, position, allowed_domains, plan, status, msg_limit, msg_used, max_file_bytes, max_pages, max_tokens_ingested, expires_at, created_at"
          )
          .eq("id", botId)
          .maybeSingle(),
      ]);
      if (leadsRes.data) setLeads(leadsRes.data as LeadRow[]);
      if (logsRes.data) setUnansweredLogs(logsRes.data as UnansweredLogRow[]);
      if (botRes.data) {
        setBot({ ...(botRes.data as BotRow), api_key_encrypted: null });
      }
    } catch {
      // Ignore transient refresh errors
    }
  }, []);

  // Poll document list while any document is uploading or processing
  useEffect(() => {
    if (!bot) return;
    const hasPending = documents.some(
      (d) => d.status === "uploading" || d.status === "processing" || d.status === "pending"
    );
    if (!hasPending) return;
    const id = setInterval(() => {
      void refreshDocuments(bot.id);
    }, 3000);
    return () => clearInterval(id);
  }, [bot, documents, refreshDocuments]);

  const totalTokensReady = useMemo(
    () =>
      documents
        .filter((d) => d.status === "ready")
        .reduce((sum, d) => sum + (d.token_count ?? 0), 0),
    [documents]
  );

  const activeDocs = useMemo(
    () => documents.filter((d) => d.status !== "failed"),
    [documents]
  );

  const totalBytesUsed = useMemo(
    () => activeDocs.reduce((sum, d) => sum + Number(d.size_bytes ?? 0), 0),
    [activeDocs]
  );

  const maxDocsPerBot = BOTNOVA_LIMITS.MAX_DOCS_PER_BOT;
  const maxTotalBytes = bot?.max_file_bytes
    ? Math.min(Number(bot.max_file_bytes), BOTNOVA_LIMITS.MAX_FILE_BYTES)
    : BOTNOVA_LIMITS.MAX_FILE_BYTES;
  const docLimitReached =
    activeDocs.length >= maxDocsPerBot || totalBytesUsed >= maxTotalBytes;

  const countdown = bot ? formatCountdown(bot.expires_at, nowMs) : null;
  const quotaExceeded = bot ? bot.msg_used >= bot.msg_limit : false;
  const isExpiredOrExhausted = Boolean(
    bot &&
      (bot.status === "expired" ||
        bot.status === "suspended" ||
        countdown?.isExpired ||
        quotaExceeded)
  );
  const effectiveOrigin = appOrigin || "https://your-botnova-domain.vercel.app";
  const embedSnippet = bot
    ? `<script src="${effectiveOrigin}/widget.js" data-bot-id="${bot.public_bot_id}" async></script>`
    : "";
  const standaloneUrl = bot ? `${effectiveOrigin}/embed/${bot.public_bot_id}` : "";

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function handleCreateBot(e: FormEvent) {
    e.preventDefault();
    setErrorBanner(null);
    setSuccessBanner(null);
    const trimmed = newBotName.trim();
    if (!trimmed) {
      setErrorBanner("Please enter a bot name.");
      return;
    }

    setCreatingBot(true);
    try {
      const res = await fetch("/api/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = (await res.json()) as {
        bot?: BotRow;
        creationQuota?: BotCreationQuota;
        error?: string;
      };
      if (!res.ok || !json.bot) {
        setErrorBanner(json.error ?? "Failed to create bot.");
        return;
      }
      setBot(json.bot);
      if (json.creationQuota) {
        setCreationQuota(json.creationQuota);
      } else {
        setCreationQuota((prev) => ({
          ...prev,
          used: prev.used + 1,
          remaining: Math.max(0, prev.limit - (prev.used + 1)),
        }));
      }
      setEditName(json.bot.name);
      setEditColor(json.bot.primary_color);
      setEditWelcome(json.bot.welcome_msg);
      setEditAvatar(json.bot.avatar_url ?? "");
      setEditPosition(json.bot.position);
      setEditDomains(json.bot.allowed_domains ?? []);
      setNewBotName("");
      setSuccessBanner("Trial bot created! Upload a public PDF in the Documents tab.");
      setActiveTab("documents");
    } catch {
      setErrorBanner("Network error creating bot.");
    } finally {
      setCreatingBot(false);
    }
  }

  async function handlePdfUpload(file: File | null) {
    if (!file || !bot) return;
    setErrorBanner(null);
    setSuccessBanner(null);

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorBanner("Only .pdf files are supported.");
      return;
    }
    if (file.size === 0) {
      setErrorBanner("The selected PDF file is empty.");
      return;
    }
    if (activeDocs.length >= maxDocsPerBot) {
      setErrorBanner(
        `You can upload up to ${maxDocsPerBot} PDF files per bot. Delete an existing PDF to replace it.`
      );
      return;
    }
    if (totalBytesUsed + file.size > maxTotalBytes) {
      const remainingMb = Math.max(
        0,
        (maxTotalBytes - totalBytesUsed) / (1024 * 1024)
      ).toFixed(2);
      setErrorBanner(
        `Total PDF limit is 10 MB across all files (${remainingMb} MB remaining).`
      );
      return;
    }

    setUploading(true);
    setUploadStatus("Requesting secure upload URL...");

    try {
      // Step 1: Request signed upload URL from BotNova API
      const urlRes = await fetch("/api/documents/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botId: bot.id,
          fileName: file.name,
          mimeType: "application/pdf",
          sizeBytes: file.size,
        }),
      });
      const urlJson = (await urlRes.json()) as {
        document?: DocumentRow;
        path?: string;
        token?: string;
        error?: string;
      };

      if (!urlRes.ok || !urlJson.document || !urlJson.path || !urlJson.token) {
        setErrorBanner(urlJson.error ?? "Could not initialize PDF upload.");
        return;
      }

      setDocuments((prev) => [urlJson.document!, ...prev]);
      setUploadStatus("Uploading PDF directly to private Storage...");

      // Step 2: Upload directly to Supabase Storage signed URL (bypasses Vercel 4.5 MB limit)
      const supabase = createSupabaseBrowserClient();
      const { error: uploadErr } = await supabase.storage
        .from(BOTNOVA_LIMITS.STORAGE_BUCKET)
        .uploadToSignedUrl(urlJson.path, urlJson.token, file, {
          contentType: "application/pdf",
        });

      if (uploadErr) {
        setErrorBanner(`Direct upload failed: ${uploadErr.message}`);
        await refreshDocuments(bot.id);
        return;
      }

      // Step 3: Trigger server-side validation, chunking & Gemini embedding
      setUploadStatus("Extracting text, chunking, and generating embeddings...");
      const ingestRes = await fetch("/api/documents/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: urlJson.document.id }),
      });
      const ingestJson = (await ingestRes.json()) as {
        ok?: boolean;
        pageCount?: number;
        tokenCount?: number;
        imageCount?: number;
        error?: string;
      };

      await refreshDocuments(bot.id);

      if (!ingestRes.ok || !ingestJson.ok) {
        setErrorBanner(ingestJson.error ?? "Document processing failed.");
        return;
      }

      setSuccessBanner(
        `Added "${file.name}" (${ingestJson.pageCount ?? 0} pages${
          ingestJson.imageCount && ingestJson.imageCount > 0
            ? `, ${ingestJson.imageCount} image${ingestJson.imageCount === 1 ? "" : "s"} read`
            : ""
        }).`
      );
    } catch {
      setErrorBanner("Network error during upload or ingestion.");
      await refreshDocuments(bot.id);
    } finally {
      setUploading(false);
      setUploadStatus(null);
    }
  }

  async function handleDeleteDocument(documentId: string) {
    if (!bot) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setDeletingDocId(documentId);
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setErrorBanner(json.error ?? "Could not delete document.");
        return;
      }
      setDocuments((prev) => prev.filter((d) => d.id !== documentId));
      setSuccessBanner("Document and its embeddings were deleted.");
    } catch {
      setErrorBanner("Network error deleting document.");
    } finally {
      setDeletingDocId(null);
    }
  }

  async function handleDeleteBot() {
    if (!bot) return;
    if (deleteConfirmText.trim() !== bot.name) {
      setErrorBanner(`Please type "${bot.name}" exactly to confirm deletion.`);
      return;
    }

    setErrorBanner(null);
    setSuccessBanner(null);
    setDeletingBot(true);
    try {
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as {
        deleted?: boolean;
        creationQuota?: BotCreationQuota;
        error?: string;
      };
      if (!res.ok || !json.deleted) {
        setErrorBanner(json.error ?? "Could not delete bot.");
        return;
      }
      if (json.creationQuota) {
        setCreationQuota(json.creationQuota);
      }
      setBot(null);
      setDocuments([]);
      setLeads([]);
      setUnansweredLogs([]);
      setConfirmDeleteOpen(false);
      setDeleteConfirmText("");
      setActiveTab("overview");
      setSuccessBanner("Bot and all of its files, chats, leads, and data were permanently deleted.");
    } catch {
      setErrorBanner("Network error while deleting bot.");
    } finally {
      setDeletingBot(false);
    }
  }

  function handleAddDomain() {
    const trimmed = domainInput.trim();
    if (!trimmed) return;
    const expanded = expandSmartDomainInput(trimmed);
    if (expanded.length === 0) {
      setErrorBanner(
        `"${trimmed}" is not a valid domain. Try typing something like myclinic.com (no wildcards).`
      );
      return;
    }
    setErrorBanner(null);
    setEditDomains((prev) => {
      const next = new Set(prev);
      for (const origin of expanded) {
        next.add(origin);
      }
      return Array.from(next);
    });
    setDomainInput("");
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!bot) return;
    setErrorBanner(null);
    setSuccessBanner(null);
    setSavingSettings(true);

    try {
      const res = await fetch(`/api/bots/${encodeURIComponent(bot.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          primaryColor: editColor,
          welcomeMsg: editWelcome.trim(),
          avatarUrl: editAvatar.trim() || null,
          position: editPosition,
          allowedDomains: editDomains,
        }),
      });
      const json = (await res.json()) as { bot?: BotRow; error?: string };
      if (!res.ok || !json.bot) {
        setErrorBanner(json.error ?? "Failed to save bot settings.");
        return;
      }
      setBot(json.bot);
      setEditDomains(json.bot.allowed_domains ?? []);
      setPreviewKey((k) => k + 1);
      setSuccessBanner("Settings saved! Live embed preview and widget config updated.");
    } catch {
      setErrorBanner("Network error saving settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  function handleExportLeadsCsv() {
    const csv = buildCsv(
      ["contact", "question", "created_at"],
      leads.map((l) => [l.contact, l.question ?? "", l.created_at])
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `botnova-leads-${bot?.public_bot_id ?? "export"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function copyToClipboard(text: string, which: "snippet" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "snippet") {
        setCopiedSnippet(true);
        setTimeout(() => setCopiedSnippet(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      setErrorBanner("Could not copy automatically. Please select and copy manually.");
    }
  }

  const tabs: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "documents", label: "Documents", icon: FileText },
    { id: "customize", label: "Customize & Embed", icon: Code2 },
    { id: "leads", label: `Leads (${leads.length})`, icon: Users },
    {
      id: "unanswered",
      label: `Missed (${unansweredLogs.length})`,
      icon: HelpCircle,
    },
  ];

  return (
    <div className="bn-tech min-h-screen">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--t-line)] bg-[#eef2f2]/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="shrink-0">
              <BotNovaLogo size="md" tone="light" />
            </Link>
            {bot && (
              <span className="hidden rounded-md border border-[var(--t-line-strong)] bg-white px-2.5 py-0.5 font-mono text-xs text-[var(--t-ink-soft)] sm:inline">
                {bot.name}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-xs text-[var(--t-ink-muted)] sm:inline">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="bn-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--t-line-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {errorBanner && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--t-danger-border)] bg-[var(--t-danger-bg)] px-4 py-3 text-sm text-[var(--t-danger)]"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {successBanner && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] px-4 py-3 text-sm text-[#184845]"
          >
            <span>{successBanner}</span>
            <button
              type="button"
              onClick={() => setSuccessBanner(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* First-time user: create their 1 free trial bot */}
        {!bot ? (
          <div className="bn-panel-strong mx-auto max-w-lg rounded-2xl p-8">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] text-[var(--t-accent)]">
              <Bot className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-xl font-bold text-[var(--t-ink)]">
              Create your free trial chatbot
            </h1>
            <p className="mt-1.5 text-sm text-[var(--t-ink-muted)]">
              V1 free trial includes 1 active bot, up to 2 PDFs (10 MB total) / 50 pages / 20,000
              tokens, 20 messages, and a 72-hour active window.
            </p>
            <div className="mt-4 rounded-xl border border-[var(--t-line)] bg-[var(--t-surface-2)] px-3.5 py-2.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-[var(--t-ink-muted)]">
                  {creationQuota.windowDays}-day bot creation limit
                </span>
                <span className="font-semibold text-[var(--t-ink)]">
                  {creationQuota.used} / {creationQuota.limit} used
                </span>
              </div>
              {creationQuota.remaining <= 0 && (
                <p className="mt-1.5 text-xs font-medium text-[var(--t-amber)]" suppressHydrationWarning>
                  Limit reached (deleted bots still count). Resets{" "}
                  {creationQuota.resetAt
                    ? new Date(creationQuota.resetAt).toLocaleString()
                    : `in ${creationQuota.windowDays} days`}
                  .
                </p>
              )}
            </div>
            <form onSubmit={handleCreateBot} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="new-bot-name"
                  className="mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--t-ink-muted)]"
                >
                  Bot name
                </label>
                <input
                  id="new-bot-name"
                  type="text"
                  required
                  disabled={creationQuota.remaining <= 0}
                  maxLength={80}
                  value={newBotName}
                  onChange={(e) => setNewBotName(e.target.value)}
                  placeholder="e.g., Acme Solar FAQ Assistant"
                  className="bn-input-tech w-full rounded-lg px-3 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={creatingBot || creationQuota.remaining <= 0}
                className="bn-btn bn-btn-shimmer inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--t-hardware)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2a363a] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creatingBot ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {creatingBot
                  ? "Creating..."
                  : creationQuota.remaining <= 0
                    ? `Limit Reached (${creationQuota.limit}/${creationQuota.limit} in ${creationQuota.windowDays}d)`
                    : "Create Trial Bot"}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <nav
              role="tablist"
              aria-label="Dashboard sections"
              className="bn-panel mb-6 flex gap-1 overflow-x-auto rounded-xl p-1.5"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id === "leads" || tab.id === "unanswered" || tab.id === "overview") {
                        void refreshAnalytics(bot.id);
                      }
                    }}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                      selected
                        ? "bg-[var(--t-hardware)] text-white"
                        : "text-[var(--t-ink-muted)] hover:bg-[var(--t-surface-2)] hover:text-[var(--t-ink)]"
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* OVERVIEW TAB */}
            {activeTab === "overview" && (
              <div className="bn-tab-panel space-y-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="bn-panel rounded-2xl p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--t-ink-muted)]">
                        Bot Status
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          isExpiredOrExhausted
                            ? "border-[var(--t-amber-border)] bg-[var(--t-amber-bg)] text-[var(--t-amber)]"
                            : "border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] text-[var(--t-accent)]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isExpiredOrExhausted ? "bg-[var(--t-amber)]" : "bg-[var(--t-accent)]"
                          }`}
                        />
                        {isExpiredOrExhausted ? "expired" : bot.status}
                      </span>
                    </div>
                    <p className="mt-3 text-lg font-bold text-[var(--t-ink)]">
                      {bot.name}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[var(--t-ink-muted)]">
                      {bot.public_bot_id}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--t-ink-muted)]">
                      Creations ({creationQuota.windowDays}d): {creationQuota.used} /{" "}
                      {creationQuota.limit}
                    </p>
                  </div>

                  <div className="bn-panel rounded-2xl p-5">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--t-ink-muted)]">
                      <Clock className="h-3.5 w-3.5 text-[var(--t-accent)]" />
                      72-Hour Trial
                    </div>
                    <p className="mt-3 text-lg font-bold text-[var(--t-ink)]" suppressHydrationWarning>
                      {countdown?.label}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--t-ink-muted)]" suppressHydrationWarning>
                      Expires {new Date(bot.expires_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="bn-panel rounded-2xl p-5">
                    <div className="flex items-center justify-between font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--t-ink-muted)]">
                      <span>Message Quota</span>
                      <span className="text-[var(--t-ink)]">
                        {bot.msg_used} / {bot.msg_limit}
                      </span>
                    </div>
                    <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full border border-[var(--t-line)] bg-[var(--t-surface-2)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          quotaExceeded ? "bg-amber-600" : "bg-[var(--t-accent)]"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((bot.msg_used / Math.max(1, bot.msg_limit)) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-2 font-mono text-[11px] text-[var(--t-ink-muted)]">
                      Tokens: {totalTokensReady.toLocaleString()} /{" "}
                      {Number(bot.max_tokens_ingested ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                {(isExpiredOrExhausted || countdown?.isNearExpiry) && (
                  <div className="rounded-2xl border border-[var(--t-amber-border)] bg-[var(--t-amber-bg)] p-6">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--t-amber)]" />
                      <div className="w-full max-w-lg">
                        <h2 className="text-base font-semibold text-[#4f2d06]">
                          {isExpiredOrExhausted
                            ? "Your trial bot has paused LLM responses"
                            : "Your free trial ends in less than 24 hours"}
                        </h2>
                        <p className="mt-1 text-sm text-[#6b3e09]">
                          Submit a quick request and we&apos;ll help keep your bot
                          live after the trial window.
                        </p>
                        <div className="mt-4">
                          <AccessRequestForm botId={bot.public_bot_id} compact tone="light" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="bn-panel rounded-2xl p-6">
                  <h2 className="text-base font-semibold text-[var(--t-ink)]">
                    Quick actions
                  </h2>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab("documents")}
                      className="bn-btn bn-btn-shimmer inline-flex items-center gap-2 rounded-lg bg-[var(--t-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--t-accent-hover)]"
                    >
                      <Upload className="h-4 w-4" />
                      Upload PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("customize")}
                      className="bn-btn inline-flex items-center gap-2 rounded-lg border border-[var(--t-line-strong)] bg-white px-4 py-2 text-sm font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
                    >
                      <Code2 className="h-4 w-4 text-[var(--t-accent)]" />
                      Get Embed Script
                    </button>
                    <a
                      href={standaloneUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bn-btn inline-flex items-center gap-2 rounded-lg border border-[var(--t-line-strong)] bg-white px-4 py-2 text-sm font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
                    >
                      <ExternalLink className="h-4 w-4 text-[var(--t-accent)]" />
                      Open Hosted Chat
                    </a>
                  </div>
                </div>

                {/* Danger Zone: Permanent Bot Deletion */}
                <div className="rounded-2xl border border-[var(--t-danger-border)] bg-[var(--t-danger-bg)] p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-[#7a271a]">
                        Delete bot permanently
                      </h2>
                      <p className="mt-1 max-w-xl text-sm text-[#912018]">
                        Removes <strong>{bot.name}</strong> along with all
                        uploaded PDFs, saved answers, captured leads, missed
                        questions, and access requests. Deleted bots still count
                        toward your {creationQuota.limit} bots per{" "}
                        {creationQuota.windowDays} days limit. This cannot be
                        undone.
                      </p>
                    </div>
                    {!confirmDeleteOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteOpen(true);
                          setDeleteConfirmText("");
                        }}
                        className="bn-btn inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--t-danger-border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--t-danger)] hover:bg-[#fee4e2]"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete Bot
                      </button>
                    )}
                  </div>

                  {confirmDeleteOpen && (
                    <div className="mt-4 max-w-md space-y-3 rounded-xl border border-[var(--t-danger-border)] bg-white p-4">
                      <label
                        htmlFor="delete-bot-confirm"
                        className="block text-xs font-medium text-[var(--t-ink-soft)]"
                      >
                        Type <strong>{bot.name}</strong> to permanently delete
                        everything:
                      </label>
                      <input
                        id="delete-bot-confirm"
                        type="text"
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder={bot.name}
                        autoComplete="off"
                        className="bn-input-tech w-full rounded-lg border-[var(--t-danger-border)] px-3 py-2 text-sm"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={
                            deletingBot || deleteConfirmText.trim() !== bot.name
                          }
                          onClick={() => void handleDeleteBot()}
                          className="bn-btn inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deletingBot ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                          {deletingBot ? "Deleting..." : "Permanently Delete"}
                        </button>
                        <button
                          type="button"
                          disabled={deletingBot}
                          onClick={() => {
                            setConfirmDeleteOpen(false);
                            setDeleteConfirmText("");
                          }}
                          className="bn-btn rounded-lg border border-[var(--t-line-strong)] bg-white px-4 py-2 text-sm font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* DOCUMENTS TAB */}
            {activeTab === "documents" && (
              <div className="bn-tab-panel space-y-6">
                <div className="flex items-start gap-3 rounded-xl border border-[var(--t-amber-border)] bg-[var(--t-amber-bg)] p-4 text-sm text-[#5c3608]">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--t-amber)]" />
                  <p className="font-medium">{PRIVACY_NOTICE}</p>
                </div>

                <div className="bn-panel rounded-2xl border-dashed border-[var(--t-line-strong)] p-8 text-center">
                  <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--t-accent-border)] bg-[var(--t-accent-tint)]">
                    <Upload className="h-6 w-6 text-[var(--t-accent)]" />
                  </div>
                  <h2 className="mt-3 text-base font-semibold text-[var(--t-ink)]">
                    Upload a public PDF brochure or FAQ
                  </h2>
                  <p className="mt-1 text-xs text-[var(--t-ink-muted)]">
                    Max {maxDocsPerBot} PDFs · 10 MB total combined · Max 50 pages ·
                    Reads text, tables &amp; embedded JPEG images/diagrams
                  </p>
                  <div className="mx-auto mt-4 max-w-sm">
                    <div className="flex items-center justify-between font-mono text-[11px] font-medium text-[var(--t-ink-muted)]">
                      <span>
                        {activeDocs.length} / {maxDocsPerBot} PDFs used
                      </span>
                      <span>
                        {formatBytes(totalBytesUsed)} / 10.00 MB total
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-[var(--t-line)] bg-[var(--t-surface-2)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          docLimitReached ? "bg-amber-500" : "bg-[var(--t-accent)]"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((totalBytesUsed / Math.max(1, maxTotalBytes)) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                  <label
                    className={`bn-btn bn-btn-shimmer mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold ${
                      docLimitReached || uploading || isExpiredOrExhausted
                        ? "cursor-not-allowed border border-[var(--t-line)] bg-[var(--t-surface-3)] text-[var(--t-ink-muted)]"
                        : "cursor-pointer bg-[var(--t-accent)] text-white hover:bg-[var(--t-accent-hover)]"
                    }`}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : docLimitReached ? (
                      <>
                        <FileText className="h-4 w-4" />
                        Limit reached ({activeDocs.length}/{maxDocsPerBot} PDFs)
                      </>
                    ) : (
                      <>
                        <FileText className="h-4 w-4" />
                        Choose PDF file
                      </>
                    )}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={uploading || isExpiredOrExhausted || docLimitReached}
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        void handlePdfUpload(file);
                      }}
                      className="sr-only"
                    />
                  </label>
                  {uploadStatus && (
                    <p className="mt-3 font-mono text-xs font-medium text-[var(--t-accent)]">
                      {uploadStatus}
                    </p>
                  )}
                </div>

                <div className="bn-panel overflow-hidden rounded-2xl">
                  <div className="flex items-center justify-between border-b border-[var(--t-line)] bg-[var(--t-surface-2)] px-5 py-3.5">
                    <h3 className="text-sm font-semibold text-[var(--t-ink)]">
                      Uploaded Documents ({documents.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => void refreshDocuments(bot.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Refresh
                    </button>
                  </div>
                  {documents.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[var(--t-ink-muted)]">
                      No documents uploaded yet. Upload a PDF above to start
                      answering questions.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--t-line)]">
                      {documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--t-ink)]">
                              {doc.file_name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-[var(--t-ink-muted)]">
                              {formatBytes(doc.size_bytes)}
                              {typeof doc.page_count === "number"
                                ? ` · ${doc.page_count} pages`
                                : ""}
                              {typeof doc.token_count === "number"
                                ? ` · ~${doc.token_count.toLocaleString()} tokens`
                                : ""}
                            </p>
                            {doc.error_msg && (
                              <p className="mt-1 text-xs text-[var(--t-danger)]">
                                {doc.error_msg}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                                doc.status === "ready"
                                  ? "border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] text-[var(--t-accent)]"
                                  : doc.status === "failed"
                                    ? "border-[var(--t-danger-border)] bg-[var(--t-danger-bg)] text-[var(--t-danger)]"
                                    : "border-[var(--t-line-strong)] bg-[var(--t-surface-2)] text-[var(--t-ink-soft)]"
                              }`}
                            >
                              {(doc.status === "processing" ||
                                doc.status === "uploading") && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              {doc.status}
                            </span>
                            <button
                              type="button"
                              disabled={deletingDocId === doc.id}
                              onClick={() => void handleDeleteDocument(doc.id)}
                              aria-label={`Delete ${doc.file_name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--t-line-strong)] bg-white text-[var(--t-ink-muted)] hover:border-[var(--t-danger-border)] hover:bg-[var(--t-danger-bg)] hover:text-[var(--t-danger)] disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* CUSTOMIZE & EMBED TAB */}
            {activeTab === "customize" && (
              <div className="bn-tab-panel grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={handleSaveSettings}
                  className="bn-panel space-y-4 rounded-2xl p-6"
                >
                  <h2 className="text-base font-semibold text-[var(--t-ink)]">
                    Branding & Allowed Domains
                  </h2>

                  <div>
                    <label
                      htmlFor="bot-name"
                      className="mb-1 block text-xs font-medium text-[var(--t-ink-soft)]"
                    >
                      Bot Name
                    </label>
                    <input
                      id="bot-name"
                      type="text"
                      required
                      maxLength={80}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="bn-input-tech w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="bot-color"
                        className="mb-1 block text-xs font-medium text-[var(--t-ink-soft)]"
                      >
                        Primary Color (Hex)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(editColor)
                              ? editColor
                              : "#0f5c4d"
                          }
                          onChange={(e) => setEditColor(e.target.value)}
                          className="h-9 w-10 cursor-pointer rounded border border-[var(--t-line-strong)] bg-white p-0.5"
                        />
                        <input
                          id="bot-color"
                          type="text"
                          value={editColor}
                          onChange={(e) => setEditColor(e.target.value)}
                          placeholder="#0f5c4d"
                          className="bn-input-tech min-w-0 flex-1 rounded-lg px-2.5 py-2 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="bot-position"
                        className="mb-1 block text-xs font-medium text-[var(--t-ink-soft)]"
                      >
                        Overlay Corner
                      </label>
                      <select
                        id="bot-position"
                        value={editPosition}
                        onChange={(e) =>
                          setEditPosition(e.target.value as WidgetPosition)
                        }
                        className="bn-input-tech w-full rounded-lg px-3 py-2 text-sm"
                      >
                        <option value="right">Bottom Right</option>
                        <option value="left">Bottom Left</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="bot-welcome"
                      className="mb-1 block text-xs font-medium text-[var(--t-ink-soft)]"
                    >
                      Welcome Message
                    </label>
                    <textarea
                      id="bot-welcome"
                      rows={2}
                      maxLength={400}
                      value={editWelcome}
                      onChange={(e) => setEditWelcome(e.target.value)}
                      className="bn-input-tech w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bot-avatar"
                      className="mb-1 block text-xs font-medium text-[var(--t-ink-soft)]"
                    >
                      Avatar URL (optional, https://)
                    </label>
                    <input
                      id="bot-avatar"
                      type="url"
                      value={editAvatar}
                      onChange={(e) => setEditAvatar(e.target.value)}
                      placeholder="https://example.com/logo.png"
                      className="bn-input-tech w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="domain-input"
                      className="mb-1 block text-xs font-medium text-[var(--t-ink-soft)]"
                    >
                      Allowed Websites
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="domain-input"
                        type="text"
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddDomain();
                          }
                        }}
                        placeholder="myclinic.com"
                        className="bn-input-tech min-w-0 flex-1 rounded-lg px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={handleAddDomain}
                        className="bn-btn rounded-lg border border-[var(--t-line-strong)] bg-[var(--t-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--t-ink)] hover:bg-[var(--t-surface-3)]"
                      >
                        Add
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--t-ink-muted)]">
                      Just type <strong>myclinic.com</strong> — we automatically
                      allow both <code className="font-mono text-[var(--t-accent)]">https://myclinic.com</code> and{" "}
                      <code className="font-mono text-[var(--t-accent)]">https://www.myclinic.com</code>.
                    </p>
                    {editDomains.length === 0 ? (
                      <div
                        role="status"
                        className="mt-2.5 flex items-start gap-2 rounded-lg border border-[var(--t-amber-border)] bg-[var(--t-amber-bg)] px-3 py-2 text-xs text-[var(--t-amber)]"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          <strong>No website added yet.</strong> Your bot only
                          works inside this preview until you add your website
                          (for example <code>myclinic.com</code>) and click{" "}
                          <strong>Save Settings</strong>.
                        </span>
                      </div>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {editDomains.map((dom) => (
                          <span
                            key={dom}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--t-line-strong)] bg-[var(--t-surface-2)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--t-ink-soft)]"
                          >
                            <Globe className="h-3 w-3 text-[var(--t-accent)]" />
                            {dom}
                            <button
                              type="button"
                              onClick={() =>
                                setEditDomains((prev) =>
                                  prev.filter((d) => d !== dom)
                                )
                              }
                              aria-label={`Remove ${dom}`}
                              className="ml-0.5 font-bold text-[var(--t-ink-muted)] hover:text-[var(--t-danger)]"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="bn-btn bn-btn-shimmer inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--t-hardware)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2a363a] disabled:opacity-60"
                  >
                    {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                    {savingSettings ? "Saving..." : "Save Settings"}
                  </button>
                </form>

                <div className="space-y-4">
                  <div className="bn-panel rounded-2xl p-5">
                    <h3 className="text-sm font-semibold text-[var(--t-ink)]">
                      1-Line Embed Snippet
                    </h3>
                    <p className="mt-1 text-xs text-[var(--t-ink-muted)]">
                      Paste before <code className="font-mono text-[var(--t-accent)]">&lt;/body&gt;</code> on any allowlisted
                      website. Dashboard styling changes reflect automatically.
                    </p>
                    <pre className="mt-3 overflow-x-auto rounded-lg bg-[var(--t-hardware)] p-3 font-mono text-xs text-[#d6ece9]">
                      <code>{embedSnippet}</code>
                    </pre>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void copyToClipboard(embedSnippet, "snippet")}
                        className="bn-btn bn-btn-shimmer inline-flex items-center gap-1.5 rounded-lg bg-[var(--t-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--t-accent-hover)]"
                      >
                        {copiedSnippet ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedSnippet ? "Copied!" : "Copy <script>"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyToClipboard(standaloneUrl, "link")}
                        className="bn-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--t-line-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
                      >
                        {copiedLink ? (
                          <Check className="h-3.5 w-3.5 text-[var(--t-accent)]" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        {copiedLink ? "Link Copied!" : "Copy Hosted Link"}
                      </button>
                    </div>

                    <div className="mt-4">
                      <EmbedShareTools
                        botName={bot.name}
                        publicBotId={bot.public_bot_id}
                        embedSnippet={embedSnippet}
                        standaloneUrl={standaloneUrl}
                        allowedDomains={bot.allowed_domains}
                      />
                    </div>
                  </div>

                  <div className="bn-panel overflow-hidden rounded-2xl">
                    <div className="flex items-center justify-between border-b border-[var(--t-hardware-line)] bg-[var(--t-hardware)] px-4 py-2 font-mono text-[11px] font-medium text-[#b4c4c6]">
                      <span>LIVE PREVIEW</span>
                      <span className="text-[#8ad6ce]">same-origin</span>
                    </div>
                    <div className="h-[460px] bg-white">
                      <iframe
                        key={previewKey}
                        src={`/embed/${encodeURIComponent(bot.public_bot_id)}`}
                        title="Live BotNova Preview"
                        className="h-full w-full border-0"
                        sandbox="allow-scripts allow-same-origin allow-forms"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* LEADS TAB */}
            {activeTab === "leads" && (
              <div className="bn-panel bn-tab-panel overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--t-line)] bg-[var(--t-surface-2)] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[var(--t-ink)]">
                    Captured Leads ({leads.length})
                  </h2>
                  <button
                    type="button"
                    disabled={leads.length === 0}
                    onClick={handleExportLeadsCsv}
                    className="bn-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--t-line-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-3)] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
                {leads.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[var(--t-ink-muted)]">
                    No leads captured yet. When your bot abstains on an
                    out-of-scope question, visitors can leave their email or phone
                    number here.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[var(--t-line)] bg-[var(--t-surface-2)] font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--t-ink-muted)]">
                        <tr>
                          <th className="px-5 py-3">Contact</th>
                          <th className="px-5 py-3">Question</th>
                          <th className="px-5 py-3">Captured</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--t-line)]">
                        {leads.map((lead) => (
                          <tr key={lead.id} className="hover:bg-[var(--t-surface-2)]/70">
                            <td className="px-5 py-3 font-medium text-[var(--t-ink)]">
                              {lead.contact}
                            </td>
                            <td className="px-5 py-3 text-[var(--t-ink-soft)]">
                              {lead.question || "—"}
                            </td>
                            <td
                              className="whitespace-nowrap px-5 py-3 font-mono text-xs text-[var(--t-ink-muted)]"
                              suppressHydrationWarning
                            >
                              {new Date(lead.created_at).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* UNANSWERED TAB */}
            {activeTab === "unanswered" && (
              <div className="bn-panel bn-tab-panel overflow-hidden rounded-2xl">
                <div className="border-b border-[var(--t-line)] bg-[var(--t-surface-2)] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[var(--t-ink)]">
                    Missed Questions ({unansweredLogs.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--t-ink-muted)]">
                    Questions the bot could not answer from your PDF. Add these
                    details to your file so it can reply next time.
                  </p>
                </div>
                {unansweredLogs.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[var(--t-ink-muted)]">
                    No missed questions yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[var(--t-line)] bg-[var(--t-surface-2)] font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--t-ink-muted)]">
                        <tr>
                          <th className="px-5 py-3">Question</th>
                          <th className="px-5 py-3">Top Similarity</th>
                          <th className="px-5 py-3">Logged</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--t-line)]">
                        {unansweredLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[var(--t-surface-2)]/70">
                            <td className="px-5 py-3 text-[var(--t-ink)]">
                              {log.question}
                            </td>
                            <td className="px-5 py-3 font-mono text-xs text-[var(--t-accent)]">
                              {typeof log.top_similarity === "number"
                                ? log.top_similarity.toFixed(3)
                                : "n/a"}
                            </td>
                            <td
                              className="whitespace-nowrap px-5 py-3 font-mono text-xs text-[var(--t-ink-muted)]"
                              suppressHydrationWarning
                            >
                              {new Date(log.created_at).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
