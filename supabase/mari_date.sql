create table public.mari_date_rounds (
  round_no smallint not null check (round_no between 1 and 20),
  owner_id uuid not null default auth.uid() references public.mari_members(user_id) on delete cascade,
  song_title text not null default '' check (char_length(song_title) <= 140),
  song_url text not null default '' check (song_url = '' or (char_length(song_url) <= 2048 and song_url like 'https://%')),
  drawing text check (drawing is null or (char_length(drawing) <= 600000 and starts_with(drawing, 'iVBORw0KGgo'))),
  drawing_version text generated always as (md5(drawing)) stored,
  primary key (round_no, owner_id)
);
alter table public.mari_date_rounds enable row level security;
revoke all on public.mari_date_rounds from public, anon, authenticated;
grant select on public.mari_date_rounds to authenticated;
grant insert (round_no, song_title, song_url, drawing), update (song_title, song_url, drawing)
on public.mari_date_rounds to authenticated;

create policy "Mari members see shared rounds" on public.mari_date_rounds for select to authenticated
using (exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Mari members create their own round" on public.mari_date_rounds for insert to authenticated
with check (owner_id = (select auth.uid()) and exists (select 1 from public.mari_members where user_id = (select auth.uid())));
create policy "Mari members edit their own round" on public.mari_date_rounds for update to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.mari_date_read(target_round smallint, drawing_side text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when drawing_side in ('mine', 'other') then (
    select to_jsonb(drawing) from public.mari_date_rounds
    where round_no = target_round and (owner_id = (select auth.uid())) = (drawing_side = 'mine')
    limit 1
  ) else (
    select jsonb_build_object('nickname', m.nickname, 'round', target_round, 'entries', coalesce((
      select jsonb_agg(jsonb_build_object('own', d.owner_id = (select auth.uid()),
        'title', d.song_title, 'url', d.song_url, 'drawing', d.drawing_version))
      from public.mari_date_rounds d where d.round_no = target_round
    ), '[]'::jsonb))
    from public.mari_members m where m.user_id = (select auth.uid())
  ) end;
$$;

create function public.mari_date_write(target_round smallint, payload jsonb) returns boolean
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
  else
    return false;
  end if;
  return true;
end;
$$;
revoke execute on function public.mari_date_read(smallint,text), public.mari_date_write(smallint,jsonb) from public, anon, authenticated;
grant execute on function public.mari_date_read(smallint,text), public.mari_date_write(smallint,jsonb) to authenticated;
