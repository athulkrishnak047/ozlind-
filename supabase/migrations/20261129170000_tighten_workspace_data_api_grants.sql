-- Remove inherited/default privileges before granting only the CRUD operations required by the UI.
revoke all on public.projects, public.project_files, public.user_memories, public.artifacts
  from anon, public, authenticated;

grant select, insert, update, delete
  on public.projects, public.project_files, public.user_memories, public.artifacts
  to authenticated;
