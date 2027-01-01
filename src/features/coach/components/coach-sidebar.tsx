import React from "react";
import { Calendar, Loader2, MessageSquare, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import type { ConversationSummary } from "../types";

interface CoachSidebarProps {
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  isLoadingConversations: boolean;
  hasMore:boolean;
  loadingMore:boolean;
  onLoadMore:()=>void;
  historyError: boolean;
  onRetryHistory: () => void;
  isStreaming: boolean;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string, e: React.MouseEvent) => void;
}

export function CoachSidebar({
  conversations,
  activeConversationId,
  isLoadingConversations,
  hasMore, loadingMore, onLoadMore,
  historyError,
  onRetryHistory,
  isStreaming,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
}: CoachSidebarProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Sidebar Header */}
      <div className="p-3.5 border-b border-border/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-primary" aria-hidden="true" />
          <span className="text-sm font-semibold text-foreground">
            Conversations
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={onNewChat}
          disabled={isStreaming}
          className="text-xs h-7 gap-1 border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 cursor-pointer font-medium"
        >
          <Plus className="size-3.5" />
          New
        </Button>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs min-h-0 custom-scrollbar">
        {isLoadingConversations ? (
          <div className="flex flex-col items-center justify-center p-8 text-muted-foreground gap-2">
            <Loader2 className="size-5 animate-spin text-emerald-700 dark:text-emerald-400" />
            <span className="text-xs">Loading conversations…</span>
          </div>
        ) : historyError ? (
          <div className="space-y-2 p-3">
            <p role="alert" className="text-sm">Chat history could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={onRetryHistory}>Try again</Button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="text-center py-12 px-4 text-muted-foreground space-y-2">
            <MessageSquare className="size-8 mx-auto opacity-30 text-emerald-700 dark:text-emerald-400" />
            <p className="text-sm font-semibold text-foreground">No conversations yet</p>
            <p className="text-xs text-muted-foreground">
              Send a message to start your first conversation.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv._id === activeConversationId;
            const formattedDate = conv.updatedAt
              ? new Date(conv.updatedAt).toLocaleDateString([], { month: "short", day: "numeric" })
              : "";

            return (
              <div
                key={conv._id}
                className={cn(
                  "group relative flex items-start justify-between p-3 rounded-xl border transition-all cursor-pointer",
                  isActive
                    ? "border-emerald-500/40 bg-emerald-500/10 shadow-sm"
                    : "border-transparent bg-muted/20 hover:bg-muted/40 hover:border-border/60"
                )}
              >
                <button type="button" disabled={isStreaming} onClick={() => onSelectConversation(conv._id)} className="flex flex-1 flex-col text-left min-w-0 pr-6 space-y-1">
                  <span className={cn("max-w-full font-semibold truncate text-xs", isActive ? "text-emerald-700 dark:text-emerald-400" : "text-foreground")}>
                    {conv.title || "Untitled chat"}
                  </span>
                  {conv.lastMessage && (
                    <p className="max-w-full text-xs text-muted-foreground truncate font-mono">
                      {conv.lastMessage.content}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground/70 font-mono pt-0.5">
                    <Calendar className="size-2.5 text-emerald-700 dark:text-emerald-400" />
                    <span>{formattedDate}</span>
                    <span>•</span>
                    <span>{conv.messageCount} msgs</span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isStreaming}
                  aria-label={`Delete ${conv.title || "untitled chat"}`}
                  onClick={(e) => onDeleteConversation(conv._id, e)}
                  className="absolute right-1 top-1 flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            );
          })
        )}
        {!historyError && hasMore && (
          <Button className="my-2 w-full" variant="outline" disabled={loadingMore || isStreaming}
            onClick={onLoadMore}>{loadingMore ? "Loading…" : "Load more conversations"}</Button>
        )}
      </div>
    </div>
  );
}
