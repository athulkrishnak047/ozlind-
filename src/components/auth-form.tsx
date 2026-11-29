"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { OzlindMark } from "./ozlind-mark";

type Mode = "signin" | "signup" | "reset";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const nextPath = useMemo(() => {
    if (typeof window === "undefined") return "/workspace";
    const candidate = new URLSearchParams(window.location.search).get("next") || "/workspace";
    return candidate.startsWith("/") && !candidate.startsWith("//") && !candidate.includes("\\") ? candidate : "/workspace";
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const supabase = createClient();
      if (mode === "reset") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`
        });
        if (resetError) throw resetError;
        setNotice("If an account exists for that email, a password reset link is on its way.");
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        if (name.trim().length < 2) throw new Error("Enter a name with at least 2 characters.");
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { name: name.trim().slice(0, 48) },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
          }
        });
        if (signUpError) throw signUpError;
        if (data.session) router.replace(nextPath);
        else setNotice("Account created. Check your email for a confirmation link before signing in.");
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (signInError) throw signInError;
        router.replace(nextPath);
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Welcome back";
  const subtitle = mode === "signup"
    ? "One account for your conversations, projects and ideas."
    : mode === "reset" ? "We’ll email you a secure link to choose a new password."
    : "Sign in to continue where your ideas left off.";

  return (
    <main className="oz-auth-page">
      <Link href="/" className="oz-auth-brand" aria-label="Ozlind home"><OzlindMark /><span>ozlind<span>.</span></span></Link>
      <section className="oz-auth-card" aria-labelledby="auth-title">
        <div className="oz-auth-mark"><OzlindMark /></div>
        <p className="oz-auth-eyebrow">YOUR AI WORKSPACE</p>
        <h1 id="auth-title">{title}</h1>
        <p className="oz-auth-subtitle">{subtitle}</p>
        <form className="oz-auth-form" onSubmit={submit}>
          {mode === "signup" && <label className="oz-auth-field"><span>Your name</span><input autoComplete="name" value={name} onChange={e => setName(e.target.value)} maxLength={48} placeholder="How should we call you?" required /></label>}
          <label className="oz-auth-field"><span>Email address</span><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required /></label>
          {mode !== "reset" && <label className="oz-auth-field"><span>Password</span><span className="oz-auth-password"><input type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} minLength={8} placeholder="At least 8 characters" required /><button type="button" onClick={() => setShowPassword(v => !v)}>{showPassword ? "Hide" : "Show"}</button></span></label>}
          {error && <p className="oz-auth-alert error" role="alert">{error}</p>}
          {notice && <p className="oz-auth-alert success" role="status">{notice}</p>}
          <button className="oz-auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}<span aria-hidden="true">→</span></button>
        </form>
        <div className="oz-auth-links">
          {mode === "signin" && <button type="button" onClick={() => { setMode("reset"); setError(""); setNotice(""); }}>Forgot password?</button>}
          {mode === "reset" && <button type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }}>Back to sign in</button>}
          {mode !== "reset" && <p>{mode === "signup" ? "Already have an account?" : "New to Ozlind?"} <button type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(""); setNotice(""); }}>{mode === "signup" ? "Sign in" : "Create an account"}</button></p>}
        </div>
        <p className="oz-auth-legal">By continuing, you agree to use Ozlind responsibly. Your conversations are private to your account.</p>
      </section>
      <footer className="oz-auth-footer"><span>Ozlind · A clearer space to think.</span><Link href="/workspace">Continue without an account</Link></footer>
    </main>
  );
}
