"use client";

import { DeviceSessions } from "./device-sessions";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface ProfileSecurityCardProps {
  isOAuthUser: boolean;
  effectiveAuthProvider: string;
  oldPassword: string;
  setOldPassword: (val: string) => void;
  newPassword: string;
  setNewPassword: (val: string) => void;
  confirmPassword: string;
  setConfirmPassword: (val: string) => void;
  isChangingPassword: boolean;
  onChangePassword: (e: React.FormEvent) => void;
}

export function ProfileSecurityCard({
  isOAuthUser, effectiveAuthProvider, oldPassword, setOldPassword, newPassword, setNewPassword,
  confirmPassword, setConfirmPassword, isChangingPassword, onChangePassword,
}: ProfileSecurityCardProps) {
  const fields = [
    { id: "oldPassword", label: "Current password", autoComplete: "current-password", value: oldPassword, onChange: setOldPassword },
    { id: "newPassword", label: "New password", autoComplete: "new-password", value: newPassword, onChange: setNewPassword },
    { id: "confirmPassword", label: "Confirm password", autoComplete: "new-password", value: confirmPassword, onChange: setConfirmPassword },
  ];

  return (
    <Card className="gap-3">
      <CardHeader>
        <h2 className="text-base font-bold tracking-tight">Account security</h2>
      </CardHeader>
      <CardContent>
        {isOAuthUser ? (
          <p className="text-sm text-muted-foreground">
            You sign in with {effectiveAuthProvider === "google" ? "Google" : "Microsoft"}. Manage your password there.
          </p>
        ) : (
          <form id="change-password-form" onSubmit={onChangePassword} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              {fields.map(({ id, label, autoComplete, value, onChange }) => (
                <div key={id} className="grid gap-1.5">
                  <Label htmlFor={id}>{label}</Label>
                  <Input id={id} type="password" autoComplete={autoComplete} value={value}
                    onChange={(e) => onChange(e.target.value)} required />
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button type="submit" id="change-password-btn" disabled={isChangingPassword} variant="outline">
                {isChangingPassword && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                {isChangingPassword ? "Updating…" : "Change password"}
              </Button>
            </div>
          </form>
        )}
        <DeviceSessions />
      </CardContent>
    </Card>
  );
}
