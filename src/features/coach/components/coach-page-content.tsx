"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCoachChat } from "../hooks/use-coach-chat";
import { CoachDisclaimer } from "./coach-disclaimer";
import { CoachSidebar } from "./coach-sidebar";
import { CoachChatHeader } from "./coach-chat-header";
import { CoachMessageItem } from "./coach-message-item";
import { CoachSuggestions } from "./coach-suggestions";
import { CoachInputFooter } from "./coach-input-footer";

export function CoachPageContent() {
  const chat = useCoachChat();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isBehind, setIsBehind] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const followReply = useRef(true);
  const anchor = useRef<number | null>(null);
  const busy = chat.loadingEarlier || chat.isStreaming || chat.isLoadingConversations || chat.isLoadingMessages;
  const isWelcome = chat.messages.length === 1 && chat.messages[0].id === "welcome";

  useLayoutEffect(() => {
    const log = logRef.current;
    if (!log) return;
    if (anchor.current !== null && !chat.loadingEarlier) {
      log.scrollTop = log.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (followReply.current) log.scrollTop = log.scrollHeight;
  }, [chat.messages, chat.isLoadingConversations, chat.isLoadingMessages, chat.loadingEarlier]);

  function jumpToLatest() {
    followReply.current = true;
    setIsBehind(false);
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }

  function newChat() {
    jumpToLatest();
    chat.handleNewChat();
    setHistoryOpen(false);
  }

  return (
    <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
      <div className="journal-coach mx-auto flex w-full max-w-5xl flex-col px-2 py-2 sm:px-5 sm:py-3">
        <Card className="min-h-0 flex-1 gap-0 py-0">
          <CoachChatHeader activeTitle={chat.activeTitle} busy={busy} onNewChat={newChat} />
          <div className="relative flex min-h-0 flex-1 flex-col">
            <CardContent ref={logRef} role="log" aria-label="Conversation messages" aria-live={chat.isStreaming ? "off" : "polite"}
              tabIndex={0} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
              onScroll={(event) => {
                const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
                followReply.current = scrollHeight - scrollTop - clientHeight < 48;
                setIsBehind(!followReply.current);
              }}>
              {chat.isLoadingMessages || chat.isLoadingConversations ? (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading chat…
                </p>
              ) : (
                <>
                  {chat.olderOffset > 0 && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => {
                      const log = logRef.current;
                      if (!log || !chat.activeConversationId) return;
                      anchor.current = log.scrollHeight - log.scrollTop;
                      followReply.current = false;
                      void chat.loadConversation(chat.activeConversationId,chat.olderOffset);
                    }}>{chat.loadingEarlier ? "Loading earlier messages…" : "Load earlier messages"}</Button>
                  )}
                  {chat.messages.map((message, index) => (
                    <CoachMessageItem key={message.id} message={message}
                      isStreaming={chat.isStreaming && index === chat.messages.length - 1} />
                  ))}
                  {isWelcome && <CoachSuggestions isStreaming={busy} onSelectSuggestion={(prompt) => {
                    chat.setInput(prompt);
                    document.getElementById("coach-chat-input")?.focus();
                  }} />}
                </>
              )}
            </CardContent>
            {isBehind && (
              <Button variant="outline" size="sm" className="absolute bottom-2 right-3 shadow-sm" onClick={jumpToLatest}>
                <ArrowDown aria-hidden="true" /> Latest message
              </Button>
            )}
          </div>
          <p role="status" className="sr-only">{chat.isStreaming ? "Coach is writing a reply" : ""}</p>
          <CoachInputFooter input={chat.input} isStreaming={chat.isStreaming} busy={busy}
            onInputChange={chat.setInput} onKeyDown={(event) => {
              chat.handleKeyDown(event);
              if (event.defaultPrevented) jumpToLatest();
            }}
            onSend={() => { jumpToLatest(); void chat.handleSend(); }} />
          <CoachDisclaimer />
        </Card>
      </div>
      <SheetContent side="left" className="gap-0">
        <SheetHeader className="pr-14"><SheetTitle>Chat history</SheetTitle></SheetHeader>
        <CoachSidebar conversations={chat.conversations} activeConversationId={chat.activeConversationId}
          hasMore={chat.hasMore} loadingMore={chat.loadingMore} onLoadMore={chat.loadMore}
          historyError={chat.historyError} onRetryHistory={chat.retryHistory}
          isLoadingConversations={chat.isLoadingConversations} isStreaming={busy}
          onSelectConversation={(id) => {
            jumpToLatest();
            setHistoryOpen(false);
            void chat.loadConversation(id);
          }}
          onNewChat={newChat} onDeleteConversation={chat.handleDeleteConversation} />
      </SheetContent>
    </Sheet>
  );
}
