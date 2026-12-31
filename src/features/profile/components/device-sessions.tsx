"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";

type Session = {
  id: string;
  current: boolean;
  issuedAt: number;
  expiresAt: number;
};
const endpoint = "/api/auth/sessions";

export function DeviceSessions() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function manage(id?: string) {
    setBusy(true);
    setStatus("");
    try {
      if (id) {
        await apiClient(endpoint, {
          method: "DELETE",
          body: JSON.stringify({ id }),
        });
        setSessions((list) => list?.filter((item) => item.id !== id) ?? null);
        setStatus("Session signed out");
      } else {
        const response = await apiClient<{ sessions: Session[] }>(endpoint);
        setSessions(response.data.sessions);
      }
    } catch {
      setSessions(null);
      setStatus("Couldn't update sessions. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2 border-t pt-4 text-sm">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        aria-expanded={sessions !== null}
        onClick={() => (sessions ? setSessions(null) : void manage())}
      >
        {sessions ? "Hide sessions" : "Manage sessions"}
      </Button>
      <p role="status">{busy ? "Updating sessions…" : status}</p>
      {sessions && (
        <>
          <p className="text-muted-foreground">
            Older sessions appear after they refresh.
          </p>
          <ul className="divide-y">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div>
                  <strong>
                    {session.current ? "This browser" : "Other session"}
                  </strong>
                  <p>
                    Token issued {new Date(session.issuedAt).toLocaleString()}
                  </p>
                  <p>Expires {new Date(session.expiresAt).toLocaleString()}</p>
                </div>
                {!session.current && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void manage(session.id)}
                  >
                    Sign out session
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
