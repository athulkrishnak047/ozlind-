"use client";

import Link from "next/link";
import { RichText } from "./rich-text";
import { CommandPalette } from "./command-palette";
import { OzlindMark } from "./ozlind-mark";
import { OzlindIcon } from "./ozlind-icon";
import { createClient } from "@/lib/supabase/client";
import { buildWorkspaceContext } from "@/lib/workspace-context";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";

type Role = "user" | "assistant";
type ChatMessage = { id: string; role: Role; content: string; provider?: string; model?: string; fallback?: boolean; feedback?: "up" | "down"; sources?: { title: string; url: string }[] };
type Provider = "auto" | "gemini" | "groq";
type StreamEvent = { event: string; data: Record<string, unknown> };
type Conversation = { id: string; title: string; updatedAt: number; messages: ChatMessage[]; projectId?: string; customTitle?: boolean };
type WorkspaceProject = { id: string; name: string; description: string; instructions: string; project_files: Array<{ id: string; name: string; mime_type: string; content: string }> };
type SavedMemory = { id: string; category: string; content: string };
const HISTORY_KEY = "ozlind:conversations:v1";
const MAX_SAVED_CONVERSATIONS = 100;
const MAX_SAVED_MESSAGES = 200;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ACCEPTED_ATTACHMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"];

function isConversation(value: unknown): value is Conversation {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.updatedAt === "number" &&
    (item.projectId === undefined || typeof item.projectId === "string") &&
    (item.customTitle === undefined || typeof item.customTitle === "boolean") &&
    Array.isArray(item.messages) &&
    item.messages.every((message) => {
      if (!message || typeof message !== "object") return false;
      const entry = message as Record<string, unknown>;
      const sourcesValid = entry.sources === undefined ||
        (Array.isArray(entry.sources) && entry.sources.every((source) =>
          !!source && typeof source === "object" &&
          typeof (source as Record<string, unknown>).title === "string" &&
          typeof (source as Record<string, unknown>).url === "string" &&
          (((source as Record<string, string>).url).startsWith("https://") || ((source as Record<string, string>).url).startsWith("http://"))
        ));
      return typeof entry.id === "string" &&
        (entry.role === "user" || entry.role === "assistant") &&
        typeof entry.content === "string" &&
        sourcesValid;
    });
}
const suggestions = [
  { icon: "oz-sparkles" as const, title: "Think through an idea", prompt: "Help me think through an idea. Ask focused questions before proposing a solution." },
  { icon: "oz-thinking" as const, title: "Explain something clearly", prompt: "Explain a difficult topic clearly, with an intuitive example and the important caveats." },
  { icon: "oz-projects" as const, title: "Build a plan", prompt: "Help me turn a goal into a practical plan with milestones, risks, and measurable outcomes." },
  { icon: "oz-code" as const, title: "Review my code", prompt: "Review the code I share for correctness, security, performance, and maintainability." }
];

function newId(): string {
  return globalThis.crypto.randomUUID();
}

function timestampNow(): number {
  return Date.now();
}

function readEvent(frame: string): StreamEvent | null {
  let event = "message";
  const data: string[] = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    if (line.startsWith("data:")) data.push(line.slice(5).trim());
  }
  if (data.length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(data.join("\n"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return { event, data: parsed as Record<string, unknown> };
  } catch {
    return null;
  }
}

function errorText(value: unknown, fallback: string): string {
  if (value && typeof value === "object" && "error" in value) {
    const error = (value as { error?: { message?: unknown } }).error;
    if (typeof error?.message === "string") return error.message;
  }
  return fallback;
}

export function ChatWorkspace() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [conversationMenuId, setConversationMenuId] = useState("");
  const activeConversation = conversations.find((conversation) => conversation.id === activeConversationId);
  const messages = useMemo(() => activeConversation?.messages ?? [], [activeConversation]);
  const visibleConversations = useMemo(() => conversations
    .filter((conversation) => conversation.messages.length > 0)
    .filter((conversation) => !historySearch.trim() ||
      conversation.title.toLowerCase().includes(historySearch.trim().toLowerCase()) ||
      conversation.messages.some((message) => message.content.toLowerCase().includes(historySearch.trim().toLowerCase()))),
    [conversations, historySearch]);

  function setMessages(updater: (current: ChatMessage[]) => ChatMessage[]) {
    if (!activeConversationId) return;
    setConversations((current) => current.map((conversation) => {
      if (conversation.id !== activeConversationId) return conversation;
      const nextMessages = updater(conversation.messages);
      const firstUserMessage = nextMessages.find((message) => message.role === "user");
      return {
        ...conversation,
        messages: nextMessages,
        title: conversation.customTitle ? conversation.title : firstUserMessage ? firstUserMessage.content.trim().slice(0, 48) : "New chat",
        updatedAt: timestampNow()
      };
    }));
  }
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [provider, setProvider] = useState<Provider>("auto");
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [status, setStatus] = useState<"idle" | "connecting" | "streaming">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [speakingId, setSpeakingId] = useState("");
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const voiceSessionRef = useRef(0);
  const [isRecording, setIsRecording] = useState(false);
  const [accountName, setAccountName] = useState("Ozlind user");
  const [accountUserId, setAccountUserId] = useState<string | null>(null);
  const [cloudSyncReady, setCloudSyncReady] = useState(false);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState("");
  const [savedMemories, setSavedMemories] = useState<SavedMemory[]>([]);
  const [memoryEnabled, setMemoryEnabled] = useState(false);
  const [savedArtifactIds, setSavedArtifactIds] = useState<string[]>([]);
  const [artifactNotice, setArtifactNotice] = useState("");
  const cloudSyncQueue = useRef<Promise<void>>(Promise.resolve());
  const isBusy = status !== "idle";
  const activeProject = projects.find((project) => project.id === activeProjectId);
  const workspaceContext = useMemo(() => buildWorkspaceContext(
    activeProject ? {
      name: activeProject.name,
      description: activeProject.description,
      instructions: activeProject.instructions,
      files: (activeProject.project_files || []).map((file) => ({ name: file.name, content: file.content }))
    } : null,
    savedMemories,
    memoryEnabled
  ), [activeProject, savedMemories, memoryEnabled]);

  useEffect(() => {
    const syncProviderPreference = () => {
      try {
        const raw = window.localStorage.getItem("ozlind:preferences:v1");
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === "object") {
          const preferred = (parsed as Record<string, unknown>).preferredProvider;
          if (preferred === "auto" || preferred === "gemini" || preferred === "groq") setProvider(preferred);
        }
      } catch { /* Keep the safe automatic provider default. */ }
    };
    syncProviderPreference();
    window.addEventListener("ozlind:preferences-updated", syncProviderPreference);
    window.addEventListener("storage", syncProviderPreference);
    return () => {
      window.removeEventListener("ozlind:preferences-updated", syncProviderPreference);
      window.removeEventListener("storage", syncProviderPreference);
    };
  }, []);

  useEffect(() => {
    const syncProfile = (event?: Event) => {
      const detail = event instanceof CustomEvent && typeof event.detail === "string" ? event.detail : "";
      if (detail) { setAccountName(detail); return; }
      try { setAccountName(window.localStorage.getItem("ozlind:profile:v1") || "Ozlind user"); }
      catch { setAccountName("Ozlind user"); }
    };
    syncProfile();
    window.addEventListener("ozlind:profile-updated", syncProfile);
    window.addEventListener("storage", syncProfile);
    return () => {
      window.removeEventListener("ozlind:profile-updated", syncProfile);
      window.removeEventListener("storage", syncProfile);
    };
  }, []);

  useEffect(() => {
    function handleGlobalShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setConversationMenuId("");
      }
    }
    function closeConversationMenu(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest(".history-menu, .history-menu-toggle, .conversation-menu, .conversation-menu-trigger, .message-overflow-menu, .message-overflow-trigger")) return;
      setConversationMenuId("");
    }
    window.addEventListener("keydown", handleGlobalShortcut);
    document.addEventListener("pointerdown", closeConversationMenu);
    return () => {
      window.removeEventListener("keydown", handleGlobalShortcut);
      document.removeEventListener("pointerdown", closeConversationMenu);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      void (async () => {
        let recent: Conversation[] = [];
        let resolvedUserId: string | null = null;
        let syncReady = false;
        let displayName = "Ozlind user";

        const readLocal = (key: string): Conversation[] => {
          try {
            const stored = window.localStorage.getItem(key);
            const parsed: unknown = stored ? JSON.parse(stored) : [];
            return Array.isArray(parsed)
              ? parsed.filter(isConversation).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_SAVED_CONVERSATIONS)
              : [];
          } catch {
            return [];
          }
        };

        try {
          const supabase = createClient();
          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          let authUser: { id: string; email?: string } | null = null;
          if (sessionData.session) {
            const { data: authData, error: authError } = await supabase.auth.getUser();
            if (authError) throw authError;
            authUser = authData.user;
          }

          if (authUser) {
            resolvedUserId = authUser.id;
            displayName = authUser.email || "Ozlind member";
            const { data: profile } = await supabase.from("profiles")
              .select("display_name").eq("id", authUser.id).maybeSingle();
            if (typeof profile?.display_name === "string" && profile.display_name.trim()) {
              displayName = profile.display_name.trim();
            }

            const { data, error } = await supabase.from("conversations")
              .select("id,title,updated_at,metadata,messages(id,role,content,metadata,created_at)")
              .eq("user_id", authUser.id)
              .order("updated_at", { ascending: false })
              .limit(MAX_SAVED_CONVERSATIONS);
            if (error) throw error;

            const rows = Array.isArray(data) ? data : [];
            recent = rows.map((row: {
              id: string; title: string; updated_at: string; metadata?: unknown;
              messages?: Array<{ id: string; role: string; content: string; metadata?: unknown; created_at?: string }>;
            }) => ({
              id: row.id,
              title: typeof row.title === "string" ? row.title : "New chat",
              updatedAt: Date.parse(row.updated_at) || timestampNow(),
              ...(row.metadata && typeof row.metadata === "object" && typeof (row.metadata as Record<string, unknown>).projectId === "string" ? { projectId: (row.metadata as Record<string, string>).projectId } : {}),
              ...(row.metadata && typeof row.metadata === "object" && (row.metadata as Record<string, unknown>).customTitle === true ? { customTitle: true } : {}),
              messages: (Array.isArray(row.messages) ? row.messages : [])
                .filter((message) => (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
                .sort((a, b) => (Date.parse(a.created_at || "") || 0) - (Date.parse(b.created_at || "") || 0))
                .slice(-MAX_SAVED_MESSAGES)
                .map((message) => {
                  const metadata = message.metadata && typeof message.metadata === "object"
                    ? message.metadata as Record<string, unknown> : {};
                  const sources = Array.isArray(metadata.sources)
                    ? metadata.sources.filter((source): source is { title: string; url: string } =>
                        !!source && typeof source === "object" &&
                        typeof (source as { title?: unknown }).title === "string" &&
                        typeof (source as { url?: unknown }).url === "string" &&
                        /^https?:\/\//i.test((source as { url: string }).url))
                    : undefined;
                  const feedback: ChatMessage["feedback"] =
                    metadata.feedback === "up" || metadata.feedback === "down"
                      ? metadata.feedback as "up" | "down"
                      : undefined;
                  const parsedMessage: ChatMessage = {
                    id: message.id,
                    role: message.role as Role,
                    content: message.content,
                    ...(typeof metadata.provider === "string" ? { provider: metadata.provider } : {}),
                    ...(typeof metadata.model === "string" ? { model: metadata.model } : {}),
                    ...(metadata.fallback === true ? { fallback: true } : {}),
                    ...(feedback ? { feedback } : {}),
                    ...(sources?.length ? { sources } : {})
                  };
                  return parsedMessage;
                })
            })).filter((conversation: Conversation) => !!conversation.id);
            if (recent.length === 0) {
              recent = readLocal(`${HISTORY_KEY}:user:${authUser.id}`);
            }
            syncReady = true;
          } else {
            recent = readLocal(HISTORY_KEY);
          }
        } catch (error) {
          // Fail closed for cloud data: never fall back to another account's local cache.
          setErrorMessage(error instanceof Error
            ? "Your account could not be reached. Check your connection; this device's local chats are still available."
            : "Your account could not be reached. Check your connection and try again.");
          recent = readLocal(HISTORY_KEY);
        }

        if (cancelled) return;
        if (resolvedUserId) {
          setAccountUserId(resolvedUserId);
          setCloudSyncReady(syncReady);
          setAccountName(displayName);
        }
        if (recent.length === 0) {
          recent = [{ id: newId(), title: "New chat", updatedAt: timestampNow(), messages: [] }];
        }
        setConversations(recent);
        setActiveConversationId(recent[0].id);
        setActiveProjectId(recent[0].projectId || "");
        setHistoryLoaded(true);
      })();
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!accountUserId || !cloudSyncReady) return;
    let cancelled = false;
    void (async () => {
      try {
        const client = createClient();
        const [{ data: projectRows, error: projectError }, { data: profile, error: profileError }] = await Promise.all([
          client.from("projects").select("id,name,description,instructions,project_files(id,name,mime_type,content)").eq("user_id", accountUserId).order("updated_at", { ascending: false }),
          client.from("profiles").select("memory_enabled").eq("id", accountUserId).maybeSingle()
        ]);
        if (projectError) throw projectError;
        if (profileError) throw profileError;
        const enabled = profile?.memory_enabled === true;
        let memoryRows: SavedMemory[] = [];
        if (enabled) {
          const { data, error: memoryError } = await client.from("user_memories")
            .select("id,category,content").eq("user_id", accountUserId)
            .order("updated_at", { ascending: false }).limit(8);
          if (memoryError) throw memoryError;
          memoryRows = (data || []) as SavedMemory[];
        }
        if (cancelled) return;
        const rows = (projectRows || []) as unknown as WorkspaceProject[];
        setProjects(rows);
        setSavedMemories((memoryRows || []) as SavedMemory[]);
        setMemoryEnabled(enabled);
        const requested = new URLSearchParams(window.location.search).get("project") || "";
        const preferred = rows.some((project) => project.id === requested) ? requested
          : rows.some((project) => project.id === activeProjectId) ? activeProjectId : "";
        setActiveProjectId(preferred);
        if (requested && preferred === requested) {
          const projectConversation: Conversation = {
            id: newId(),
            title: "New chat",
            updatedAt: timestampNow(),
            messages: [],
            projectId: requested
          };
          setConversations((current) => [projectConversation, ...current].slice(0, MAX_SAVED_CONVERSATIONS));
          setActiveConversationId(projectConversation.id);
          setDraft("");
          setAttachment(null);
          setErrorMessage("");
          window.history.replaceState(null, "", window.location.pathname);
        }
      } catch (error) {
        console.warn("Ozlind project context could not be loaded.", error);
        if (!cancelled) setErrorMessage("Project and memory context could not be loaded. Your regular chats are still available.");
      }
    })();
    return () => { cancelled = true; };
  }, [accountUserId, cloudSyncReady]);

  function chooseProject(projectId: string) {
    setActiveProjectId(projectId);
    if (!activeConversationId) return;
    setConversations((current) => current.map((conversation) =>
      conversation.id === activeConversationId
        ? {
            ...conversation,
            ...(projectId ? { projectId } : { projectId: undefined }),
            updatedAt: timestampNow()
          }
        : conversation
    ));
  }

  useEffect(() => {
    if (!historyLoaded) return;
    const recent = [...conversations]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SAVED_CONVERSATIONS)
      .map((conversation) => ({ ...conversation, messages: conversation.messages.slice(-MAX_SAVED_MESSAGES) }));
    const storageKey = accountUserId ? `${HISTORY_KEY}:user:${accountUserId}` : HISTORY_KEY;

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(recent));
    } catch {
      console.warn("Ozlind could not persist chat history in this browser.");
    }

    if (!accountUserId || !cloudSyncReady) return;
    const timeout = window.setTimeout(() => {
      const sync = async () => {
        const supabase = createClient();
        for (const conversation of recent) {
          const { error: conversationError } = await supabase.from("conversations").upsert({
            id: conversation.id,
            user_id: accountUserId,
            title: conversation.title.slice(0, 200) || "New chat",
            metadata: {
              ...(conversation.projectId ? { projectId: conversation.projectId } : {}),
              ...(conversation.customTitle ? { customTitle: true } : {})
            },
            updated_at: new Date(conversation.updatedAt).toISOString()
          }, { onConflict: "id" });
          if (conversationError) throw conversationError;

          const messageRows = conversation.messages.map((message) => ({
            id: message.id,
            conversation_id: conversation.id,
            user_id: accountUserId,
            role: message.role,
            content: message.content.slice(0, 100_000),
            metadata: {
              ...(message.provider ? { provider: message.provider } : {}),
              ...(message.model ? { model: message.model } : {}),
              ...(message.fallback ? { fallback: true } : {}),
              ...(message.feedback ? { feedback: message.feedback } : {}),
              ...(message.sources ? { sources: message.sources.slice(0, 12) } : {})
            }
          }));

          const { data: existing, error: existingError } = await supabase.from("messages")
            .select("id").eq("conversation_id", conversation.id).eq("user_id", accountUserId);
          if (existingError) throw existingError;
          const keep = new Set(messageRows.map((message) => message.id));
          const staleIds = (existing || []).map((message: { id: string }) => message.id).filter((id: string) => !keep.has(id));
          if (staleIds.length) {
            const { error: deleteError } = await supabase.from("messages").delete()
              .eq("conversation_id", conversation.id).eq("user_id", accountUserId).in("id", staleIds);
            if (deleteError) throw deleteError;
          }
          if (messageRows.length) {
            const { error: messageError } = await supabase.from("messages")
              .upsert(messageRows, { onConflict: "id" });
            if (messageError) throw messageError;
          }
        }
      };
      cloudSyncQueue.current = cloudSyncQueue.current.catch(() => undefined).then(sync).catch((error: unknown) => {
        console.error("Ozlind cloud history sync failed.", error);
        setErrorMessage("Cloud sync could not finish. Your latest chats remain saved on this device.");
      });
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [conversations, historyLoaded, accountUserId, cloudSyncReady]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, [messages]);

  useEffect(() => {
    const textarea = composerRef.current?.querySelector("textarea");
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 190)}px`;
  }, [draft]);

  useEffect(() => () => {
    voiceSessionRef.current += 1;
    abortRef.current?.abort();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    speechRef.current = null;
    if (recorderRef.current) {
      recorderRef.current.onstop = null;
      recorderRef.current.stream.getTracks().forEach((track) => track.stop());
      if (recorderRef.current.state !== "inactive") recorderRef.current.stop();
    }
  }, []);


  function cancelVoiceRecording() {
    // Invalidate a pending microphone permission request as well as active capture.
    voiceSessionRef.current += 1;
    const recorder = recorderRef.current;
    if (!recorder) {
      setIsRecording(false);
      return;
    }
    recorder.onstop = null;
    recorder.onerror = null;
    recorder.stream.getTracks().forEach((track) => track.stop());
    if (recorder.state !== "inactive") recorder.stop();
    recorderRef.current = null;
    recordingChunksRef.current = [];
    setIsRecording(false);
  }

  function startNewChat() {
    stopReading();
    cancelVoiceRecording();
    abortRef.current?.abort();
    abortRef.current = null;
    const conversation: Conversation = { id: newId(), title: "New chat", updatedAt: timestampNow(), messages: [] };
    setConversationMenuId("");
    setConversations((current) => [conversation, ...current].slice(0, MAX_SAVED_CONVERSATIONS));
    setActiveConversationId(conversation.id);
    setActiveProjectId("");
    setSidebarOpen(false);
    setDraft("");
    setAttachment(null);
    setStatus("idle");
    setErrorMessage("");
    setConversationMenuId("");
  }

  function renameConversation(conversationId: string) {
    if (isBusy) return;
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation) return;
    const proposed = window.prompt("Rename conversation", conversation.title);
    if (proposed === null) return;
    const title = proposed.trim().slice(0, 80);
    if (!title) {
      setErrorMessage("A conversation title cannot be empty.");
      setConversationMenuId("");
      return;
    }
    setConversations((current) => current.map((item) => item.id === conversationId
      ? { ...item, title, customTitle: true, updatedAt: timestampNow() }
      : item));
    setConversationMenuId("");
  }

  async function deleteConversation(conversationId: string) {
    if (isBusy) return;
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation) return;
    if (!window.confirm(`Delete “${conversation.title}”? This cannot be undone.`)) return;
    setConversationMenuId("");
    if (accountUserId && cloudSyncReady) {
      const { error } = await createClient().from("conversations").delete()
        .eq("id", conversationId).eq("user_id", accountUserId);
      if (error) {
        setErrorMessage("This conversation could not be deleted from cloud history. Please try again.");
        return;
      }
    }
    const remaining = conversations.filter((item) => item.id !== conversationId);
    const nextActive = remaining[0] ?? { id: newId(), title: "New chat", updatedAt: timestampNow(), messages: [] };
    setConversations(remaining.length ? remaining : [nextActive]);
    if (conversationId === activeConversationId) {
      stopReading();
      cancelVoiceRecording();
      abortRef.current?.abort();
      abortRef.current = null;
      setStatus("idle");
      setActiveConversationId(nextActive.id);
      setActiveProjectId(nextActive.projectId || "");
      setDraft("");
      setAttachment(null);
      setErrorMessage("");
    }
  }

  function openConversation(conversationId: string) {
    if (isBusy || conversationId === activeConversationId) return;
    stopReading();
    cancelVoiceRecording();
    abortRef.current?.abort();
    abortRef.current = null;
    setActiveConversationId(conversationId);
    setActiveProjectId(conversations.find((item) => item.id === conversationId)?.projectId || "");
    setConversationMenuId("");
    setSidebarOpen(false);
    setDraft("");
    setAttachment(null);
    setStatus("idle");
    setErrorMessage("");
  }

  async function toggleVoiceRecording() {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErrorMessage("Voice recording is not supported in this browser.");
      return;
    }
    const session = ++voiceSessionRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== voiceSessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const preferredType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = preferredType
        ? new MediaRecorder(stream, { mimeType: preferredType })
        : new MediaRecorder(stream);
      recordingChunksRef.current = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        recordingChunksRef.current = [];
        setIsRecording(false);
        setErrorMessage("The microphone recording failed. Please try again.");
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        recordingChunksRef.current = [];
        if (!blob.size) return;
        if (blob.size > 4 * 1024 * 1024) {
          setErrorMessage("This recording is too large. Please record a shorter message (under 4 MB).");
          return;
        }
        const transcriptionController = new AbortController();
        abortRef.current = transcriptionController;
        setStatus("connecting");
        setErrorMessage("");
        try {
          const form = new FormData();
          const extension = blob.type.includes("mp4") ? "m4a" : "webm";
          form.append("audio", blob, `voice-message.${extension}`);
          const response = await fetch("/api/transcribe", { method: "POST", body: form, cache: "no-store", signal: transcriptionController.signal });
          const body: unknown = await response.json().catch(() => null);
          if (!response.ok) throw new Error(errorText(body, `Transcription failed (HTTP ${response.status}).`));
          const transcript = body && typeof body === "object" && "text" in body ? (body as { text?: unknown }).text : null;
          if (typeof transcript !== "string" || !transcript.trim()) throw new Error("No speech could be detected.");
          setDraft((current) => current ? `${current.trim()} ${transcript.trim()}` : transcript.trim());
        } catch (error) {
          if (!transcriptionController.signal.aborted) {
            setErrorMessage(error instanceof Error ? error.message : "Voice transcription failed.");
          }
        } finally {
          if (abortRef.current === transcriptionController) {
            abortRef.current = null;
            setStatus("idle");
          }
        }
      };
      recorder.start(250);
      setIsRecording(true);
      setErrorMessage("");
    } catch {
      if (session === voiceSessionRef.current) {
        setErrorMessage("Allow microphone access in your browser to use voice input.");
        setIsRecording(false);
      }
    }
  }

  async function saveAsArtifact(message: ChatMessage) {
    if (!accountUserId || !cloudSyncReady) {
      setErrorMessage("Sign in to save responses as editable Artifacts.");
      return;
    }
    if (savedArtifactIds.includes(message.id)) return;
    try {
      const firstLine = message.content.split("\n").map((line) => line.trim()).find(Boolean) || "Ozlind artifact";
      const title = firstLine.replace(/^#{1,6}\s*/, "").slice(0, 180) || "Ozlind artifact";
      const kind = /\`\`\`/.test(message.content) ? "code" : "document";
      const { error } = await createClient().from("artifacts").insert({
        user_id: accountUserId,
        title,
        kind,
        content: message.content.slice(0, 100_000)
      });
      if (error) throw error;
      setSavedArtifactIds((current) => [...current, message.id]);
      setArtifactNotice("Saved to Artifacts.");
    } catch {
      setErrorMessage("This response could not be saved as an Artifact. Please try again.");
    }
  }

  async function copyMessage(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(""), 1400);
    } catch {
      setErrorMessage("Clipboard access is unavailable in this browser.");
    }
  }

  function stopReading() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    speechRef.current = null;
    setSpeakingId("");
  }

  function readMessageAloud(message: ChatMessage) {
    if (speakingId === message.id) {
      stopReading();
      return;
    }
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      setErrorMessage("Read aloud is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const spokenText = message.content
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_~`|]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!spokenText) return;
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 1;
    utterance.onstart = () => setSpeakingId(message.id);
    utterance.onend = () => {
      if (speechRef.current === utterance) {
        speechRef.current = null;
        setSpeakingId("");
      }
    };
    utterance.onerror = () => {
      if (speechRef.current === utterance) {
        speechRef.current = null;
        setSpeakingId("");
        setErrorMessage("Ozlind could not read this response aloud.");
      }
    };
    speechRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }

  function deleteMessage(message: ChatMessage) {
    if (isBusy || !window.confirm("Delete this message? This cannot be undone.")) return;
    if (speakingId === message.id) stopReading();
    setMessages((current) => {
      const index = current.findIndex((item) => item.id === message.id);
      if (index < 0) return current;
      // Removing a user prompt also removes every response that depended on it.
      return message.role === "user" ? current.slice(0, index) : current.filter((item) => item.id !== message.id);
    });
  }

  function rateMessage(message: ChatMessage, feedback: "up" | "down") {
    if (isBusy) return;
    setMessages((current) => current.map((item) =>
      item.id === message.id
        ? { ...item, feedback: item.feedback === feedback ? undefined : feedback }
        : item
    ));
  }

  async function shareMessage(message: ChatMessage) {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Ozlind response", text: message.content });
      } else {
        await copyMessage(message);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      await copyMessage(message);
    }
  }

  function exportConversation() {
    if (!activeConversation || activeConversation.messages.length === 0) return;
    const markdown = [
      `# ${activeConversation.title || "Ozlind conversation"}`,
      "",
      ...activeConversation.messages.flatMap((message) => [
        `## ${message.role === "user" ? "You" : "Ozlind"}`,
        "",
        message.content,
        ""
      ])
    ].join("\n");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const filename = (activeConversation.title || "ozlind-chat")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "ozlind-chat";
    link.href = url;
    link.download = `${filename}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function clearConversation() {
    if (isBusy || messages.length === 0) return;
    if (!window.confirm("Clear all messages in this conversation? This cannot be undone.")) return;
    stopReading();
    setMessages(() => []);
    setDraft("");
    setErrorMessage("");
  }

  function retryLastResponse() {
    if (isBusy) return;
    const lastUserIndex = messages.findLastIndex((message) => message.role === "user");
    if (lastUserIndex < 0) return;
    const lastUserMessage = messages[lastUserIndex];
    // The original binary attachment is not retained in browser history.
    if (lastUserMessage.content.includes("[Attached file:")) {
      setErrorMessage("Please attach the original file again, then resend your request.");
      return;
    }
    setMessages((current) => current.slice(0, lastUserIndex));
    setDraft(lastUserMessage.content);
    setErrorMessage("");
    window.requestAnimationFrame(() => composerRef.current?.requestSubmit());
  }

  function editMessage(message: ChatMessage, index: number) {
    if (isBusy || message.role !== "user") return;
    setMessages((current) => current.slice(0, index));
    setDraft(message.content);
    setErrorMessage("");
  }

  function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!selectedFile) return;
    const extension = selectedFile.name.split(".").pop()?.toLowerCase();
    const inferredType = extension === "pdf" ? "application/pdf"
      : extension === "png" ? "image/png"
      : extension === "jpg" || extension === "jpeg" ? "image/jpeg"
      : extension === "webp" ? "image/webp"
      : extension === "mp4" ? "video/mp4"
      : extension === "webm" ? "video/webm" : "";
    const file = selectedFile.type ? selectedFile : inferredType
      ? new File([selectedFile], selectedFile.name, { type: inferredType })
      : selectedFile;
    if (!ACCEPTED_ATTACHMENT_TYPES.includes(file.type)) {
      setErrorMessage("Attach a PDF, PNG, JPEG, WebP, MP4, or WebM file.");
      return;
    }
    if (file.size === 0 || file.size > MAX_ATTACHMENT_BYTES) {
      setErrorMessage("Choose a non-empty file smaller than 10 MB.");
      return;
    }
    setErrorMessage("");
    setAttachment(file);
  }

  function regenerateResponse(index: number) {
    if (isBusy) return;
    const previousUser = messages.slice(0, index).reverse().find((message) => message.role === "user");
    if (!previousUser) return;
    const userIndex = messages.findIndex((message) => message.id === previousUser.id);
    setMessages((current) => current.slice(0, userIndex + 1));
    setDraft(previousUser.content);
    setErrorMessage("");
    window.requestAnimationFrame(() => composerRef.current?.requestSubmit());
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedAttachment = attachment;
    const content = draft.trim() || (selectedAttachment ? "Please analyze the attached file and explain its most important details." : "");
    if ((!content && !selectedAttachment) || isBusy) return;
    const visibleContent = selectedAttachment ? `${content}\n\n[Attached file: ${selectedAttachment.name}]` : content;
    const userMessage: ChatMessage = { id: newId(), role: "user", content: visibleContent };
    const assistantMessage: ChatMessage = { id: newId(), role: "assistant", content: "" };
    const previousMessages: { role: Role; content: string }[] = [];
    let remainingChars = 24_000 - content.length;
    for (let index = messages.length - 1; index >= 0 && previousMessages.length < 19; index -= 1) {
      const item = messages[index];
      const safeContent = item.content.length > 8_000 ? item.content.slice(0, 8_000) : item.content;
      if (!safeContent.trim() || safeContent.length > remainingChars) continue;
      previousMessages.unshift({ role: item.role, content: safeContent });
      remainingChars -= safeContent.length;
    }
    const requestMessages = [
      ...previousMessages,
      { role: "user" as const, content }
    ];
    setMessages((current) => [...current, userMessage, assistantMessage]);
    setDraft("");
    setErrorMessage("");
    setStatus("connecting");

    if (selectedAttachment) {
      const visionController = new AbortController();
      abortRef.current = visionController;
      try {
        const form = new FormData();
        form.append("file", selectedAttachment, selectedAttachment.name);
        form.append("messages", JSON.stringify(requestMessages));
        form.append("workspaceContext", workspaceContext);
        const response = await fetch("/api/vision", {
          method: "POST",
          body: form,
          cache: "no-store",
          signal: visionController.signal
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(errorText(body, `File analysis failed (HTTP ${response.status}).`));
        const result = body && typeof body === "object"
          ? body as { text?: unknown; provider?: unknown; model?: unknown }
          : {};
        if (typeof result.text !== "string" || !result.text.trim()) {
          throw new Error("Gemini returned an empty file analysis.");
        }
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id
            ? {
                ...message,
                content: result.text as string,
                provider: typeof result.provider === "string" ? result.provider : "gemini",
                model: typeof result.model === "string" ? result.model : "multimodal"
              }
            : message
        ));
      } catch (error) {
        if (!visionController.signal.aborted) {
          setErrorMessage(error instanceof Error ? error.message : "File analysis failed.");
        }
        setMessages((current) => current.filter((message) => message.id !== assistantMessage.id));
      } finally {
        if (abortRef.current === visionController) {
          abortRef.current = null;
          setStatus("idle");
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
        setAttachment(null);
      }
      return;
    }

    if (webSearchEnabled) {
      const researchController = new AbortController();
      abortRef.current = researchController;
      try {
        const response = await fetch("/api/research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider, messages: requestMessages, workspaceContext }),
          cache: "no-store",
          signal: researchController.signal
        });
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) throw new Error(errorText(body, `Research failed (HTTP ${response.status}).`));
        const result = body && typeof body === "object" ? body as { text?: unknown; provider?: unknown; model?: unknown; sources?: unknown } : {};
        if (typeof result.text !== "string" || !result.text.trim()) throw new Error("The research provider returned an empty answer.");
        const sources = Array.isArray(result.sources)
          ? result.sources.filter((item): item is { title: string; url: string } =>
              !!item && typeof item === "object" &&
              typeof (item as { title?: unknown }).title === "string" &&
              typeof (item as { url?: unknown }).url === "string" &&
              ((item as { url: string }).url.startsWith("https://") || (item as { url: string }).url.startsWith("http://"))
            ).slice(0, 8)
          : [];
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id
            ? { ...message, content: result.text as string, provider: typeof result.provider === "string" ? result.provider : "research", model: typeof result.model === "string" ? result.model : "web-search", sources }
            : message
        ));
      } catch (error) {
        if (!researchController.signal.aborted) {
          setErrorMessage(error instanceof Error ? error.message : "Live web research failed.");
        }
        setMessages((current) => current.filter((message) => message.id !== assistantMessage.id));
      } finally {
        if (abortRef.current === researchController) {
          abortRef.current = null;
          setStatus("idle");
        }
      }
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    let receivedText = false;
    let receivedDone = false;
    let streamHadError = false;
    let buffer = "";

    const handleFrame = (frame: string) => {
      if (controller.signal.aborted) return;
      const item = readEvent(frame);
      if (!item) return;
      if (item.event === "start") {
        const providerName = typeof item.data.provider === "string" ? item.data.provider : "";
        const modelName = typeof item.data.model === "string" ? item.data.model : "";
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id
            ? { ...message, provider: providerName, model: modelName, fallback: item.data.fallback === true }
            : message
        ));
        setStatus("streaming");
      } else if (item.event === "delta" && typeof item.data.text === "string") {
        receivedText = true;
        setStatus("streaming");
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id
            ? { ...message, content: message.content + (item.data.text as string) }
            : message
        ));
      } else if (item.event === "done") {
        receivedDone = true;
      } else if (item.event === "error") {
        streamHadError = true;
        setErrorMessage(typeof item.data.message === "string" ? item.data.message : "The response was interrupted.");
      }
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ provider, messages: requestMessages, workspaceContext }),
        signal: controller.signal,
        cache: "no-store"
      });

      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        throw new Error(errorText(body, `The service returned HTTP ${response.status}.`));
      }
      if (!response.body) throw new Error("Streaming is not available in this browser.");

      setStatus("streaming");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        for (const frame of frames) handleFrame(frame);
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleFrame(buffer);
      if (!receivedDone && !controller.signal.aborted && !streamHadError) {
        setErrorMessage("The connection ended before Ozlind completed its response.");
      }
      if (!receivedText) {
        setMessages((current) => current.filter((message) => message.id !== assistantMessage.id));
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
        setMessages((current) => current.filter((message) =>
          message.id !== assistantMessage.id || message.content.length > 0
        ));
      }
    } finally {
      if (controller.signal.aborted && !receivedText) {
        setMessages((current) => current.filter((message) => message.id !== assistantMessage.id));
      }
      if (abortRef.current === controller) {
        abortRef.current = null;
        setStatus("idle");
      }
    }
  }

  function handleComposerKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <>
      <main className={`workspace ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`} aria-label="Workspace navigation">
        <Link className="brand" href="/" aria-label="Ozlind home">
          <OzlindMark className="brand-symbol-svg" />
          <span className="brand-word">ozlind<span className="brand-period">.</span></span>
        </Link>

        <button className="new-chat-button" type="button" onClick={startNewChat} disabled={!historyLoaded}>
          <OzlindIcon name="oz-new-chat" size={18} /> New chat

        </button>

        <div className="sidebar-section">
          <p className="sidebar-label">MAIN</p>
          <Link href="/workspace" className="nav-item active"><OzlindIcon name="oz-sparkles" size={18} /> Assistant</Link>
        </div>
        <div className="sidebar-section">
          <p className="sidebar-label">WORKSPACES</p>
          <Link href="/projects" className="nav-item"><OzlindIcon name="oz-projects" size={18} /> Projects</Link>
        </div>

        <div className="sidebar-section recent-chats">
          <p className="sidebar-label">RECENT CHATS</p>
          <input
            className="history-search"
            type="search"
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
          />
          {visibleConversations.map((conversation) => (
            <div className="history-row" key={conversation.id}>
              <button className={`nav-item history-item ${conversation.id === activeConversationId ? "active" : ""}`} type="button" onClick={() => openConversation(conversation.id)} disabled={isBusy}>
                <OzlindIcon name="oz-history" size={17} /><span className="history-title">{conversation.title}</span>
              </button>
              <button className="history-menu-toggle" type="button" onClick={() => setConversationMenuId((current) => current === conversation.id ? "" : conversation.id)} disabled={isBusy} aria-label={`More actions for ${conversation.title}`} aria-haspopup="menu" aria-expanded={conversationMenuId === conversation.id} title="Conversation options"><OzlindIcon name="oz-more-vertical" size={16} /></button>
              {conversationMenuId === conversation.id && <div className="history-menu" role="menu" aria-label={`Actions for ${conversation.title}`}>
                <button type="button" role="menuitem" onClick={() => renameConversation(conversation.id)}><OzlindIcon name="oz-edit" size={14} /> Rename</button>
                <button type="button" role="menuitem" onClick={() => void deleteConversation(conversation.id)}><OzlindIcon name="oz-trash" size={14} /> Delete conversation</button>
              </div>}
            </div>
          ))}
          {historySearch.trim() && visibleConversations.length === 0 && <div className="history-empty-state"><p>No conversations match “{historySearch.trim()}”.</p><button type="button" onClick={() => setHistorySearch("")}>Clear search</button></div>}
          {!historySearch.trim() && conversations.every((conversation) => conversation.messages.length === 0) && <p className="history-empty">Your conversations will appear here.</p>}
        </div>

        <div className="sidebar-spacer" />
        <div className="sidebar-footer-nav"><Link href="/settings" className="nav-item"><OzlindIcon name="oz-settings" size={18} /> Settings</Link></div>
        <Link className="profile-row" href={accountUserId ? "/settings#account" : "/login"} aria-label={accountUserId ? "Open account settings" : "Sign in to sync your chats"}>
          <div className="profile-avatar">{accountName.trim().charAt(0).toUpperCase() || "O"}</div>
          <div><strong>{accountName}</strong><span>{accountUserId ? "Account · Cloud sync" : "Sign in to sync chats"}</span></div>
          <OzlindIcon className="profile-chevron" name="oz-chevron-right" size={16} />
        </Link>
      </aside>
      {sidebarOpen && <button className="mobile-sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}

      <section className="main-panel">
        <header className="topbar">
          <button className="mobile-nav-toggle" type="button" aria-label={sidebarOpen ? "Close navigation" : "Open navigation"} aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}><span /><span /><span /></button>
          <Link className="mobile-brand" href="/workspace" aria-label="Ozlind workspace">
            <OzlindMark className="mobile-brand-mark" />
            <span>ozlind<span className="mobile-brand-period">.</span></span>
          </Link>
          <button className="sidebar-collapse-toggle" type="button" onClick={() => setSidebarCollapsed((collapsed) => !collapsed)} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}><OzlindIcon name={sidebarCollapsed ? "oz-expand" : "oz-collapse"} size={17} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-separator">/</span><strong>Assistant</strong></div>
          <label className="workspace-project-control"><span>Project</span><select aria-label="Project context" value={activeProjectId} onChange={(event) => chooseProject(event.target.value)}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <div className="topbar-actions">
            <button className="mobile-compose-trigger" type="button" onClick={startNewChat} aria-label="Start a new chat" title="New chat">
              <OzlindIcon name="oz-new-chat" size={20} />
            </button>
            <button className="command-trigger workspace-command-trigger" type="button" onClick={() => setCommandOpen(true)} aria-label="Open quick actions" title="Quick actions · Ctrl K">
              <span className="desktop-search-icon"><OzlindIcon name="oz-search" size={16} /></span>
              <span className="mobile-more-icon"><OzlindIcon name="oz-more-vertical" size={20} /></span>
              <span>Actions</span><kbd>Ctrl K</kbd>
            </button>
          </div>
        </header>

        <div className="chat-scroll">
          {messages.length === 0 ? (
            <section className="welcome" aria-labelledby="welcome-title">
              <div className="welcome-mark"><OzlindMark className="welcome-brand-mark" /></div>
              <p className="welcome-kicker">YOUR AI WORKSPACE</p>
              <h1 id="welcome-title">What would you like<br className="welcome-title-break" /> to <span>work on?</span></h1>
              <p className="welcome-copy">Ask a question, research a topic, or bring a file. Start with a prompt or choose a shortcut.</p>
              <div className="welcome-quick-actions" aria-label="Start with a capability">
                <button type="button" onClick={() => { setWebSearchEnabled(true); composerRef.current?.querySelector("textarea")?.focus(); }}><OzlindIcon name="oz-globe" size={17} /> Research a topic</button>
                <button type="button" onClick={() => fileInputRef.current?.click()}><OzlindIcon name="oz-attach" size={17} /> Analyze a file</button>
                <button type="button" onClick={() => void toggleVoiceRecording()}><OzlindIcon name="oz-mic" size={17} /> Use voice</button>
              </div>
              <div className="suggestion-grid">
                {suggestions.map((suggestion, index) => (
                  <button className="suggestion-card" key={suggestion.title} type="button" onClick={() => setDraft(suggestion.prompt)}>
                    <span className={`suggestion-icon suggestion-icon-${index + 1}`} aria-hidden="true"><OzlindIcon name={suggestion.icon} size={18} /></span>
                    <span><strong>{suggestion.title}</strong><small>{["Explore possibilities", "Get to the heart of it", "Turn goals into action", "Improve quality"][index]}</small></span>
                    <OzlindIcon className="suggestion-arrow" name="oz-chevron-right" size={16} />
                  </button>
                ))}
              </div>
              <div className="welcome-footnote"><OzlindIcon name="oz-sparkles" size={14} /> Ozlind can make mistakes. Verify important information.</div>
            </section>
          ) : (
            <section className="conversation" aria-label="Conversation" aria-live="polite" aria-relevant="additions text">
              <div className="conversation-heading">
                <span>{activeConversation?.title || "NEW CONVERSATION"}</span>
                <div className="conversation-tools">
                  <button type="button" className="conversation-menu-trigger" onClick={() => setConversationMenuId((current) => current === "active" ? "" : "active")} disabled={isBusy} aria-haspopup="menu" aria-expanded={conversationMenuId === "active"}><OzlindIcon name="oz-more-vertical" size={16} /> More</button>
                  {conversationMenuId === "active" && <div className="conversation-menu" role="menu" aria-label="Conversation actions">
                    <button type="button" role="menuitem" onClick={() => { setConversationMenuId(""); exportConversation(); }}><OzlindIcon name="oz-download" size={14} /> Export as Markdown</button>
                    <button type="button" role="menuitem" onClick={() => { setConversationMenuId(""); clearConversation(); }} disabled={isBusy}><OzlindIcon name="oz-close" size={14} /> Clear messages</button>
                  </div>}
                </div>
              </div>
              {messages.map((message, index) => (
                <article className={`message-row ${message.role}`} key={message.id}>
                  <div className={`message-avatar ${message.role === "assistant" ? "assistant-avatar" : "user-avatar"}`}>
                    {message.role === "assistant" ? <OzlindMark className="message-brand-mark" /> : (accountName.trim().charAt(0).toUpperCase() || "U")}
                  </div>
                  <div className="message-body">
                    <div className="message-meta">
                      <strong>{message.role === "assistant" ? "Ozlind" : "You"}</strong>
                      {message.role === "assistant" && message.provider && <span>{[message.provider, message.model].filter(Boolean).join(" · ")}{message.fallback ? " · fallback" : ""}</span>}
                    </div>
                    {message.content ? (
                      <RichText content={message.content} />
                    ) : (
                      <div className="typing-indicator" aria-label="Ozlind is thinking"><i /><i /><i /></div>
                    )}
                    {message.role === "assistant" && message.sources && message.sources.length > 0 && (
                      <div className="message-sources" aria-label="Research sources">
                        <strong>Sources</strong>
                        {message.sources.map((source) => (
                          <a href={source.url} key={source.url} target="_blank" rel="noopener noreferrer">{source.title} <OzlindIcon name="oz-chevron-right" size={13} /></a>
                        ))}
                      </div>
                    )}
                    {message.role === "assistant" && message.content && (
                      <div className="message-actions" aria-label="Assistant message actions">
                        <button type="button" onClick={() => void copyMessage(message)} aria-label="Copy response" title="Copy response"><OzlindIcon name={copiedId === message.id ? "oz-check" : "oz-copy"} size={15} />{copiedId === message.id ? "Copied" : "Copy"}</button>
                        <button type="button" onClick={() => readMessageAloud(message)} aria-label={speakingId === message.id ? "Stop reading aloud" : "Read response aloud"} title={speakingId === message.id ? "Stop reading aloud" : "Read aloud"} aria-pressed={speakingId === message.id}>
                          <OzlindIcon name={speakingId === message.id ? "oz-stop" : "oz-voice-wave"} size={15} />{speakingId === message.id ? "Stop" : "Read aloud"}
                        </button>
                        {!isBusy && message.id === messages[messages.length - 1]?.id && (
                          <button type="button" onClick={() => regenerateResponse(index)} aria-label="Regenerate response" title="Regenerate response"><OzlindIcon name="oz-regenerate" size={15} />Regenerate</button>
                        )}
                        <button type="button" onClick={() => rateMessage(message, "up")} aria-label="Good response" title="Good response" aria-pressed={message.feedback === "up"}><OzlindIcon name="oz-like" size={15} /></button>
                        <button type="button" onClick={() => rateMessage(message, "down")} aria-label="Bad response" title="Bad response" aria-pressed={message.feedback === "down"}><OzlindIcon name="oz-dislike" size={15} /></button>
                        <button type="button" onClick={() => void shareMessage(message)} aria-label="Share response" title="Share response"><OzlindIcon name="oz-share" size={15} />Share</button>
                        <button type="button" onClick={() => void saveAsArtifact(message)} aria-label="Save as editable Artifact" title="Save as editable Artifact" aria-pressed={savedArtifactIds.includes(message.id)}><OzlindIcon name={savedArtifactIds.includes(message.id) ? "oz-check" : "oz-code"} size={15} />{savedArtifactIds.includes(message.id) ? "Saved" : "Save as Artifact"}</button>
                        <div className="message-overflow">
                          <button type="button" className="message-overflow-trigger" onClick={() => setConversationMenuId((current) => current === ("message:" + message.id) ? "" : ("message:" + message.id))} disabled={isBusy} aria-label="More message actions" aria-haspopup="menu" aria-expanded={conversationMenuId === ("message:" + message.id)} title="More actions"><OzlindIcon name="oz-more-vertical" size={16} /></button>
                          {conversationMenuId === ("message:" + message.id) && <div className="message-overflow-menu" role="menu" aria-label="Message actions">
                            <button type="button" role="menuitem" onClick={() => { setConversationMenuId(""); deleteMessage(message); }}><OzlindIcon name="oz-trash" size={14} /> Delete message</button>
                          </div>}
                        </div>
                      </div>
                    )}
                    {message.role === "user" && !isBusy && (
                      <div className="message-actions" aria-label="Your message actions">
                        <button type="button" onClick={() => editMessage(message, index)} aria-label="Edit message" title="Edit message"><OzlindIcon name="oz-edit" size={15} />Edit</button>
                        <div className="message-overflow">
                          <button type="button" className="message-overflow-trigger" onClick={() => setConversationMenuId((current) => current === ("message:" + message.id) ? "" : ("message:" + message.id))} disabled={isBusy} aria-label="More message actions" aria-haspopup="menu" aria-expanded={conversationMenuId === ("message:" + message.id)} title="More actions"><OzlindIcon name="oz-more-vertical" size={16} /></button>
                          {conversationMenuId === ("message:" + message.id) && <div className="message-overflow-menu" role="menu" aria-label="Message actions">
                            <button type="button" role="menuitem" onClick={() => { setConversationMenuId(""); deleteMessage(message); }}><OzlindIcon name="oz-trash" size={14} /> Delete message</button>
                          </div>}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              ))}
              <div ref={bottomRef} />
            </section>
          )}
        </div>

        <div className="composer-area">
          {artifactNotice && <div className="workspace-artifact-notice" role="status">{artifactNotice} <Link href="/artifacts">Open Artifacts</Link><button type="button" onClick={() => setArtifactNotice("")} aria-label="Dismiss"><OzlindIcon name="oz-close" size={14} /></button></div>}
          {errorMessage && <div className="error-banner" role="alert"><span>!</span><span className="error-message-text">{errorMessage}</span>{!isBusy && messages.some((message) => message.role === "user" && !message.content.includes("[Attached file:")) && <button className="error-retry-button" type="button" onClick={retryLastResponse}>Retry</button>}<button type="button" onClick={() => setErrorMessage("")} className="error-dismiss-button" aria-label="Dismiss error"><OzlindIcon name="oz-close" size={15} /></button></div>}
          <form className="composer" onSubmit={sendMessage} ref={composerRef}>
            <input
              ref={fileInputRef}
              className="attachment-input"
              type="file"
              accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,video/mp4,video/webm,.mp4,.webm"
              onChange={handleAttachmentChange}
              disabled={!historyLoaded || isBusy}
              aria-label="Choose a PDF, image, or short video"
            />
            {attachment && (
              <div className="attachment-chip">
                <span className="attachment-chip-icon" aria-hidden="true">
                  {attachment.type === "application/pdf" ? "PDF" : attachment.type.startsWith("video/") ? "VIDEO" : "IMAGE"}
                </span>
                <span className="attachment-chip-name">{attachment.name}</span>
                <span className="attachment-chip-size">{Math.max(1, Math.round(attachment.size / 1024))} KB</span>
                <button type="button" onClick={() => setAttachment(null)} disabled={isBusy} aria-label="Remove attachment"><OzlindIcon name="oz-close" size={14} /></button>
              </div>
            )}
            <textarea
              disabled={!historyLoaded || isBusy}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                event.currentTarget.style.height = "auto";
                event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 190)}px`;
              }}
              onKeyDown={handleComposerKeyDown}
              placeholder="Message Ozlind"
              rows={1}
              aria-label="Message Ozlind"
              maxLength={8000}
            />
            <div className="composer-toolbar">
              <div className="composer-options">
                <button
                  className="attach-button"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={!historyLoaded || isBusy}
                  aria-label="Attach a file"
                  title="Attach a PDF, image or short video (up to 10 MB)"
                >
                  <OzlindIcon name="oz-attach" size={20} />
                </button>
                <button className={`web-search-button ${webSearchEnabled ? "enabled" : ""}`} type="button" onClick={() => setWebSearchEnabled((value) => !value)} disabled={!historyLoaded || isBusy || !!attachment} aria-pressed={webSearchEnabled} title={attachment ? "Remove the attachment to use live web research." : "Use live web research"}>
                  <OzlindIcon name="oz-globe" size={17} />
                  <span>Research</span>
                </button>
                <button className={`voice-button ${isRecording ? "recording" : ""}`} type="button" onClick={() => void toggleVoiceRecording()} disabled={!historyLoaded || isBusy} aria-label={isRecording ? "Stop voice recording" : "Start voice recording"} title={isRecording ? "Stop recording" : "Speak your message"}>
                  {isRecording ? <OzlindIcon name="oz-stop" size={18} /> : <OzlindIcon name="oz-mic" size={19} />}
                </button>
                <span className="composer-hint">{isRecording ? "Listening…" : "Shift + Enter for a new line"}</span>
              </div>
              {isBusy ? (
                <button className="send-button stop-button" type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop generating" title="Stop generating">
                  <OzlindIcon name="oz-stop" size={17} />
                </button>
              ) : (
                <button className="send-button" type="submit" disabled={!historyLoaded || (!draft.trim() && !attachment)} aria-label="Send message" title="Send message">
                  <OzlindIcon name="oz-send" size={20} />
                </button>
              )}
            </div>
          </form>
          <p className="composer-disclaimer">Ozlind can make mistakes. Verify important information.</p>
        </div>
      </section>

    </main>
    <CommandPalette
      open={commandOpen}
      onClose={() => setCommandOpen(false)}
      onNewChat={startNewChat}
      onFocusComposer={() => composerRef.current?.querySelector("textarea")?.focus()}
      onToggleWeb={() => setWebSearchEnabled((value) => !value)}
    />
    </>
  );
}
