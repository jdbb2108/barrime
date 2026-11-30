create table public.mari_bitacora_entries (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.mari_members(user_id) on delete cascade,
  kind text not null check (kind in ('cancion','podcast','libro','carta','recuerdo','otro')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  note text not null default '' check (char_length(note) <= 10000),
  url text not null default '' check (char_length(url) <= 2048 and (url = '' or url ~* '^https?://')),
  occurred_on date,
  created_at timestamptz not null default now()
);

create table public.mari_bitacora_replies (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.mari_bitacora_entries(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.mari_members(user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1400),
  created_at timestamptz not null default now()
);

create table public.mari_bitacora_seen (
  entry_id uuid not null references public.mari_bitacora_entries(id) on delete cascade,
  reader_id uuid not null default auth.uid() references public.mari_members(user_id) on delete cascade,
  primary key (entry_id, reader_id)
);

create index mari_bitacora_replies_entry on public.mari_bitacora_replies(entry_id, created_at);

alter table public.mari_bitacora_entries enable row level security;
alter table public.mari_bitacora_replies enable row level security;
alter table public.mari_bitacora_seen enable row level security;

revoke all on public.mari_bitacora_entries, public.mari_bitacora_replies, public.mari_bitacora_seen from public, anon, authenticated;
grant select, delete on public.mari_bitacora_entries to authenticated;
grant insert (kind, title, note, url, occurred_on), update (kind, title, note, url, occurred_on) on public.mari_bitacora_entries to authenticated;
grant select on public.mari_bitacora_replies to authenticated;
grant insert (entry_id, body) on public.mari_bitacora_replies to authenticated;
grant select, delete on public.mari_bitacora_seen to authenticated;
grant insert (entry_id) on public.mari_bitacora_seen to authenticated;

create policy "Members read entries" on public.mari_bitacora_entries for select to authenticated
using (exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Authors add entries" on public.mari_bitacora_entries for insert to authenticated
with check (author_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Authors edit entries" on public.mari_bitacora_entries for update to authenticated
using (author_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())))
with check (author_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Authors delete entries" on public.mari_bitacora_entries for delete to authenticated
using (author_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())));

create policy "Members read replies" on public.mari_bitacora_replies for select to authenticated
using (exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Authors add replies" on public.mari_bitacora_replies for insert to authenticated
with check (author_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())));

create policy "Readers manage their own marks" on public.mari_bitacora_seen for all to authenticated
using (reader_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())))
with check (reader_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())));

create function public.mari_bitacora_snapshot()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select case when exists (select 1 from public.mari_members where user_id = (select auth.uid()))
  then jsonb_build_object('entries', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'kind', e.kind, 'title', e.title, 'note', e.note, 'url', e.url,
      'date', e.occurred_on, 'created', e.created_at, 'own', e.author_id = (select auth.uid()),
      'seen', exists (select 1 from public.mari_bitacora_seen where entry_id = e.id),
      'replies', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'body', r.body, 'own', r.author_id = (select auth.uid()), 'created', r.created_at
      ) order by r.created_at) from public.mari_bitacora_replies r where r.entry_id = e.id), '[]'::jsonb)
    ) order by coalesce(e.occurred_on, (e.created_at at time zone 'America/Bogota')::date) desc, e.created_at desc)
    from public.mari_bitacora_entries e
  ), '[]'::jsonb)) else null end;
$$;
revoke all on function public.mari_bitacora_snapshot() from public, anon, authenticated;
grant execute on function public.mari_bitacora_snapshot() to authenticated;
