begin;

alter table public.prologue_applications
  add column work_form text not null default 'Novel' check (work_form in ('Novel','Story'));

-- Preserve the existing draft, revision and consent checks in the same transaction.
create function public.prologue_save_work(
  p_id uuid, p_revision integer, p_fields jsonb, p_submit boolean, p_consent_version text
) returns public.prologue_applications language plpgsql security definer set search_path='' as $$
declare
  saved public.prologue_applications;
  requested_form text := p_fields->>'work_form';
begin
  if p_fields ? 'work_form' and (requested_form is null or requested_form not in ('Novel','Story')) then
    raise exception 'Choose Novel or Story.';
  end if;
  select * into saved from public.prologue_save_application(p_id,p_revision,p_fields,p_submit,p_consent_version);
  if requested_form is not null and saved.work_form is distinct from requested_form then
    update public.prologue_applications set work_form=requested_form
      where id=saved.id and owner_id=(select auth.uid()) returning * into strict saved;
  end if;
  return saved;
end;
$$;
revoke all on function public.prologue_save_work(uuid,integer,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.prologue_save_work(uuid,integer,jsonb,boolean,text) to authenticated;

-- The writer's approved opening lives on the application. Later chapters have permanent reader links.
create table public.prologue_chapters (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.prologue_applications(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 120),
  body text not null check(char_length(btrim(body)) between 1 and 25000),
  created_at timestamptz not null default now()
);
create index prologue_chapters_in_order on public.prologue_chapters(campaign_id,created_at,id);
alter table public.prologue_chapters enable row level security;
revoke all on public.prologue_chapters from public,anon,authenticated;
grant select on public.prologue_chapters to anon,authenticated;
grant insert(id,campaign_id,title,body) on public.prologue_chapters to authenticated;
create policy read_published_chapters on public.prologue_chapters for select
  using(public.prologue_published(campaign_id));
create policy publish_own_chapter on public.prologue_chapters for insert to authenticated with check (
  exists(select from public.prologue_applications a
    where a.id=campaign_id and a.owner_id=(select auth.uid()) and a.status='published')
);

create function public.prologue_browse_works() returns table (
  id uuid,profile_id uuid,title text,pen_name text,bio text,genre text,stage text,purpose text,goal integer,pitch text,spending_plan text,
  sample_text text,published_at timestamptz,raised_cents bigint,gifts bigint,checkout_mode text,fee_bps integer,
  work_form text,chapter_count integer,last_chapter_at timestamptz
) language sql stable security definer set search_path='' as $$
  select c.*, a.work_form, 1 + ch.total, greatest(c.published_at,ch.most_recent)
  from public.prologue_public_campaigns() c
  join public.prologue_applications a on a.id=c.id
  cross join lateral (
    select count(*)::integer as total, max(p.created_at) as most_recent
    from public.prologue_chapters p where p.campaign_id=c.id
  ) ch
  order by greatest(c.published_at,ch.most_recent) desc,c.id;
$$;
revoke all on function public.prologue_browse_works() from public,anon,authenticated;
grant execute on function public.prologue_browse_works() to anon,authenticated;

-- Older saved references remain removable from their owners' shelves.
alter table public.prologue_sample_titles add column listed boolean not null default true;
update public.prologue_sample_titles set listed=false where slug in ('salt-orchard','night-post','glasshouse-ledger');
insert into public.prologue_sample_titles(slug,title) values
  ('the-half-past-ferry','The Half-Past Ferry'),('a-lemon-tree-for-ruth','A Lemon Tree for Ruth'),
  ('the-void-behind','The Void Behind'),('the-bloodmaiden','The Bloodmaiden'),('once-upon-a-time','Once Upon A Time');
alter policy sample_catalog on public.prologue_sample_titles using(listed);
create or replace function public.prologue_can_save_book(slug text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.prologue_sample_titles s where s.slug=$1 and s.listed)
    or exists(select from public.prologue_applications a where a.id::text=$1 and a.status='published');
$$;
commit;
