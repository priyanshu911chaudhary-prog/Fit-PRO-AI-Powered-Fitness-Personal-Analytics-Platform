import { History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { SheetTrigger } from "@/components/ui/sheet";

export function CoachChatHeader({ activeTitle, busy, onNewChat }: {
  activeTitle: string;
  busy: boolean;
  onNewChat: () => void;
}) {
  return (
    <CardHeader className="flex items-center gap-2 border-b px-3 py-2 sm:px-5">
      <div className="min-w-0 flex-1">
        <h1 className="text-base font-bold">AI Coach</h1>
        <p className="truncate text-xs text-muted-foreground" title={activeTitle}>{activeTitle}</p>
      </div>
      <SheetTrigger render={<Button variant="outline" aria-label="Chat history" className="min-h-11 px-2.5 sm:px-3" />}>
        <History aria-hidden="true" /><span className="hidden sm:inline">History</span>
      </SheetTrigger>
      <Button variant="outline" aria-label="New chat" onClick={onNewChat} disabled={busy} className="min-h-11 px-2.5 sm:px-3">
        <Plus aria-hidden="true" /><span className="hidden sm:inline">New chat</span>
      </Button>
    </CardHeader>
  );
}
