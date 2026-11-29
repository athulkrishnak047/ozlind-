"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { OzlindMark } from "./ozlind-mark";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password.length < 8) { setError("Use a password with at least 8 characters."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    setError("");
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      setDone(true);
      window.setTimeout(() => { router.replace("/workspace"); router.refresh(); }, 900);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your password could not be updated. Request a new reset link.");
    } finally { setBusy(false); }
  }

  return <main className="oz-auth-page">
    <Link href="/" className="oz-auth-brand" aria-label="Ozlind home"><OzlindMark /><span>ozlind<span>.</span></span></Link>
    <section className="oz-auth-card" aria-labelledby="reset-title">
      <div className="oz-auth-mark"><OzlindMark /></div>
      <p className="oz-auth-eyebrow">ACCOUNT SECURITY</p>
      <h1 id="reset-title">Choose a new password</h1>
      <p className="oz-auth-subtitle">Use at least 8 characters. You’ll be signed in after the update.</p>
      <form className="oz-auth-form" onSubmit={submit}>
        <label className="oz-auth-field"><span>New password</span><input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} required /></label>
        <label className="oz-auth-field"><span>Confirm password</span><input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} minLength={8} required /></label>
        {error && <p className="oz-auth-alert error" role="alert">{error}</p>}
        {done && <p className="oz-auth-alert success" role="status">Password updated. Redirecting to your workspace…</p>}
        <button className="oz-auth-submit" type="submit" disabled={busy || done}>{busy ? "Updating…" : "Update password"}<span aria-hidden="true">→</span></button>
      </form>
    </section>
    <footer className="oz-auth-footer"><span>Ozlind · A clearer space to think.</span><Link href="/login">Back to sign in</Link></footer>
  </main>;
}
