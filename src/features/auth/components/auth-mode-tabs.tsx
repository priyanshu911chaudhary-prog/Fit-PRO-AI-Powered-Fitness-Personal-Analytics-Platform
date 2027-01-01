import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AuthMode } from "../types";

export function AuthModeTabs({ mode, onSwitchMode }: { mode: AuthMode; onSwitchMode: (mode: AuthMode) => void }) {
  return <Tabs value={mode} onValueChange={(value) => onSwitchMode(value === "register" ? "register" : "login")}>
    <TabsList className="w-full" aria-label="Account access">
      <TabsTrigger className="text-foreground/85 dark:text-foreground/85" value="login">Sign in</TabsTrigger>
      <TabsTrigger className="text-foreground/85 dark:text-foreground/85" value="register">Create account</TabsTrigger>
    </TabsList>
  </Tabs>;
}
