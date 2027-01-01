"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useAuth } from "@/context/auth-context";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { ConversationSummary, ChatMessage } from "../types";
import {
  COACH_MESSAGE_LIMIT,
  DEFAULT_WELCOME_MESSAGE,
  LOCAL_STORAGE_ACTIVE_CHAT_KEY,
} from "../lib/constants";

export const ALLOWED_COACH_INTENT_PROMPTS: Record<string, string> = {
  "adjust-workout":
    "Can you help me adapt today's scheduled workout to my current time and energy level?",
  "protein-ideas":
    "I need some quick and healthy meal or snack ideas to hit my remaining protein target for today.",
  "hydration-plan": "Can you give me a simple plan to stay on track with my daily hydration goal?",
};

export interface ProcessStreamEventResult {
  chunk?: string;
  conversationId?: string;
  title?: string;
  error?: string;
  done?: boolean;
}

export function parseCoachStreamLine(line: string): ProcessStreamEventResult | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data: ")) return null;
  const rawData = trimmed.slice(6).trim();
  if (rawData === "[DONE]") return { done: true };
  try {
    const parsed = JSON.parse(rawData);
    return parsed;
  } catch {
    return { chunk: rawData + " " };
  }
}

function rememberChat(key: string, id: string | null) {
  try {
    if (!key) return;
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    // The current chat still works when browser storage is blocked.
  }
}

function savedChat(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const pageSize = 20;
const messagePageSize = 30;

async function conversationPage(offset: number, signal?: AbortSignal) {
  const res = await fetch("/api/coach/conversations?offset=" + offset + "&limit=" + (pageSize + 1), {
    signal,
  });
  if (!res.ok) throw new Error("Could not load history");
  const rows: ConversationSummary[] = (await res.json()).data.conversations;
  return { items: rows.slice(0, pageSize), more: rows.length > pageSize };
}

export function useCoachChat() {
  const { user } = useAuth();
  const chatKey = user?._id ? LOCAL_STORAGE_ACTIVE_CHAT_KEY + ":" + user._id : "";
  const searchParams = useSearchParams();
  const intent = searchParams?.get("intent");
  const initialPrompt = (intent && ALLOWED_COACH_INTENT_PROMPTS[intent]) || "";

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>("New chat");
  const [messages, setMessages] = useState<ChatMessage[]>([DEFAULT_WELCOME_MESSAGE]);
  const [input, setInput] = useState(initialPrompt);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [olderOffset, setOlderOffset] = useState(0);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const listRequest = useRef<AbortController | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const activeRequest = useRef<AbortController | null>(null);
  const historyRequest = useRef<AbortController | null>(null);
  const accumulatedRef = useRef<string>("");
  const msgIdCounter = useRef(1);

  useEffect(
    () => () => {
      activeRequest.current?.abort();
      listRequest.current?.abort();
      historyRequest.current?.abort();
    },
    [],
  );

  // Load conversation messages by ID
  const loadConversation = useCallback(
    async (convId: string, before?: number) => {
      historyRequest.current?.abort();
      const request = new AbortController();
      historyRequest.current = request;
      try {
        const offset = Math.max(0, (before ?? 0) - messagePageSize);
        if (before) setLoadingEarlier(true);
        else setIsLoadingMessages(true);
        const query = before
          ? "?offset=" + offset + "&limit=" + (before - offset)
          : "?latest=" + messagePageSize;
        const res = await fetch("/api/coach/conversations/" + encodeURIComponent(convId) + query, {
          signal: request.signal,
        });
        if (res.status === 404) return false;
        if (!res.ok) {
          throw new Error("Failed to load conversation");
        }
        const data = await res.json();
        if (data.success && data.data?.conversation) {
          request.signal.throwIfAborted();
          const conv = data.data.conversation;
          setOlderOffset(before ? offset : (conv.offset ?? 0));
          setActiveConversationId(conv._id);
          setActiveTitle(conv.title || "Consultation");
          rememberChat(chatKey, conv._id);

          if (Array.isArray(conv.messages) && conv.messages.length > 0) {
            const mappedMessages: ChatMessage[] = conv.messages.map(
              (
                m: { _id?: string; role: "user" | "assistant"; content: string; createdAt?: string },
                idx: number,
              ) => ({
                id: m._id || `msg-${(before ? offset : (conv.offset ?? 0)) + idx}`,
                role: m.role,
                content: m.content,
                timestamp: m.createdAt
                  ? new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "Recent",
              }),
            );
            setMessages((current) => (before ? [...mappedMessages, ...current] : mappedMessages));
          } else if (!before) {
            setMessages([DEFAULT_WELCOME_MESSAGE]);
          }
          return true;
        }
      } catch {
        if (!request.signal.aborted) toast.error("Could not open that chat. Try again from history.");
      } finally {
        if (historyRequest.current === request && !request.signal.aborted) {
          historyRequest.current = null;
          setIsLoadingMessages(false);
          setLoadingEarlier(false);
        }
      }
    },
    [chatKey],
  );

  useEffect(() => {
    if (!chatKey) return;
    let ignore = false;
    const controller = new AbortController();
    async function initConversations() {
      try {
        const { items, more } = await conversationPage(0, controller.signal);
        if (ignore) return;
        setConversations(items);
        setHasMore(more);
        const stored = savedChat(chatKey);
        if (stored && /^[a-f0-9]{24}$/i.test(stored) && (await loadConversation(stored))) return;
        if (!ignore && items.length && items[0]._id !== stored) await loadConversation(items[0]._id);
      } catch {
        if (!ignore) setHistoryError(true);
      } finally {
        if (!ignore) setIsLoadingConversations(false);
      }
    }

    void initConversations();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [loadConversation, historyAttempt, chatKey]);

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const request = new AbortController();
    listRequest.current?.abort();
    listRequest.current = request;
    setLoadingMore(true);
    try {
      const { items, more } = await conversationPage(conversations.length, request.signal);
      request.signal.throwIfAborted();
      setConversations((current) => {
        const seen = new Set(current.map((item) => item._id));
        return [...current, ...items.filter((item) => !seen.has(item._id))];
      });
      setHasMore(more);
    } catch {
      if (!request.signal.aborted) toast.error("Could not load older conversations. Try again.");
    } finally {
      if (listRequest.current === request) setLoadingMore(false);
    }
  }

  const handleNewChat = () => {
    if (activeRequest.current || loadingEarlier || isLoadingMessages) return;
    setOlderOffset(0);
    setActiveConversationId(null);
    setActiveTitle("New chat");
    setMessages([DEFAULT_WELCOME_MESSAGE]);
    setInput("");
    rememberChat(chatKey, null);
  };

  const handleDeleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/coach/conversations/${convId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Consultation deleted");
        setConversations((prev) => prev.filter((c) => c._id !== convId));
        if (activeConversationId === convId) {
          handleNewChat();
        }
      } else {
        toast.error("Failed to delete conversation");
      }
    } catch {
      toast.error("Network error deleting conversation");
    }
  };

  const handleSend = async (textToSend?: string) => {
    const prompt = (textToSend || input).trim();
    if (
      !prompt ||
      prompt.length > COACH_MESSAGE_LIMIT ||
      activeRequest.current ||
      loadingEarlier ||
      isLoadingMessages ||
      isLoadingConversations
    )
      return;
    const request = new AbortController();
    activeRequest.current = request;

    const currentTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsgId = `user-${msgIdCounter.current++}`;

    const userMessage: ChatMessage = {
      id: userMsgId,
      role: "user",
      content: prompt,
      timestamp: currentTime,
    };

    const cleanCurrentMessages =
      messages.length === 1 && messages[0].id.startsWith("welcome") ? [] : messages;

    const newMessages = [...cleanCurrentMessages, userMessage];
    setMessages(newMessages);
    setInput("");
    setIsStreaming(true);

    const assistantMsgId = `assistant-${msgIdCounter.current++}`;
    const assistantMessage: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      timestamp: currentTime,
    };

    setMessages((prev) => [...prev, assistantMessage]);
    accumulatedRef.current = "";

    const refreshList = async () => {
      listRequest.current?.abort();
      setLoadingMore(false);
      const controller = new AbortController();
      listRequest.current = controller;
      try {
        const { items, more } = await conversationPage(0, controller.signal);
        controller.signal.throwIfAborted();
        setConversations(items);
        setHasMore(more);
        setHistoryError(false);
      } catch {
        if (!controller.signal.aborted) setHistoryError(true);
      }
    };

    const clientMessageId = `turn-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    let turnConversationId = activeConversationId;
    let streamStarted = false;
    let streamFailedWithErrorEvent = false;

    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        signal: request.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Timezone": Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        body: JSON.stringify({
          message: prompt,
          conversationId: activeConversationId,
          clientMessageId,
        }),
      });

      if (response.status === 429) {
        setInput((draft) => draft || prompt);
        setMessages(cleanCurrentMessages.length ? cleanCurrentMessages : [DEFAULT_WELCOME_MESSAGE]);
        toast.error("You’ve reached the message limit. Wait a moment and try again.");
        return;
      }
      if (!response.ok) {
        throw new Error("Failed to connect to AI Coach stream");
      }

      const headerConvId = response.headers.get("X-Conversation-Id");
      if (headerConvId && headerConvId !== activeConversationId) {
        turnConversationId = headerConvId;
        setActiveConversationId(headerConvId);
        rememberChat(chatKey, headerConvId);
      }

      if (!response.body) {
        throw new Error("No response body available");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let lineBuffer = "";

      let streamComplete = false;
      while (!streamComplete) {
        const { done, value } = await reader.read();
        if (done) break;
        streamStarted = true;

        lineBuffer += decoder.decode(value, { stream: true });
        const lines = lineBuffer.split("\n");
        lineBuffer = lines.pop() ?? "";

        for (const line of lines) {
          const parsed = parseCoachStreamLine(line);
          if (!parsed) continue;

          if (parsed.done) {
            streamComplete = true;
            break;
          }

          if (parsed.error) {
            streamFailedWithErrorEvent = true;
            const safeError =
              typeof parsed.error === "string" &&
              !parsed.error.toLowerCase().includes("key") &&
              !parsed.error.toLowerCase().includes("secret")
                ? parsed.error
                : "AI service temporarily unavailable";
            toast.error(safeError);
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId
                  ? {
                      ...msg,
                      content: "I encountered an issue generating a response. Please try asking again.",
                    }
                  : msg,
              ),
            );
            break;
          }

          if (parsed.chunk) {
            accumulatedRef.current += parsed.chunk;
            const updatedContent = accumulatedRef.current;
            setMessages((prev) =>
              prev.map((msg) => (msg.id === assistantMsgId ? { ...msg, content: updatedContent } : msg)),
            );
          }

          if (parsed.conversationId) {
            setActiveConversationId(parsed.conversationId);
            rememberChat(chatKey, parsed.conversationId);
          }

          if (parsed.title) {
            setActiveTitle(parsed.title);
          }
        }

        if (streamFailedWithErrorEvent) {
          break;
        }
      }

      void reader.cancel().catch(() => {});
      if (!streamFailedWithErrorEvent && (!streamComplete || !accumulatedRef.current.trim())) {
        throw new Error("Coach response ended early");
      }

      void refreshList();
    } catch {
      if (request.signal.aborted) return;
      if (!streamStarted && !streamFailedWithErrorEvent) {
        try {
          const jsonRes = await fetch("/api/ai/chat", {
            method: "POST",
            signal: request.signal,
            headers: {
              "Content-Type": "application/json",
              "X-Timezone": Intl.DateTimeFormat().resolvedOptions().timeZone,
            },
            body: JSON.stringify({
              message: prompt,
              conversationId: turnConversationId,
              clientMessageId,
            }),
          });
          const data = await jsonRes.json();
          if (data.data?.reply) {
            void refreshList();
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId ? { ...msg, content: data.data.reply } : msg,
              ),
            );
            if (data.data.conversationId) {
              setActiveConversationId(data.data.conversationId);
              rememberChat(chatKey, data.data.conversationId);
            }
            if (data.data.title) {
              setActiveTitle(data.data.title);
            }
          } else {
            throw new Error("No reply from AI service");
          }
        } catch {
          if (request.signal.aborted) return;
          setInput((draft) => draft || prompt);
          toast.error("AI Coach currently unavailable. Please try again shortly.");
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    content: "The coach is temporarily unavailable. Your message is ready to try again.",
                  }
                : msg,
            ),
          );
        }
      } else if (!streamFailedWithErrorEvent) {
        toast.error("Connection to AI Coach was interrupted.");
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: accumulatedRef.current
                    ? `${accumulatedRef.current}\n\n[Response interrupted. Please try asking again.]`
                    : "I encountered a connection interruption. Please try asking again.",
                }
              : msg,
          ),
        );
      }
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        if (!request.signal.aborted) setIsStreaming(false);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229 &&
      !window.matchMedia("(pointer: coarse)").matches
    ) {
      e.preventDefault();
      handleSend();
    }
  };

  return {
    conversations,
    loadMore,
    loadingMore,
    hasMore,
    loadingEarlier,
    olderOffset,
    activeConversationId,
    activeTitle,
    messages,
    input,
    setInput,
    isStreaming,
    isLoadingConversations,
    isLoadingMessages,
    historyError,
    retryHistory: () => {
      setHistoryError(false);
      setIsLoadingConversations(true);
      setHistoryAttempt((attempt) => attempt + 1);
    },
    loadConversation,
    handleNewChat,
    handleDeleteConversation,
    handleSend,
    handleKeyDown,
  };
}
