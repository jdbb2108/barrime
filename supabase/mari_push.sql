create table mari_private.push_keys (
  singleton boolean primary key default true check (singleton),
  public_key text not null,
  private_key text not null
);
create table mari_private.push_devices (
  endpoint text primary key,
  user_id uuid not null references public.mari_members(user_id) on delete cascade,
  p256dh text not null,
  auth_secret text not null
);
create index push_devices_user on mari_private.push_devices(user_id);
create table mari_private.push_pending (
  id bigint generated always as identity primary key,
  sender uuid not null references public.mari_members(user_id) on delete cascade,
  topic text not null check (topic in ('lejos', 'bitacora', 'reply')),
  created_at timestamptz not null default now()
);
create index push_pending_sender on mari_private.push_pending(sender, created_at desc);
alter table mari_private.push_keys enable row level security;
alter table mari_private.push_devices enable row level security;
alter table mari_private.push_pending enable row level security;
revoke all on mari_private.push_keys, mari_private.push_devices, mari_private.push_pending
from public, anon, authenticated;

create function mari_private.queue_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_argv[0] = 'lejos' then
    insert into mari_private.push_pending(sender, topic) values (new.sender_id, 'lejos');
  else
    insert into mari_private.push_pending(sender, topic) values (new.author_id, tg_argv[0]);
  end if;
  return new;
end;
$$;
revoke all on function mari_private.queue_notification() from public, anon, authenticated;

create trigger notify_mari_gesture after insert on public.mari_lejos_gestures
for each row execute function mari_private.queue_notification('lejos');
create trigger notify_mari_entry after insert on public.mari_bitacora_entries
for each row execute function mari_private.queue_notification('bitacora');
create trigger notify_mari_reply after insert on public.mari_bitacora_replies
for each row execute function mari_private.queue_notification('reply');

-- This API is callable only by the Edge Function's service role. The function
-- passes the actor ID from the verified Auth account, never from request data.
create function public.mari_push_control(actor uuid, command text, data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target text := data->>'endpoint';
  result jsonb;
begin
  if not exists (select 1 from public.mari_members where user_id = actor) then
    raise exception 'Mari membership required' using errcode = '42501';
  end if;

  case command
    when 'keys' then
      if data ? 'privateKey' then
        insert into mari_private.push_keys(public_key, private_key)
        values (data->>'publicKey', data->>'privateKey') on conflict do nothing;
      end if;
      select jsonb_build_object('publicKey', public_key, 'privateKey', private_key)
        into result from mari_private.push_keys;
      return result;
    when 'enable' then
      insert into mari_private.push_devices(endpoint, user_id, p256dh, auth_secret)
      values (target, actor, data->>'p256dh', data->>'auth')
      on conflict (endpoint) do update
      set user_id = excluded.user_id, p256dh = excluded.p256dh, auth_secret = excluded.auth_secret;
      return 'true'::jsonb;
    when 'status' then
      return to_jsonb(exists (select 1 from mari_private.push_devices where endpoint = target and user_id = actor));
    when 'disable' then
      delete from mari_private.push_devices where endpoint = target and user_id = actor;
      return 'true'::jsonb;
    when 'expire' then
      delete from mari_private.push_devices where endpoint = target and user_id <> actor;
      return 'true'::jsonb;
    when 'dispatch' then
      with claimed as (
        delete from mari_private.push_pending where sender = actor returning topic, created_at
      )
      select coalesce(jsonb_agg(jsonb_build_object('topic', events.topic, 'endpoint', d.endpoint,
        'p256dh', d.p256dh, 'auth', d.auth_secret)), '[]'::jsonb)
        into result
        from (select distinct topic from claimed where created_at > now() - interval '5 minutes') as events
        cross join mari_private.push_devices as d where d.user_id <> actor;
      return result;
    else return null;
  end case;
end;
$$;
revoke all on function public.mari_push_control(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.mari_push_control(uuid,text,jsonb) to service_role;
