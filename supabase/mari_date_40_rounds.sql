alter table public.mari_date_rounds
  drop constraint mari_date_rounds_round_no_check,
  add constraint mari_date_rounds_round_no_check check (round_no between 1 and 40);
