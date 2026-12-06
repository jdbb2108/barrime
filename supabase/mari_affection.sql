alter table public.mari_members add column nickname text;
alter table public.mari_lejos_gestures
  add column opened_at timestamptz,
  drop constraint mari_lejos_gestures_check,
  add constraint mari_lejos_gestures_note_kind_check check (kind in ('afirmacion', 'pensamiento') or note = '');

create or replace function public.mari_lejos_feed() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select case when exists (select 1 from public.mari_members where user_id = (select auth.uid()))
  then jsonb_build_object('nickname', (select nickname from public.mari_members where user_id = (select auth.uid())), 'trips', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'startedOn', t.started_on, 'closedAt', t.closed_at,
      'gestures', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'kind', g.kind, 'note', g.note, 'createdAt', g.created_at,
        'receivedAt', g.received_at, 'openedAt', coalesce(g.opened_at,g.received_at), 'own', g.sender_id = (select auth.uid())
      ) order by g.created_at desc, g.id) from public.mari_lejos_gestures g where g.trip_id = t.id), '[]'::jsonb)
    ) order by t.started_on desc, t.created_at desc)
    from public.mari_lejos_trips t
  ), '[]'::jsonb)) else null end;
$$;

create or replace function mari_private.lejos_write(payload jsonb) returns boolean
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
  elsif command = 'annotate' then
    if coalesce(char_length(btrim(payload->>'note')),0) not between 1 and 280 then return false; end if;
    select t.closed_at is not null into is_closed
    from public.mari_lejos_trips t join public.mari_lejos_gestures g on g.trip_id = t.id
    where g.id = identifier and g.sender_id = actor for update of t;
    if not found or is_closed then return false; end if;
    update public.mari_lejos_gestures set note = btrim(payload->>'note'), opened_at = null
    where id = identifier and sender_id = actor and kind = 'pensamiento' and note = '';
    return found;
  elsif command = 'open' then
    update public.mari_lejos_gestures set opened_at = coalesce(opened_at, now())
    where id = identifier and sender_id <> actor;
    return found;
  elsif command = 'receive' then
    update public.mari_lejos_gestures as g set received_at = coalesce(g.received_at, now())
    from public.mari_lejos_trips as t
    where g.id = identifier and g.sender_id <> actor and t.id = g.trip_id and t.closed_at is not null;
    return found;
  end if;
  return false;
end;
$$;
create or replace function public.mari_bitacora_snapshot()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select case when exists (select 1 from public.mari_members where user_id = (select auth.uid()))
  then jsonb_build_object('nickname', (select nickname from public.mari_members where user_id = (select auth.uid())), 'entries', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'kind', e.kind, 'title', e.title, 'note', e.note, 'url', e.url,
      'photo', e.photo_version, 'date', e.occurred_on, 'created', e.created_at, 'own', e.author_id = (select auth.uid()),
      'seen', exists (select 1 from public.mari_bitacora_seen where entry_id = e.id),
      'replies', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'body', r.body, 'own', r.author_id = (select auth.uid()), 'created', r.created_at
      ) order by r.created_at) from public.mari_bitacora_replies r where r.entry_id = e.id), '[]'::jsonb)
    ) order by coalesce(e.occurred_on, (e.created_at at time zone 'America/Bogota')::date) desc, e.created_at desc)
    from public.mari_bitacora_entries e
  ), '[]'::jsonb)) else null end;
$$;
