-- One tracker per customer, plus one row for each day they mark.
create table public.trackers (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  start_date date not null,
  vitamins text[] not null default '{}' check (cardinality(vitamins) <= 20),
  created_at timestamptz not null default now()
);

create table public.marks (
  user_id uuid not null default auth.uid() references public.trackers (user_id) on delete cascade,
  day date not null,
  marked_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Customers can only ever see and change their own rows.
alter table public.trackers enable row level security;
alter table public.marks enable row level security;

create policy "own tracker" on public.trackers for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own marks" on public.marks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.trackers, public.marks from anon;
grant select, insert, update, delete on public.trackers, public.marks to authenticated;
