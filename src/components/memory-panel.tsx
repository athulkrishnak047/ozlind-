"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { OzlindMark } from "./ozlind-mark";
import { FeatureSignIn } from "./projects-panel";

type Memory = { id: string; category: "preference"|"context"|"goal"; content: string; updated_at: string };
export function MemoryPanel() {
  const [userId,setUserId]=useState("");
  const [enabled,setEnabled]=useState(false);
  const [items,setItems]=useState<Memory[]>([]);
  const [content,setContent]=useState("");
  const [category,setCategory]=useState<Memory["category"]>("preference");
  const [editingId,setEditingId]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function load(id:string) {
    const client=createClient();
    const [{data:profile,error:profileError},{data:rows,error:rowsError}]=await Promise.all([
      client.from("profiles").select("memory_enabled").eq("id",id).maybeSingle(),
      client.from("user_memories").select("id,category,content,updated_at").eq("user_id",id).order("updated_at",{ascending:false})
    ]);
    if(profileError) throw profileError;
    if(rowsError) throw rowsError;
    setEnabled(profile?.memory_enabled===true);
    setItems((rows||[]) as Memory[]);
  }
  useEffect(()=>{
    let active=true;
    void (async()=>{
      try {
        const {data,error:authError}=await createClient().auth.getUser();
        if(authError) throw authError;
        if(!data.user) return;
        if(!active) return;
        setUserId(data.user.id);
        await load(data.user.id);
      } catch(cause) { if(active) setError(cause instanceof Error?cause.message:"Memory could not be loaded."); }
    })();
    return ()=>{active=false;};
  },[]);

  async function toggleEnabled() {
    if(!userId||busy) return;
    const next=!enabled;
    setBusy(true);setError("");setNotice("");
    try {
      const {error:saveError}=await createClient().from("profiles").update({memory_enabled:next}).eq("id",userId);
      if(saveError) throw saveError;
      setEnabled(next);
      setNotice(next?"Memory is on. Only the notes you save here can be used in future chats.":"Memory is off. Saved notes remain stored but are not added to chat context.");
    } catch(cause) {setError(cause instanceof Error?cause.message:"Memory setting could not be saved.");}
    finally {setBusy(false);}
  }
  async function saveMemory(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!userId||busy||!content.trim()) return;
    setBusy(true);setError("");setNotice("");
    try {
      const row={...(editingId?{id:editingId}:{}),user_id:userId,category,content:content.trim().slice(0,2000)};
      const {error:saveError}=await createClient().from("user_memories").upsert(row);
      if(saveError) throw saveError;
      await load(userId);setContent("");setEditingId("");setNotice("Memory note saved.");
    } catch(cause) {setError(cause instanceof Error?cause.message:"Memory note could not be saved.");}
    finally {setBusy(false);}
  }
  async function remove(item:Memory) {
    if(!window.confirm("Delete this saved memory?")) return;
    setBusy(true);setError("");
    try {
      const {error:removeError}=await createClient().from("user_memories").delete().eq("id",item.id).eq("user_id",userId);
      if(removeError) throw removeError;
      setItems(current=>current.filter(entry=>entry.id!==item.id));
      if(editingId===item.id){setEditingId("");setContent("");}
      setNotice("Memory deleted.");
    } catch(cause) {setError(cause instanceof Error?cause.message:"Memory could not be deleted.");}
    finally {setBusy(false);}
  }
  function edit(item:Memory){setEditingId(item.id);setCategory(item.category);setContent(item.content);setNotice("");setError("");}

  if(!userId&&!error) return <main className="feature-page"><div className="feature-card feature-loading">Loading your memory settings…</div></main>;
  if(!userId) return <FeatureSignIn title="Personal memory" description="Sign in to keep a private set of notes that can personalize future Ozlind chats." error={error} next="/memory"/>;

  return <main className="feature-page">
    <header className="feature-header"><Link href="/workspace" className="feature-brand"><OzlindMark/><span>ozlind.</span></Link><nav aria-label="Workspace navigation"><Link href="/workspace">Assistant</Link><Link href="/projects">Projects</Link><span className="feature-nav-current" aria-current="page">Memory</span><Link href="/settings">Settings</Link></nav></header>
    <section className="feature-intro"><p className="feature-eyebrow">PERSONALIZATION</p><h1>Memory</h1><p>Choose exactly what Ozlind can remember. Nothing is automatically saved from your conversations.</p></section>
    {error&&<p className="feature-alert" role="alert">{error}</p>}{notice&&<p className="feature-notice" role="status">{notice}</p>}
    <section className="feature-card memory-control-card">
      <div><h2>Use saved memory in chats</h2><p>When enabled, your saved notes can be included as supporting context. You can turn this off at any time.</p></div>
      <button type="button" className={`feature-switch ${enabled?"on":""}`} role="switch" aria-checked={enabled} onClick={()=>void toggleEnabled()} disabled={busy}><span/>{enabled?"On":"Off"}</button>
    </section>
    <section className="feature-card memory-editor">
      <div className="feature-card-heading"><div><h2>{editingId?"Edit a memory":"Add a memory"}</h2><p>Keep notes short, specific, and useful. Maximum 2,000 characters each.</p></div></div>
      <form className="feature-form" onSubmit={saveMemory}>
        <label>Category<select value={category} onChange={e=>setCategory(e.target.value as Memory["category"])}><option value="preference">Preference</option><option value="context">Context</option><option value="goal">Goal</option></select></label>
        <label>Memory note<textarea required rows={3} maxLength={2000} value={content} onChange={e=>setContent(e.target.value)} placeholder="For example: I prefer concise explanations with practical examples." /></label>
        <div className="feature-form-actions"><button className="feature-button primary" type="submit" disabled={busy||!content.trim()}>{busy?"Saving…":editingId?"Update note":"Save note"}</button>{editingId&&<button className="feature-button" type="button" onClick={()=>{setEditingId("");setContent("");}}>Cancel</button>}</div>
      </form>
    </section>
    <section className="feature-card memory-list-card">
      <div className="feature-card-heading"><div><h2>Saved notes</h2><p>{items.length} private note{items.length===1?"":"s"}</p></div></div>
      {items.length===0?<div className="feature-empty"><strong>No saved memories</strong><span>Add a note when you want Ozlind to remember something between chats.</span></div>:items.map(item=><article className="memory-row" key={item.id}><div><span className="memory-category">{item.category}</span><p>{item.content}</p></div><div className="memory-row-actions"><button type="button" onClick={()=>edit(item)}>Edit</button><button type="button" className="danger-text" onClick={()=>void remove(item)} disabled={busy}>Delete</button></div></article>)}
    </section>
    <p className="feature-privacy-note">Privacy: notes are stored in your account, protected by row-level security, and only added to chat context when this switch is on. Delete individual notes or turn memory off whenever you choose.</p>
  </main>;
}
