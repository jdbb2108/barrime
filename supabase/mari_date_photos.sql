alter table public.mari_date_rounds
  add column call_photo text check (call_photo is null or (
    char_length(call_photo) <= 600000 and starts_with(call_photo, '/9j/')
  )),
  add column song_photo text check (song_photo is null or (
    char_length(song_photo) <= 600000 and starts_with(song_photo, '/9j/')
  )),
  add column call_photo_version text generated always as (md5(call_photo)) stored,
  add column song_photo_version text generated always as (md5(song_photo)) stored;

grant insert (call_photo, song_photo), update (call_photo, song_photo)
on public.mari_date_rounds to authenticated;

create or replace function public.mari_date_read(target_round smallint, drawing_side text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when drawing_side in ('mine', 'other', 'mine-call', 'other-call', 'mine-song', 'other-song') then (
    select to_jsonb(case split_part(drawing_side, '-', 2)
      when 'call' then call_photo when 'song' then song_photo else drawing end) from public.mari_date_rounds
    where round_no = target_round and (owner_id = (select auth.uid())) = (split_part(drawing_side, '-', 1) = 'mine')
    limit 1
  ) else (
    select jsonb_build_object('nickname', m.nickname, 'round', target_round, 'entries', coalesce((
      select jsonb_agg(jsonb_build_object('own', d.owner_id = (select auth.uid()),
        'title', d.song_title, 'url', d.song_url, 'drawing', d.drawing_version, 'callPhoto', d.call_photo_version, 'songPhoto', d.song_photo_version))
      from public.mari_date_rounds d where d.round_no = target_round
    ), '[]'::jsonb))
    from public.mari_members m where m.user_id = (select auth.uid())
  ) end;
$$;

create or replace function public.mari_date_write(target_round smallint, payload jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if payload->>'action' = 'song' then
    insert into public.mari_date_rounds (round_no, song_title, song_url)
    values (target_round, btrim(payload->>'title'), payload->>'url')
    on conflict (round_no,owner_id) do update set song_title = excluded.song_title, song_url = excluded.song_url;
  elsif payload->>'action' = 'drawing' then
    insert into public.mari_date_rounds (round_no, drawing)
    values (target_round, payload->>'drawing')
    on conflict (round_no,owner_id) do update set drawing = excluded.drawing;
  elsif payload->>'action' = 'photo' and payload->>'slot' = 'call' then
    insert into public.mari_date_rounds (round_no, call_photo)
    values (target_round, payload->>'photo')
    on conflict (round_no,owner_id) do update set call_photo = excluded.call_photo;
  elsif payload->>'action' = 'photo' and payload->>'slot' = 'song' then
    insert into public.mari_date_rounds (round_no, song_photo)
    values (target_round, payload->>'photo')
    on conflict (round_no,owner_id) do update set song_photo = excluded.song_photo;
  else
    return false;
  end if;
  return true;
end;
$$;
