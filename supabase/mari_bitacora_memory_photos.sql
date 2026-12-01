alter table public.mari_bitacora_entries
  add column photo_jpeg text,
  add column photo_version text generated always as (md5(photo_jpeg)) stored,
  add constraint mari_bitacora_photo_check check (
    photo_jpeg is null or (
      kind = 'recuerdo' and char_length(photo_jpeg) <= 800000
      and starts_with(photo_jpeg, '/9j/')
      and photo_jpeg ~ '^[A-Za-z0-9+/]+={0,2}$'
    )
  );

grant insert (photo_jpeg), update (photo_jpeg) on public.mari_bitacora_entries to authenticated;

create or replace function public.mari_bitacora_snapshot()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select case when exists (select 1 from public.mari_members where user_id = (select auth.uid()))
  then jsonb_build_object('entries', coalesce((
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
revoke all on function public.mari_bitacora_snapshot() from public, anon, authenticated;
grant execute on function public.mari_bitacora_snapshot() to authenticated;
