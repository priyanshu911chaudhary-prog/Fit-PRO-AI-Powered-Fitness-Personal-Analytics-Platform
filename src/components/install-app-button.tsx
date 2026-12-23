"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

export function InstallAppButton() {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const ios = window.navigator as Navigator & { standalone?: boolean };
    const updateDisplayMode = () => setInstalled(displayMode.matches || ios.standalone === true);
    const savePrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(undefined);
      setShowHelp(false);
    };

    updateDisplayMode();
    displayMode.addEventListener("change", updateDisplayMode);
    window.addEventListener("beforeinstallprompt", savePrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      displayMode.removeEventListener("change", updateDisplayMode);
      window.removeEventListener("beforeinstallprompt", savePrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    const browser = window.navigator as Navigator & { install?: () => Promise<unknown> };
    if (!prompt && typeof browser.install !== "function") {
      setShowHelp(true);
      return;
    }
    setInstalling(true);
    try {
      if (prompt) {
        setPrompt(undefined);
        await prompt.prompt();
      } else {
        await browser.install?.();
        setInstalled(true);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShowHelp(true);
    } finally {
      setInstalling(false);
    }
  }

  if (installed) return null;
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="px-2" aria-label="Install app"
        title="Install app" disabled={installing} onClick={() => void install()}>
        <Download aria-hidden="true" />
        <span className="hidden md:inline">Install app</span>
      </Button>
      <Dialog open={showHelp} onOpenChange={setShowHelp}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Install Fit-PRO</DialogTitle>
            <DialogDescription>Open Fit-PRO in its own window or from your home screen.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-sm">
            <li><strong>Chrome or Edge</strong> — use the install icon in the address bar or look for “Install” in the browser menu.</li>
            <li><strong>Safari on iPhone or iPad</strong> — open Share, then choose “Add to Home Screen”.</li>
            <li><strong>Safari on Mac</strong> — choose File, then “Add to Dock”.</li>
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
