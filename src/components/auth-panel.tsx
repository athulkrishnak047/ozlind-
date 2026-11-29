"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { OzlindMark } from "@/components/ozlind-mark";
import { safeInternalRedirect } from "@/lib/security/safe-redirect";

type AuthMode = "signin" | "signup" | "recovery";

function safeNextPath(): string {
  const requested = new URLSearchParams(window.location.search).get("next");
  return safeInternalRedirect(requested, window.location.origin);
}

function callbackUrl(next: string): string {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin;
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export function AuthPanel({ resetPassword = false }: { resetPassword?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (busy) return;
    if (!resetPassword && mode !== "recovery" && password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    if (resetPassword && password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      if (resetPassword) {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setNotice("Your password has been updated. You can now continue to Ozlind.");
        setPassword("");
        setConfirmPassword("");
        window.setTimeout(() => router.replace("/workspace"), 900);
        return;
      }

      if (mode === "recovery") {
        const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: callbackUrl("/reset-password")
        });
        if (recoveryError) throw recoveryError;
        setNotice("If an account exists for this email, a password-reset link will arrive shortly.");
        return;
      }

      if (mode === "signup") {
        const { data, error: signupError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: callbackUrl("/workspace"),
            data: { name: email.trim().split("@")[0].slice(0, 48) }
          }
        });
        if (signupError) throw signupError;
        if (data.session) {
          window.location.assign("/workspace");
          return;
        }
        setNotice("Check your email to confirm your Ozlind account. After confirmation, you can sign in.");
        setMode("signin");
        return;
      }

      const { error: signinError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (signinError) throw signinError;
      window.location.assign(safeNextPath());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const heading = resetPassword
    ? "Create a new password"
    : mode === "signup" ? "Create your account"
      : mode === "recovery" ? "Reset your password" : "Welcome back";
  const description = resetPassword
    ? "Choose a new password for your Ozlind account."
    : mode === "signup" ? "Your conversations can follow you across devices."
      : mode === "recovery" ? "We will send a secure password-reset link if the account exists."
        : "Sign in to continue your conversations.";

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link href="/" className="auth-brand" aria-label="Ozlind home">
          <OzlindMark />
          <span>ozlind<span className="auth-brand-period">.</span></span>
        </Link>
        <div className="auth-heading">
          <h1 id="auth-title">{heading}</h1>
          <p>{description}</p>
        </div>

        {!resetPassword && mode !== "recovery" && (
          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setError(""); setNotice(""); }}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); setNotice(""); }}>Create account</button>
          </div>
        )}

        <form className="auth-form" onSubmit={submit}>
          {!resetPassword && (
            <label className="auth-field">
              <span>Email</span>
              <input type="email" name="email" autoComplete="email" inputMode="email" placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} />
            </label>
          )}
          {mode !== "recovery" && (
            <label className="auth-field">
              <span>{resetPassword ? "New password" : "Password"}</span>
              <div className="auth-password-wrap">
                <input type={showPassword ? "text" : "password"} name="password" autoComplete={resetPassword ? "new-password" : mode === "signup" ? "new-password" : "current-password"} placeholder="At least 8 characters" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
                <button type="button" className="auth-show-password" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
              </div>
            </label>
          )}
          {resetPassword && (
            <label className="auth-field">
              <span>Confirm new password</span>
              <input type={showPassword ? "text" : "password"} name="confirm-password" autoComplete="new-password" placeholder="Enter the password again" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={busy} />
            </label>
          )}
          {!resetPassword && mode === "signin" && (
            <button className="auth-text-link auth-forgot" type="button" onClick={() => { setMode("recovery"); setError(""); setNotice(""); }}>Forgot password?</button>
          )}
          {error && <p className="auth-message auth-error" role="alert">{error}</p>}
          {notice && <p className="auth-message auth-success" role="status">{notice}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? "Please wait…" : resetPassword ? "Update password" : mode === "signup" ? "Create account" : mode === "recovery" ? "Send reset link" : "Continue"}
          </button>
        </form>

        {!resetPassword && mode === "recovery" && (
          <button className="auth-text-link auth-back-link" type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }}>Back to sign in</button>
        )}
        <p className="auth-legal">By continuing, you agree to use Ozlind responsibly. Your account data is protected by per-user database access policies.</p>
        <Link href="/workspace" className="auth-guest-link">Continue without an account</Link>
      </section>
    </main>
  );
}
