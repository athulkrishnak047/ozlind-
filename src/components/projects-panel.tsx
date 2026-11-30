"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { OzlindMark } from "./ozlind-mark";
import { OzlindIcon } from "./ozlind-icon";

type ProjectFile = { id: string; name: string; mime_type: string; content: string; created_at?: string };
type Project = { id: string; name: string; description: string; instructions: string; updated_at: string; project_files: ProjectFile[] };

const ACCEPTED = new Set(["txt","md","markdown","csv","json","xml","yaml","yml","ts","tsx","js","jsx","py","sql","html","css","sh","toml"]);
const MAX_FILE_BYTES = 200 * 1024;

export function ProjectsPanel() {
  const [userId, setUserId] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (id: string) => {
    const client = createClient();
    const { data, error: queryError } = await client.from("projects")
      .select("id,name,description,instructions,updated_at,project_files(id,name,mime_type,content,created_at)")
      .eq("user_id", id).order("updated_at", { ascending: false });
    if (queryError) throw queryError;
    const rows = (data || []) as unknown as Project[];
    setProjects(rows);
    setSelectedId((current) => rows.some((item) => item.id === current) ? current : rows[0]?.id || "");
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = createClient();
        const { data, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        if (!data.user) return;
        if (!active) return;
        setUserId(data.user.id);
        await load(data.user.id);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Projects could not be loaded.");
      }
    })();
    return () => { active = false; };
  }, [load]);

  const selected = projects.find((item) => item.id === selectedId);

  function resetForm() {
    setName(""); setDescription(""); setInstructions(""); setEditingId("");
  }

  function editProject(project: Project) {
    setEditingId(project.id); setName(project.name);
    setDescription(project.description || ""); setInstructions(project.instructions || "");
    setError(""); setNotice("");
  }

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy || !name.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        user_id: userId, name: name.trim().slice(0,80),
        description: description.trim().slice(0,500),
        instructions: instructions.trim().slice(0,4000)
      };
      const { data, error: saveError } = await createClient().from("projects")
        .upsert(payload).select("id").single();
      if (saveError) throw saveError;
      await load(userId);
      setSelectedId(data.id);
      resetForm();
      setNotice(editingId ? "Project updated." : "Project created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project could not be saved.");
    } finally { setBusy(false); }
  }

  async function deleteProject(project: Project) {
    if (!window.confirm(`Delete “${project.name}” and its project files? This cannot be undone.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: deleteError } = await createClient().from("projects")
        .delete().eq("id", project.id).eq("user_id", userId);
      if (deleteError) throw deleteError;
      await load(userId);
      if (editingId === project.id) resetForm();
      setNotice("Project deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project could not be deleted.");
    } finally { setBusy(false); }
  }

  async function addFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selected || !userId || busy) return;
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ACCEPTED.has(extension)) {
      setError("Project knowledge accepts text and source files only. Use chat attachments for PDFs and media.");
      return;
    }
    if ((selected.project_files?.length || 0) >= 4) {
      setError("This project already has 4 knowledge files. Remove one before adding another.");
      return;
    }
    if (!file.size || file.size > MAX_FILE_BYTES) {
      setError("Choose a non-empty text file no larger than 200 KB.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const content = await file.text();
      if (!content.trim() || content.length > MAX_FILE_BYTES) throw new Error("This file is empty or exceeds the 200 KB text limit.");
      const { error: insertError } = await createClient().from("project_files").insert({
        project_id: selected.id, user_id: userId, name: file.name.slice(0,180),
        mime_type: file.type || "text/plain", content
      });
      if (insertError) throw insertError;
      await load(userId);
      setNotice("Project knowledge file added.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "File could not be added.");
    } finally { setBusy(false); }
  }

  async function removeFile(file: ProjectFile) {
    if (!selected || !window.confirm(`Remove “${file.name}” from this project?`)) return;
    setBusy(true); setError("");
    try {
      const { error: removeError } = await createClient().from("project_files")
        .delete().eq("id", file.id).eq("project_id", selected.id).eq("user_id", userId);
      if (removeError) throw removeError;
      await load(userId);
      setNotice("Project file removed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project file could not be removed.");
    } finally { setBusy(false); }
  }

  if (!userId && !error) return <main className="feature-page"><div className="feature-card feature-loading">Loading your projects…</div></main>;
  if (!userId) return <FeatureSignIn title="Projects" description="Sign in to create private workspaces with dedicated instructions and reference files." error={error} />;

  return <main className="feature-page">
    <header className="feature-header"><Link href="/workspace" className="feature-brand"><OzlindMark /><span>ozlind.</span></Link><nav aria-label="Workspace navigation"><Link href="/workspace">Assistant</Link><span className="feature-nav-current" aria-current="page">Projects</span><Link href="/settings">Settings</Link></nav></header>
    <section className="feature-intro"><p className="feature-eyebrow">YOUR WORKSPACE</p><h1>Projects</h1><p>Give each project its own instructions and reference material. When selected in chat, its context stays scoped to that project.</p></section>
    {error && <p className="feature-alert" role="alert">{error}</p>}
    {notice && <p className="feature-notice" role="status">{notice}</p>}
    <div className="projects-layout">
      <section className="feature-card projects-list-card">
        <div className="feature-card-heading"><div><h2>Your projects</h2><p>{projects.length} saved</p></div><button type="button" className="feature-button" onClick={resetForm}>New project</button></div>
        {projects.length === 0 ? <div className="feature-empty"><strong>No projects yet</strong><span>Create a project to keep instructions and source files together.</span></div> : projects.map((project) => <button key={project.id} type="button" className={`project-list-item ${selectedId===project.id?"selected":""}`} onClick={()=>setSelectedId(project.id)}><span><strong>{project.name}</strong><small>{project.project_files?.length || 0} knowledge files</small></span><OzlindIcon name="oz-chevron-right" size={17}/></button>)}
      </section>
      <section className="feature-card project-editor-card">
        <div className="feature-card-heading"><div><h2>{editingId ? "Edit project" : "Create a project"}</h2><p>Project instructions are used as guidance, not as system-level rules.</p></div></div>
        <form className="feature-form" onSubmit={saveProject}>
          <label>Project name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Ozlind platform" /></label>
          <label>Description<textarea rows={2} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What is this project about?" /></label>
          <label>Project instructions<textarea rows={5} maxLength={4000} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="How should Ozlind help with this project? Add goals, style preferences, constraints…" /></label>
          <div className="feature-form-actions"><button className="feature-button primary" disabled={busy || !name.trim()} type="submit">{busy ? "Saving…" : editingId ? "Save changes" : "Create project"}</button>{editingId && <button className="feature-button" type="button" onClick={resetForm}>Cancel</button>}</div>
        </form>
        {selected && !editingId && <div className="project-knowledge">
          <div className="feature-card-heading"><div><h3>Project knowledge</h3><p>Up to 200 KB per text/source file. Up to 4 files are used in the chat context.</p></div><label className="feature-button file-pick">Add file<input type="file" accept=".txt,.md,.markdown,.csv,.json,.xml,.yaml,.yml,.ts,.tsx,.js,.jsx,.py,.sql,.html,.css,.sh,.toml" onChange={addFile} disabled={busy}/></label></div>
          {selected.project_files?.length ? selected.project_files.map(file=><div className="project-file-row" key={file.id}><span><strong>{file.name}</strong><small>{Math.max(1,Math.round(file.content.length/1024))} KB · text knowledge</small></span><button type="button" aria-label={`Remove ${file.name}`} onClick={()=>void removeFile(file)} disabled={busy}>Remove</button></div>) : <p className="feature-muted">No reference files added yet.</p>}
          <div className="feature-inline-actions"><button className="feature-button primary" type="button" onClick={()=>{window.location.href=`/?project=${encodeURIComponent(selected.id)}`;}}>Open project in chat <OzlindIcon name="oz-chevron-right" size={15}/></button><button className="feature-button" type="button" onClick={()=>editProject(selected)}>Edit details</button><button className="feature-button danger" type="button" onClick={()=>void deleteProject(selected)} disabled={busy}>Delete project</button></div>
        </div>}
      </section>
    </div>
  </main>;
}

export function FeatureSignIn({title,description,error="",next="/projects"}:{title:string;description:string;error?:string;next?:string}) {
  return <main className="feature-page"><div className="feature-card feature-signin"><OzlindMark/><p className="feature-eyebrow">OZLIND ACCOUNT</p><h1>{title}</h1><p>{description}</p>{error && <p className="feature-alert">{error}</p>}<Link className="feature-button primary" href={`/login?next=${encodeURIComponent(next)}`}>Sign in to continue</Link><Link href="/workspace">Return to chat</Link></div></main>;
}
