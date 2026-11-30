"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { OzlindMark } from "./ozlind-mark";
import { OzlindIcon } from "./ozlind-icon";
import { createClient } from "@/lib/supabase/client";
const PREFS_KEY = "ozlind:preferences:v1";
const PROFILE_KEY = "ozlind:profile:v1";
const HISTORY_KEY = "ozlind:conversations:v1";
type Preferences = { reducedMotion: boolean; compactMode: boolean; preferredProvider: "auto" | "gemini" | "groq" };
const defaults: Preferences = { reducedMotion: false, compactMode: false, preferredProvider: "auto" };
export function SettingsPanel() {
  const router = useRouter();
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [displayName, setDisplayName] = useState("Ozlind user");
  const [saved, setSaved] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [accountUser, setAccountUser] = useState<{ id: string; email: string } | null>(null);
  const [cloudHistoryCount, setCloudHistoryCount] = useState(0);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountMessage, setAccountMessage] = useState("");
  useEffect(() => {
    let nextPreferences = defaults;
    let nextDisplayName = "Ozlind user";
    let nextHistoryCount = 0;
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const value = parsed as Record<string, unknown>;
          nextPreferences = {
            reducedMotion: typeof value.reducedMotion === "boolean" ? value.reducedMotion : defaults.reducedMotion,
            compactMode: typeof value.compactMode === "boolean" ? value.compactMode : defaults.compactMode,
            preferredProvider: value.preferredProvider === "gemini" || value.preferredProvider === "groq" ? value.preferredProvider : "auto"
          };
        }
      }
      const profile = localStorage.getItem(PROFILE_KEY);
      if (profile) nextDisplayName = profile.slice(0, 48);
      const history: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (Array.isArray(history)) nextHistoryCount = history.length;
    } catch { /* Optional browser persistence. */ }
    const frame = window.requestAnimationFrame(() => {
      setPreferences(nextPreferences);
      setDisplayName(nextDisplayName);
      setHistoryCount(nextHistoryCount);
      setPreferencesLoaded(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const supabase = createClient();
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) return;
        const { data: auth, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!auth.user) return;
        const [{ data: profile }, { count }] = await Promise.all([
          supabase.from("profiles").select("display_name").eq("id", auth.user.id).maybeSingle(),
          supabase.from("conversations").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id)
        ]);
        if (!active) return;
        setAccountUser({ id: auth.user.id, email: auth.user.email || "" });
        setCloudHistoryCount(count || 0);
        if (typeof profile?.display_name === "string" && profile.display_name.trim()) {
          setDisplayName(profile.display_name.trim().slice(0, 48));
        } else if (auth.user.email) {
          setDisplayName(auth.user.email.split("@")[0].slice(0, 48));
        }
      } catch {
        // Local preferences remain available when Auth is temporarily unreachable.
      }
    })();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!preferencesLoaded) return;
    document.documentElement.dataset.motion = preferences.reducedMotion ? "reduced" : "full";
    document.documentElement.dataset.density = preferences.compactMode ? "compact" : "comfortable";
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(preferences)); } catch { /* Optional persistence. */ }
  }, [preferences, preferencesLoaded]);
  async function saveProfile() {
    const name = displayName.trim().slice(0, 48) || "Ozlind user";
    setDisplayName(name);
    setAccountMessage("");
    try {
      localStorage.setItem(PROFILE_KEY, name);
      if (accountUser) {
        setAccountBusy(true);
        const { error } = await createClient().from("profiles").upsert({
          id: accountUser.id,
          display_name: name,
          updated_at: new Date().toISOString()
        }, { onConflict: "id" });
        if (error) throw error;
      }
      window.dispatchEvent(new CustomEvent("ozlind:profile-updated", { detail: name }));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch {
      setAccountMessage("Your profile could not be saved to your account. Please try again.");
    } finally {
      setAccountBusy(false);
    }
  }

  async function signOut() {
    setAccountBusy(true);
    setAccountMessage("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace("/workspace");
    } catch {
      setAccountMessage("You could not be signed out. Please try again.");
      setAccountBusy(false);
    }
  }

  async function clearCloudHistory() {
    if (!accountUser || accountBusy) return;
    if (!window.confirm("Delete every conversation in your Ozlind account? This cannot be undone.")) return;
    setAccountBusy(true);
    setAccountMessage("");
    try {
      const { error } = await createClient().from("conversations").delete().eq("user_id", accountUser.id);
      if (error) throw error;
      try { localStorage.removeItem(`${HISTORY_KEY}:user:${accountUser.id}`); } catch { /* Optional cache. */ }
      setCloudHistoryCount(0);
      setAccountMessage("Your cloud conversation history has been deleted.");
    } catch {
      setAccountMessage("Cloud history could not be deleted. Please try again.");
    } finally {
      setAccountBusy(false);
    }
  }
  function clearLocalHistory() {
    if (!window.confirm("Delete all conversations saved in this browser? This cannot be undone.")) return;
    try { localStorage.removeItem(HISTORY_KEY); setHistoryCount(0); }
    catch { window.alert("Browser storage is unavailable. Your history could not be cleared."); }
  }
  return <main className="settings-shell">
    <aside className="settings-rail">
      <Link href="/workspace" className="settings-brand"><OzlindMark /><span>ozlind<span>.</span></span></Link>
      <p className="settings-rail-label">WORKSPACE</p><Link href="/workspace" className="settings-rail-link"><OzlindIcon name="oz-sparkles" size={17} /> Assistant</Link>
      <p className="settings-rail-label">PREFERENCES</p>
      <a href="#appearance" className="settings-rail-link active"><OzlindIcon name="oz-sun" size={17} /> Appearance</a>
      <a href="#ai-chat" className="settings-rail-link"><OzlindIcon name="oz-sparkles" size={17} /> AI & chat</a>
      <a href="#account" className="settings-rail-link"><OzlindIcon name="oz-user" size={17} /> Account</a>
      <a href="#privacy" className="settings-rail-link"><OzlindIcon name="oz-shield" size={17} /> Privacy & data</a>
      <div className="settings-rail-spacer" /><Link href="/workspace" className="settings-back-link"><OzlindIcon name="oz-chevron-left" size={16} /> Back to workspace</Link>
    </aside>
    <section className="settings-content">
      <header className="settings-header"><div><p className="settings-eyebrow">OZLIND / PREFERENCES</p><h1>Settings</h1><p>Make your workspace feel right for the way you work.</p></div></header>
      <section className="settings-section" id="workspace-tools">
        <div className="settings-section-heading"><div><span>01</span><h2>Workspace tools</h2></div><p>Keep your focused chat area uncluttered. Open these dedicated workspaces when you need them.</p></div>
        <div className="settings-tool-grid">
          <Link href="/projects" className="settings-tool-card"><span className="settings-tool-icon"><OzlindIcon name="oz-projects" size={19} /></span><strong>Projects</strong><small>Organize chats, files and project instructions</small><span className="settings-tool-open">Open workspace <OzlindIcon name="oz-chevron-right" size={14} /></span></Link>
          <Link href="/artifacts" className="settings-tool-card"><span className="settings-tool-icon"><OzlindIcon name="oz-code" size={19} /></span><strong>Artifacts</strong><small>Manage saved documents, code and outputs</small><span className="settings-tool-open">Open workspace <OzlindIcon name="oz-chevron-right" size={14} /></span></Link>
          <Link href="/memory" className="settings-tool-card"><span className="settings-tool-icon"><OzlindIcon name="oz-sparkles" size={19} /></span><strong>Memory</strong><small>Review and control what Ozlind remembers</small><span className="settings-tool-open">Open workspace <OzlindIcon name="oz-chevron-right" size={14} /></span></Link>
        </div>
      </section>
      <section className="settings-section" id="appearance">
        <div className="settings-section-heading"><div><span>02</span><h2>Appearance</h2></div><p>Keep the interface comfortable across every session.</p></div>
        <div className="settings-card settings-theme-card"><div className="settings-card-copy"><strong>Color theme</strong><span>Switch between pure black and pure white canvases.</span></div><div className="settings-theme-control"><ThemeToggle /></div></div>
        <div className="settings-card settings-toggle-card"><div className="settings-card-copy"><strong>Reduced motion</strong><span>Minimize animations and transitions.</span></div><button type="button" role="switch" aria-label="Reduced motion" aria-checked={preferences.reducedMotion} className={`settings-switch ${preferences.reducedMotion ? "on" : ""}`} onClick={() => setPreferences(p => ({ ...p, reducedMotion: !p.reducedMotion }))}><span /></button></div>
        <div className="settings-card settings-toggle-card"><div className="settings-card-copy"><strong>Compact workspace</strong><span>Reduce spacing to fit more content on screen.</span></div><button type="button" role="switch" aria-label="Compact workspace" aria-checked={preferences.compactMode} className={`settings-switch ${preferences.compactMode ? "on" : ""}`} onClick={() => setPreferences(p => ({ ...p, compactMode: !p.compactMode }))}><span /></button></div>
      </section>
      <section className="settings-section" id="ai-chat">
        <div className="settings-section-heading"><div><span>03</span><h2>AI & chat</h2></div><p>Choose the default model provider used for new conversations. Attachments that require Gemini analysis will still use Gemini.</p></div>
        <div className="settings-card settings-provider-card"><div className="settings-card-copy"><strong>Default AI provider</strong><span>Automatic lets Ozlind choose between Gemini and Groq with fallback when available.</span></div><select aria-label="Default AI provider" value={preferences.preferredProvider} onChange={event => { const preferredProvider = event.target.value as Preferences["preferredProvider"]; setPreferences(p => ({ ...p, preferredProvider })); window.dispatchEvent(new Event("ozlind:preferences-updated")); }}><option value="auto">Automatic</option><option value="gemini">Google Gemini</option><option value="groq">Groq</option></select></div>
      </section>
      <section className="settings-section" id="account">
        <div className="settings-section-heading"><div><span>04</span><h2>Account & profile</h2></div><p>Your local workspace identity on this device.</p></div>
        <div className="settings-card profile-settings-card"><div className="settings-profile-avatar">{displayName.trim().charAt(0).toUpperCase() || "O"}</div><div className="settings-profile-fields"><label htmlFor="display-name">Display name</label><input id="display-name" maxLength={48} value={displayName} onChange={e => setDisplayName(e.target.value)} /><small>{accountUser ? `Signed in as ${accountUser.email}. Your profile is synced with your account.` : "This profile is local to this browser. Sign in to enable cloud-synced conversations."}</small></div><button type="button" className="settings-save-button" onClick={() => void saveProfile()} disabled={accountBusy}>{saved ? <>Saved <OzlindIcon name="oz-check" size={14} /></> : accountBusy ? "Saving…" : "Save profile"}</button></div>
        <div className="settings-account-actions">{accountUser ? <><button type="button" className="settings-danger-button" onClick={() => void signOut()} disabled={accountBusy}>Sign out</button><span>Signed-in access is protected by Supabase Auth and row-level security.</span></> : <><Link href="/login" className="settings-save-button">Sign in or create account <OzlindIcon name="oz-chevron-right" size={14} /></Link><span>Sign in to keep your chats available across devices.</span></>}</div>
        {accountMessage && <p className="settings-account-message" role="status">{accountMessage}</p>}
      </section>
      <section className="settings-section" id="privacy">
        <div className="settings-section-heading"><div><span>05</span><h2>Privacy & data</h2></div><p>Understand what stays on this browser.</p></div>
        <div className="settings-card data-card"><div className="settings-card-copy"><strong>Conversation history</strong><span>{accountUser ? `${cloudHistoryCount} conversation${cloudHistoryCount === 1 ? "" : "s"} synced to your account across devices.` : `${historyCount} conversation${historyCount === 1 ? "" : "s"} stored locally in this browser. Sign in to enable cloud sync.`}</span></div><button type="button" className="settings-danger-button" onClick={accountUser ? () => void clearCloudHistory() : clearLocalHistory} disabled={accountBusy}>{accountUser ? "Clear cloud history" : "Clear local history"}</button></div>
        <div className="settings-note"><OzlindIcon name="oz-help" size={16} /><p>AI requests are sent to the selected model provider to generate responses. Avoid entering passwords, payment details, or other sensitive information.</p></div>
      </section>
      <footer className="settings-footer"><OzlindMark /><span>Ozlind · A clearer space to think.</span><Link href="/workspace">Return to chat <OzlindIcon name="oz-chevron-right" size={15} /></Link></footer>
    </section>
  </main>;
}
