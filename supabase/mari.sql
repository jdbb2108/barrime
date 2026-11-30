begin;

create table if not exists public.mari_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists public.mari_workspace (
  id text primary key check (id = 'mari'),
  revision integer not null default 0 check (revision >= 0),
  document jsonb not null check (
    jsonb_typeof(document) = 'object'
    and document @> '{"version":1}'::jsonb
    and octet_length(document::text) <= 4000000
  ),
  updated_at timestamptz not null default now()
);

alter table public.mari_members enable row level security;
alter table public.mari_workspace enable row level security;
revoke all on public.mari_members, public.mari_workspace from public, anon, authenticated;
grant select on public.mari_members, public.mari_workspace to authenticated;

drop policy if exists "Read own Mari membership" on public.mari_members;
create policy "Read own Mari membership" on public.mari_members
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Mari members read workspace" on public.mari_workspace;
create policy "Mari members read workspace" on public.mari_workspace
  for select to authenticated using (
    exists (select 1 from public.mari_members where user_id = (select auth.uid()))
  );

insert into public.mari_workspace (id, document)
  values ('mari', '{"version":1,"menus":[],"routines":[],"meals":[],"sessions":[]}'::jsonb)
  on conflict (id) do nothing;

create or replace function public.mari_save_workspace(expected_revision integer, new_document jsonb)
returns table(revision integer, document jsonb)
language plpgsql security definer set search_path = ''
as $function$
begin
  if not exists (select 1 from public.mari_members where user_id = (select auth.uid())) then
    raise exception 'Workspace access denied' using errcode = '42501';
  end if;
  return query
    update public.mari_workspace as workspace
      set revision = workspace.revision + 1, document = new_document, updated_at = now()
      where workspace.id = 'mari' and workspace.revision = expected_revision
      returning workspace.revision, workspace.document;
end;
$function$;

revoke all on function public.mari_save_workspace(integer, jsonb) from public, anon, authenticated;
grant execute on function public.mari_save_workspace(integer, jsonb) to authenticated;

commit;

-- Create the two authorized users in Authentication, then register their UUIDs.
-- insert into public.mari_members (user_id) values ('AUTHORIZED_USER_UUID'::uuid);
