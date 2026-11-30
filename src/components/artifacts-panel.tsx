"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { RichText } from "./rich-text";
import { OzlindMark } from "./ozlind-mark";
import { FeatureSignIn } from "./projects-panel";

type Artifact = { id: string; title: string; kind: "document" | "code" | "table" | "diagram"; content: string; updated_at: string };

export function ArtifactsPanel() {
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<Artifact[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Artifact["kind"]>("document");
  const [content, setContent] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load(id: string, preferredId = selectedId) {
    const { data, error: loadError } = await createClient().from("artifacts")
      .select("id,title,kind,content,updated_at")
      .eq("user_id", id).order("updated_at", { ascending: false });
    if (loadError) throw loadError;
    const rows = (data || []) as Artifact[];
    const nextId = rows.some((row) => row.id === preferredId) ? preferredId : rows[0]?.id || "";
    const selected = rows.find((row) => row.id === nextId);
    setItems(rows);
    setSelectedId(nextId);
    setTitle(selected?.title || "");
    setKind(selected?.kind || "document");
    setContent(selected?.content || "");
    setPreview(false);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error: authError } = await createClient().auth.getUser();
        if (authError) throw authError;
        if (!data.user || !active) return;
        setUserId(data.user.id);
        await load(data.user.id, "");
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Artifacts could not be loaded.");
      }
    })();
    return () => { active = false; };
  }, []);

  function selectArtifact(item: Artifact) {
    setSelectedId(item.id);
    setTitle(item.title);
    setKind(item.kind);
    setContent(item.content);
    setPreview(false);
    setError("");
    setNotice("");
  }

  async function createArtifact() {
    if (!userId || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: createError } = await createClient().from("artifacts")
        .insert({ user_id: userId, title: "Untitled artifact", kind: "document", content: "" })
        .select("id").single();
      if (createError) throw createError;
      await load(userId, data.id);
      setNotice("New artifact created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Artifact could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function saveArtifact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !selectedId || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: saveError } = await createClient().from("artifacts")
        .update({
          title: title.trim().slice(0, 180) || "Untitled artifact",
          kind,
          content: content.slice(0, 100_000)
        }).eq("id", selectedId).eq("user_id", userId);
      if (saveError) throw saveError;
      await load(userId, selectedId);
      setNotice("Artifact saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Artifact could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteArtifact() {
    if (!selectedId || !userId || busy || !window.confirm("Delete this artifact? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      const { error: deleteError } = await createClient().from("artifacts")
        .delete().eq("id", selectedId).eq("user_id", userId);
      if (deleteError) throw deleteError;
      await load(userId, "");
      setNotice("Artifact deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Artifact could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

  function exportArtifact() {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = (title.trim().replace(/[^a-z0-9-_]+/gi, "-").slice(0, 60) || "ozlind-artifact") + ".md";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!userId && !error) return <main className="feature-page"><div className="feature-card feature-loading">Loading your artifacts…</div></main>;
  if (!userId) return <FeatureSignIn title="Artifacts" description="Sign in to create, edit, preview, and keep your work across devices." error={error} next="/artifacts" />;

  return <main className="feature-page">
    <header className="feature-header">
      <Link href="/workspace" className="feature-brand"><OzlindMark /><span>ozlind.</span></Link>
      <nav aria-label="Workspace navigation"><Link href="/workspace">Assistant</Link><Link href="/projects">Projects</Link><span className="feature-nav-current" aria-current="page">Artifacts</span><Link href="/settings">Settings</Link></nav>
    </header>
    <section className="feature-intro"><p className="feature-eyebrow">CREATE & REFINE</p><h1>Artifacts</h1><p>Save a response from chat, then edit, preview, and export documents, code, tables, and diagrams in a focused workspace.</p></section>
    {error && <p className="feature-alert" role="alert">{error}</p>}
    {notice && <p className="feature-notice" role="status">{notice}</p>}
    <div className="artifacts-layout">
      <aside className="feature-card artifact-list">
        <div className="feature-card-heading"><div><h2>Your artifacts</h2><p>{items.length} saved</p></div><button className="feature-button" type="button" onClick={() => void createArtifact()} disabled={busy}>New</button></div>
        {items.length === 0 ? <div className="feature-empty"><strong>No artifacts yet</strong><span>Save an assistant response or create one here.</span></div> : items.map((item) =>
          <button type="button" key={item.id} className={`artifact-list-item ${item.id === selectedId ? "selected" : ""}`} onClick={() => selectArtifact(item)}>
            <strong>{item.title}</strong><small>{item.kind} · {new Date(item.updated_at).toLocaleDateString()}</small>
          </button>
        )}
      </aside>
      <section className="feature-card artifact-editor">
        {selectedId ? <form onSubmit={saveArtifact}>
          <div className="artifact-toolbar">
            <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} /></label>
            <label>Type<select value={kind} onChange={(event) => setKind(event.target.value as Artifact["kind"])}>
              <option value="document">Document</option><option value="code">Code</option><option value="table">Table / data</option><option value="diagram">Diagram</option>
            </select></label>
          </div>
          <div className="artifact-editor-actions">
            <button className={preview ? "feature-button" : "feature-button active"} type="button" onClick={() => setPreview(false)}>Edit</button>
            <button className={preview ? "feature-button active" : "feature-button"} type="button" onClick={() => setPreview(true)}>Preview</button>
            <span>{content.length.toLocaleString()} / 100,000</span>
            <button className="feature-button" type="button" onClick={exportArtifact}>Export .md</button>
          </div>
          {preview ? <div className="artifact-preview"><RichText content={content} /></div> : <textarea className="artifact-content-editor" value={content} onChange={(event) => setContent(event.target.value)} maxLength={100000} spellCheck={kind !== "code"} aria-label="Artifact content" />}
          <div className="feature-form-actions">
            <button className="feature-button primary" disabled={busy} type="submit">{busy ? "Saving…" : "Save changes"}</button>
            <button className="feature-button danger" type="button" onClick={() => void deleteArtifact()} disabled={busy}>Delete</button>
          </div>
        </form> : <div className="feature-empty"><strong>Select or create an artifact</strong><span>Saved outputs appear here for further editing.</span></div>}
      </section>
    </div>
  </main>;
}
