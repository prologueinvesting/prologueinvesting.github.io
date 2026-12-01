begin;

create table if not exists public.prologue_waitlist (
  email text primary key check (
    email = lower(btrim(email)) and char_length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and email !~ '[[:cntrl:]]'
  ),
  name text not null check (
    char_length(name) between 1 and 120 and name ~ '[^[:space:]]'
    and name = btrim(name) and name !~ '[[:cntrl:]]'
  ),
  joined_at timestamptz not null default now()
);

alter table public.prologue_waitlist enable row level security;
revoke all on table public.prologue_waitlist from public, anon, authenticated;
grant select on table public.prologue_waitlist to service_role;

-- Both new and existing addresses receive the same acknowledgement.
create or replace function public.prologue_join_waitlist(p_name text, p_email text)
returns boolean language sql volatile security definer set search_path = '' as $$
  insert into public.prologue_waitlist (name, email)
    values (btrim(p_name), lower(btrim(p_email)))
    on conflict (email) do nothing;
  select true;
$$;
revoke all on function public.prologue_join_waitlist(text, text) from public, anon, authenticated;
grant execute on function public.prologue_join_waitlist(text, text) to anon, authenticated;

commit;
