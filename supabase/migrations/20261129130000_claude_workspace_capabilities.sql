alter table public.profiles
  add column if not exists memory_enabled boolean not null default false;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  instructions text not null default '' check (char_length(instructions) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 180),
  mime_type text not null default 'text/plain',
  content text not null check (char_length(content) <= 200000),
  created_at timestamptz not null default now()
);
create table if not exists public.user_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'context' check (category in ('preference','context','goal')),
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.artifacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  kind text not null default 'document' check (kind in ('document','code','table','diagram')),
  content text not null check (char_length(content) <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_user_updated_idx on public.projects (user_id, updated_at desc);
create index if not exists project_files_project_created_idx on public.project_files (project_id, created_at asc);
create index if not exists project_files_user_project_idx on public.project_files (user_id, project_id);
create index if not exists user_memories_user_updated_idx on public.user_memories (user_id, updated_at desc);
create index if not exists artifacts_user_updated_idx on public.artifacts (user_id, updated_at desc);
drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects for each row execute function public.set_updated_at();
drop trigger if exists user_memories_set_updated_at on public.user_memories;
create trigger user_memories_set_updated_at before update on public.user_memories for each row execute function public.set_updated_at();
drop trigger if exists artifacts_set_updated_at on public.artifacts;
create trigger artifacts_set_updated_at before update on public.artifacts for each row execute function public.set_updated_at();
alter table public.projects enable row level security;
alter table public.project_files enable row level security;
alter table public.user_memories enable row level security;
alter table public.artifacts enable row level security;
drop policy if exists "Users manage their own projects" on public.projects;
create policy "Users manage their own projects" on public.projects for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage files in their own projects" on public.project_files;
create policy "Users manage files in their own projects" on public.project_files for all to authenticated
using ((select auth.uid()) = user_id and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
with check ((select auth.uid()) = user_id and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));
drop policy if exists "Users manage their own memories" on public.user_memories;
create policy "Users manage their own memories" on public.user_memories for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage their own artifacts" on public.artifacts;
create policy "Users manage their own artifacts" on public.artifacts for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.projects, public.project_files, public.user_memories, public.artifacts from anon, public, authenticated;
grant select, insert, update, delete on public.projects, public.project_files, public.user_memories, public.artifacts to authenticated;
