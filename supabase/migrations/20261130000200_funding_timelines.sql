begin;

alter table public.prologue_applications
  add column first_goal_name text check (char_length(first_goal_name) between 1 and 90),
  add column publication_goal integer check (publication_goal between 1 and 1000000),
  add column publication_goal_name text check (char_length(publication_goal_name) between 1 and 90),
  add column funding_target_on date check (funding_target_on between date '0001-01-01' and date '9999-12-31'),
  add column publication_month date check (publication_month between date '0001-01-01' and date '9999-12-01' and extract(day from publication_month)=1),
  add column timeline_stage text check (timeline_stage in ('writing','fundraising','editing','publishing','released')),
  add column timeline_revision integer not null default 0,
  add constraint prologue_targets_in_order check (publication_month >= date_trunc('month',funding_target_on)::date);

-- The optional second budget is reviewed with the original request. Older clients keep their existing budgets.
create function public.prologue_save_funding_work(
  p_id uuid, p_revision integer, p_fields jsonb, p_submit boolean, p_consent_version text
) returns public.prologue_applications language plpgsql security definer set search_path='' as $$
declare saved public.prologue_applications;
begin
  select * into strict saved from public.prologue_save_work(p_id,p_revision,p_fields,p_submit,p_consent_version);
  update public.prologue_applications set
    first_goal_name = case when p_fields ? 'first_goal_name' then nullif(btrim(p_fields->>'first_goal_name'),'') else saved.first_goal_name end,
    publication_goal = case when p_fields ? 'publication_goal' then nullif(p_fields->>'publication_goal','')::integer else saved.publication_goal end,
    publication_goal_name = case when p_fields ? 'publication_goal_name' then nullif(btrim(p_fields->>'publication_goal_name'),'') else saved.publication_goal_name end,
    funding_target_on = case when p_fields ? 'funding_target_on' then nullif(p_fields->>'funding_target_on','')::date else saved.funding_target_on end,
    publication_month = case when p_fields ? 'publication_month' then nullif(p_fields->>'publication_month','')::date else saved.publication_month end,
    timeline_revision = timeline_revision + 1
  where id=saved.id and owner_id=(select auth.uid()) returning * into strict saved;
  if p_submit and saved.publication_goal_name is not null and saved.publication_goal is null then
    raise exception 'Add an amount to the named publication goal.';
  end if;
  return saved;
end;
$$;
revoke all on function public.prologue_save_funding_work(uuid,integer,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.prologue_save_funding_work(uuid,integer,jsonb,boolean,text) to authenticated;

-- A public campaign's schedule can move independently of its approved spending plan.
create function public.prologue_set_timeline(
  p_id uuid, p_revision integer, p_stage text, p_funding_date date, p_publication_month date
) returns public.prologue_applications language plpgsql security definer set search_path='' as $$
declare entry public.prologue_applications;
begin
  select * into entry from public.prologue_applications
    where id=p_id and owner_id=(select auth.uid()) and status in ('approved','published','paused') for update;
  if not found then raise exception 'This timeline is unavailable to this account.'; end if;
  if (entry.timeline_stage,entry.funding_target_on,entry.publication_month)
      is not distinct from (p_stage,p_funding_date,p_publication_month) then return entry; end if;
  if entry.timeline_revision is distinct from p_revision then
    raise exception 'The timeline has changed. Reload the saved timeline before editing.';
  end if;
  update public.prologue_applications set timeline_stage=p_stage,funding_target_on=p_funding_date,
    publication_month=p_publication_month,timeline_revision=timeline_revision+1,updated_at=now()
    where id=entry.id returning * into strict entry;
  return entry;
end;
$$;
revoke all on function public.prologue_set_timeline(uuid,integer,text,date,date) from public,anon,authenticated;
grant execute on function public.prologue_set_timeline(uuid,integer,text,date,date) to authenticated;

create function public.prologue_funding_works() returns table (
  id uuid,profile_id uuid,title text,pen_name text,bio text,genre text,stage text,purpose text,goal integer,pitch text,spending_plan text,
  sample_text text,published_at timestamptz,raised_cents bigint,gifts bigint,checkout_mode text,fee_bps integer,
  work_form text,chapter_count integer,last_chapter_at timestamptz,publication_goal integer,
  funding_target_on date,publication_month date,timeline_stage text,first_goal_name text,publication_goal_name text
) language sql stable security definer set search_path='' as $$
  select w.*,a.publication_goal,a.funding_target_on,a.publication_month,a.timeline_stage,a.first_goal_name,a.publication_goal_name
  from public.prologue_browse_works() w join public.prologue_applications a on a.id=w.id
  order by w.last_chapter_at desc,w.id;
$$;
revoke all on function public.prologue_funding_works() from public,anon,authenticated;
grant execute on function public.prologue_funding_works() to anon,authenticated;
commit;
