-- Prologue's prelaunch workspace. Creates only prologue_* objects in public.
-- The migration runs as one transaction, including when pasted into the SQL Editor.
begin;

create table public.prologue_sample_titles (
  slug text primary key,
  title text not null
);
insert into public.prologue_sample_titles values
  ('salt-orchard', 'The Salt Orchard'), ('night-post', 'The Night Post'),
  ('glasshouse-ledger', 'The Glasshouse Ledger');

create table public.prologue_saved_books (
  reader_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_slug text not null check (char_length(book_slug) between 1 and 64),
  saved_at timestamptz not null default now(),
  primary key (reader_id, book_slug)
);
create table public.prologue_reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
-- A public pen name has its own identifier. Other pen names used by the same account stay separate.
create table public.prologue_author_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name_key text not null,
  unique(owner_id,name_key)
);
alter table public.prologue_author_profiles enable row level security;
revoke all on public.prologue_author_profiles from public,anon,authenticated;
create table public.prologue_applications (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  pen_name text not null check (char_length(pen_name) <= 90),
  bio text not null default '' check (char_length(bio) <= 700),
  genre text not null check (char_length(genre) <= 80),
  stage text not null check (stage in ('First chapters','Working draft','Complete draft','Revising')),
  purpose text not null check (purpose in ('Writing time','Research','Editing','Access and care')),
  amount integer check (amount between 1 and 1000000),
  pitch text not null check (char_length(pitch) <= 1800),
  spending_plan text not null check (char_length(spending_plan) <= 2400),
  sample_text text not null check (char_length(sample_text) <= 25000),
  status text not null default 'draft' check (status in ('draft','submitted','in_review','changes_requested','approved','published','paused','declined','withdrawn')),
  revision integer not null default 1,
  consent_version text,
  submitted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index prologue_applications_owner on public.prologue_applications(owner_id, updated_at desc);
create index prologue_applications_review on public.prologue_applications(status, submitted_at);
create table public.prologue_application_events (
  application_id uuid not null references public.prologue_applications(id) on delete cascade,
  revision integer not null,
  status text not null,
  note text not null default '' check (char_length(note) <= 2400),
  happened_at timestamptz not null default now(),
  primary key (application_id, revision)
);
create table public.prologue_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic text not null check (topic in ('Account help','Data access or correction','Deletion request','Rights or attribution','Payment or refund','Author funding')),
  message text not null check (char_length(btrim(message)) between 1 and 2400),
  created_at timestamptz not null default now(),
  reply text check (char_length(btrim(reply)) between 1 and 2400),
  replied_at timestamptz
);
create index prologue_requests_owner on public.prologue_requests(requester_id, created_at desc);

alter table public.prologue_sample_titles enable row level security;
alter table public.prologue_saved_books enable row level security;
alter table public.prologue_reviewers enable row level security;
alter table public.prologue_applications enable row level security;
alter table public.prologue_application_events enable row level security;
alter table public.prologue_requests enable row level security;

revoke all on public.prologue_sample_titles, public.prologue_saved_books, public.prologue_reviewers,
  public.prologue_applications, public.prologue_application_events, public.prologue_requests
  from public, anon, authenticated;
grant select on public.prologue_sample_titles to anon, authenticated;
grant select, delete on public.prologue_saved_books to authenticated;
grant insert(book_slug) on public.prologue_saved_books to authenticated;
grant select on public.prologue_reviewers, public.prologue_applications, public.prologue_application_events, public.prologue_requests to authenticated;
grant insert(id, topic, message) on public.prologue_requests to authenticated;
create policy sample_catalog on public.prologue_sample_titles for select to anon, authenticated using (true);
create policy read_shelf on public.prologue_saved_books for select to authenticated using (reader_id = (select auth.uid()));
create policy remove_bookmark on public.prologue_saved_books for delete to authenticated using (reader_id = (select auth.uid()));
create policy own_staff_membership on public.prologue_reviewers for select to authenticated using (user_id = (select auth.uid()));
create function public.prologue_is_reviewer() returns boolean
  language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.prologue_reviewers where user_id = (select auth.uid()));
$$;
create policy private_application on public.prologue_applications for select to authenticated using (
  owner_id = (select auth.uid()) or (submitted_at is not null and status <> 'withdrawn' and (select public.prologue_is_reviewer()))
);
create policy visible_application_history on public.prologue_application_events for select to authenticated using (
  exists (select 1 from public.prologue_applications as a where a.id = application_id)
);
create policy read_correspondence on public.prologue_requests for select to authenticated using (
  requester_id = (select auth.uid()) or (select public.prologue_is_reviewer())
);
create policy send_own_request on public.prologue_requests for insert to authenticated with check (requester_id = (select auth.uid()));

create function public.prologue_save_application(
  p_id uuid, p_revision integer, p_fields jsonb, p_submit boolean, p_consent_version text
) returns public.prologue_applications
language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  entry public.prologue_applications;
  next_state text;
  ask integer := nullif(p_fields->>'amount', '')::integer;
begin
  if viewer is null or p_id is null or p_revision is null or p_revision < 0 or jsonb_typeof(p_fields) is distinct from 'object' or p_submit is null then
    raise exception 'A signed-in account and valid draft are required.';
  end if;
  select * into entry from public.prologue_applications where id = p_id and owner_id = viewer for update;
  if found then
    if entry.revision <> p_revision then raise exception 'This application changed. Reopen it before saving.'; end if;
    if entry.status not in ('draft','changes_requested') then raise exception 'This application is closed for edits.'; end if;
  elsif p_revision <> 0 then raise exception 'This draft is unavailable. Reopen your account.'; end if;
  next_state := case when p_submit then 'submitted' else coalesce(entry.status, 'draft') end;
  if p_submit and (p_consent_version is distinct from '2026-11-29' or ask is null or
      exists(select 1 from unnest(array['title','pen_name','genre','pitch','spending_plan','sample_text']) as field
             where nullif(btrim(p_fields->>field), '') is null)) then
    raise exception 'Complete the manuscript, sample, budget and review permission before submitting.';
  end if;
  insert into public.prologue_applications as a
    (id,owner_id,title,pen_name,bio,genre,stage,purpose,amount,pitch,spending_plan,sample_text,status,consent_version,submitted_at)
  values (p_id,viewer,btrim(coalesce(p_fields->>'title','')),btrim(coalesce(p_fields->>'pen_name','')),
    btrim(coalesce(p_fields->>'bio','')),btrim(coalesce(p_fields->>'genre','')),coalesce(p_fields->>'stage','First chapters'),coalesce(p_fields->>'purpose','Writing time'),
    ask,btrim(coalesce(p_fields->>'pitch','')),btrim(coalesce(p_fields->>'spending_plan','')),btrim(coalesce(p_fields->>'sample_text','')),
    next_state,case when p_submit then p_consent_version end,case when p_submit then now() end)
  on conflict (id) do update set title=excluded.title,pen_name=excluded.pen_name,bio=excluded.bio,genre=excluded.genre,stage=excluded.stage,
    purpose=excluded.purpose,amount=excluded.amount,pitch=excluded.pitch,spending_plan=excluded.spending_plan,sample_text=excluded.sample_text,
    status=excluded.status,revision=a.revision+1,updated_at=now(),consent_version=coalesce(excluded.consent_version,a.consent_version),
    submitted_at=coalesce(excluded.submitted_at,a.submitted_at)
    where a.owner_id=viewer and a.revision=p_revision and a.status in ('draft','changes_requested')
  returning * into entry;
  if not found then raise exception 'This draft changed. Reopen it before saving.'; end if;
  if p_submit then
    insert into public.prologue_application_events(application_id,revision,status) values(entry.id,entry.revision,'submitted');
  end if;
  return entry;
end;
$$;

create function public.prologue_transition_application(p_id uuid, p_revision integer, p_next text, p_note text default '')
returns public.prologue_applications language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  entry public.prologue_applications;
  allowed boolean := false;
begin
  if viewer is null then raise exception 'Sign in first.'; end if;
  select * into entry from public.prologue_applications where id=p_id and
    (owner_id=viewer or (submitted_at is not null and status <> 'withdrawn' and public.prologue_is_reviewer())) for update;
  if not found then raise exception 'Application unavailable.'; end if;
  if entry.revision is distinct from p_revision then raise exception 'This application changed. Reopen it before continuing.'; end if;
  if entry.owner_id=viewer then
    allowed := (p_next='withdrawn' and entry.status in ('draft','submitted','in_review','changes_requested','approved','paused'))
            or (p_next='published' and entry.status in ('approved','paused'))
            or (p_next='paused' and entry.status='published');
  else
    allowed := (entry.status='submitted' and p_next='in_review')
            or (entry.status in ('submitted','in_review') and p_next in ('changes_requested','approved','declined'))
            or (entry.status in ('published','approved','paused') and p_next='in_review');
  end if;
  if not coalesce(allowed,false) then raise exception 'That status change is unavailable.'; end if;
  if p_next in ('changes_requested','declined') and nullif(btrim(p_note),'') is null then raise exception 'Add a note for the writer.'; end if;
  if p_next='published' then
    insert into public.prologue_author_profiles(owner_id,name_key) values(entry.owner_id,lower(btrim(entry.pen_name)))
      on conflict(owner_id,name_key) do nothing;
  end if;
  update public.prologue_applications set status=p_next, revision=revision+1, updated_at=now(),
    published_at=case when p_next='published' then coalesce(published_at,now()) else published_at end
    where id=p_id returning * into entry;
  insert into public.prologue_application_events(application_id,revision,status,note)
    values(p_id,entry.revision,p_next,btrim(coalesce(p_note,'')));
  return entry;
end;
$$;

create function public.prologue_reply_to_request(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.prologue_is_reviewer() then raise exception 'Review access is required.'; end if;
  if nullif(btrim(p_reply),'') is null then raise exception 'Enter a reply.'; end if;
  update public.prologue_requests set reply=btrim(p_reply),replied_at=now() where id=p_id and replied_at is null;
  if not found then raise exception 'Request unavailable or already answered.'; end if;
end;
$$;
revoke all on function public.prologue_is_reviewer(), public.prologue_save_application(uuid,integer,jsonb,boolean,text),
  public.prologue_transition_application(uuid,integer,text,text), public.prologue_reply_to_request(uuid,text)
  from public, anon, authenticated;
grant execute on function public.prologue_is_reviewer(), public.prologue_save_application(uuid,integer,jsonb,boolean,text),
  public.prologue_transition_application(uuid,integer,text,text), public.prologue_reply_to_request(uuid,text) to authenticated;
notify pgrst, 'reload schema';
commit;
