create or replace function public.enforce_project_file_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.project_files pf
    where pf.project_id = new.project_id
      and pf.user_id = (select auth.uid())
      and pf.id is distinct from new.id
  ) >= 4 then
    raise exception 'A project can contain at most four knowledge files'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists project_files_enforce_limit on public.project_files;
create trigger project_files_enforce_limit
  before insert or update of project_id on public.project_files
  for each row execute function public.enforce_project_file_limit();

-- Trigger functions are invoked by the trigger; they are not exposed as RPCs.
revoke all on function public.enforce_project_file_limit() from public, anon, authenticated;
