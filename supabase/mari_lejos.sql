create table public.mari_lejos_trips (
  id uuid primary key,
  title text not null check (char_length(btrim(title)) between 1 and 96),
  started_on date not null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table public.mari_lejos_gestures (
  id uuid primary key,
  trip_id uuid not null references public.mari_lejos_trips(id) on delete cascade,
  sender_id uuid not null references public.mari_members(user_id) on delete cascade,
  kind text not null check (kind in ('pensamiento','beso','abrazo','carino','afirmacion')),
  note text not null default '' check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  received_at timestamptz,
  check (kind = 'afirmacion' or note = '')
);
create index mari_lejos_gestures_trip on public.mari_lejos_gestures(trip_id, created_at desc);
alter table public.mari_lejos_trips enable row level security;
alter table public.mari_lejos_gestures enable row level security;
revoke all on public.mari_lejos_trips, public.mari_lejos_gestures from public, anon, authenticated;
grant select on public.mari_lejos_trips, public.mari_lejos_gestures to authenticated;
create policy "Mari members read trips" on public.mari_lejos_trips for select to authenticated
using (exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Mari members read gestures" on public.mari_lejos_gestures for select to authenticated
using (exists (select 1 from public.mari_members where user_id = (select auth.uid())));

create function public.mari_lejos_feed() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select case when exists (select 1 from public.mari_members where user_id = (select auth.uid()))
  then jsonb_build_object('trips', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'startedOn', t.started_on, 'closedAt', t.closed_at,
      'gestures', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'kind', g.kind, 'note', g.note, 'createdAt', g.created_at,
        'receivedAt', g.received_at, 'own', g.sender_id = (select auth.uid())
      ) order by g.created_at desc, g.id) from public.mari_lejos_gestures g where g.trip_id = t.id), '[]'::jsonb)
    ) order by t.started_on desc, t.created_at desc)
    from public.mari_lejos_trips t
  ), '[]'::jsonb)) else null end;
$$;

create function mari_private.lejos_write(payload jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  command text := payload->>'action';
  identifier uuid := (payload->>'id')::uuid;
  trip uuid := (payload->>'trip')::uuid;
  is_closed boolean;
begin
  if not exists (select 1 from public.mari_members where user_id = actor) then
    raise exception 'Mari membership required' using errcode = '42501';
  end if;

  if command = 'create' then
    insert into public.mari_lejos_trips(id,title,started_on)
    values(identifier,btrim(payload->>'title'),(payload->>'date')::date)
    on conflict (id) do nothing;
    return true;
  elsif command = 'close' then
    update public.mari_lejos_trips set closed_at = coalesce(closed_at, now()) where id = identifier;
    return found;
  elsif command = 'send' then
    select closed_at is not null into is_closed from public.mari_lejos_trips where id = trip for update;
    if not found or is_closed then return false; end if;
    insert into public.mari_lejos_gestures(id,trip_id,sender_id,kind,note)
    values(identifier,trip,actor,payload->>'kind',coalesce(btrim(payload->>'note'),''))
    on conflict (id) do nothing;
    return true;
  elsif command = 'receive' then
    update public.mari_lejos_gestures as g set received_at = coalesce(g.received_at, now())
    from public.mari_lejos_trips as t
    where g.id = identifier and g.sender_id <> actor and t.id = g.trip_id and t.closed_at is not null;
    return found;
  end if;
  return false;
end;
$$;
create function public.mari_lejos_write(payload jsonb) returns boolean
language sql security invoker set search_path = ''
as $$ select mari_private.lejos_write(payload); $$;

revoke all on function public.mari_lejos_feed(), public.mari_lejos_write(jsonb), mari_private.lejos_write(jsonb)
from public, anon, authenticated;
grant usage on schema mari_private to authenticated;
grant execute on function public.mari_lejos_feed(), public.mari_lejos_write(jsonb), mari_private.lejos_write(jsonb)
to authenticated;
