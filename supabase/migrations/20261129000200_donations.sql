begin;

create table public.prologue_payment_settings (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'off' check (mode in ('off','test','live')),
  fee_bps integer not null default 500 check (fee_bps = 500)
);
insert into public.prologue_payment_settings(singleton) values(true);
create table public.prologue_payout_accounts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  live boolean not null,
  account_id text not null unique,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  primary key(owner_id,live)
);
create table public.prologue_donations (
  id uuid primary key default gen_random_uuid(),
  attempt uuid unique not null,
  consent_version text not null,
  receipt_token uuid not null default gen_random_uuid(),
  campaign_id uuid not null references public.prologue_applications(id),
  donor_id uuid references auth.users(id) on delete set null,
  account_id text not null,
  live boolean not null,
  amount_cents integer not null check (amount_cents between 100 and 1000000),
  fee_cents integer not null check (fee_cents between 0 and amount_cents),
  status text not null default 'pending' check(status in ('pending','paid','partly_refunded','refunded','disputed','expired')),
  refunded_cents integer not null default 0 check(refunded_cents between 0 and amount_cents),
  payment_intent text unique,
  session_id text unique,
  last_event_time bigint not null default 0,
  created_at timestamptz not null default now()
);
create index prologue_donations_campaign on public.prologue_donations(campaign_id,live,status);
create index prologue_donations_donor on public.prologue_donations(donor_id,created_at desc);
create table public.prologue_payment_events (
  event_id text primary key,
  received_at timestamptz not null default now()
);
alter table public.prologue_payment_settings enable row level security;
alter table public.prologue_payout_accounts enable row level security;
alter table public.prologue_donations enable row level security;
alter table public.prologue_payment_events enable row level security;
revoke all on public.prologue_payment_settings,public.prologue_payout_accounts,public.prologue_donations,public.prologue_payment_events from public,anon,authenticated;
grant select on public.prologue_payment_settings to anon,authenticated;
create policy payment_configuration on public.prologue_payment_settings for select using(true);
grant select on public.prologue_applications,public.prologue_payment_settings to service_role;
grant select,insert,update on public.prologue_payout_accounts,public.prologue_donations to service_role;

-- Only the fields the writer agrees to publish appear here. Account IDs, emails and review notes stay private.
create function public.prologue_public_campaigns() returns table (
  id uuid,profile_id uuid,title text,pen_name text,bio text,genre text,stage text,purpose text,goal integer,pitch text,spending_plan text,
  sample_text text,published_at timestamptz,raised_cents bigint,gifts bigint,checkout_mode text,fee_bps integer
) language sql stable security definer set search_path='' as $$
  select a.id,writer.id,a.title,a.pen_name,a.bio,a.genre,a.stage,a.purpose,a.amount,a.pitch,a.spending_plan,a.sample_text,a.published_at,
    coalesce(t.cents,0)::bigint,coalesce(t.gifts,0)::bigint,
    case when p.charges_enabled and p.payouts_enabled then s.mode else 'off' end,s.fee_bps
  from public.prologue_applications a
  join public.prologue_author_profiles writer on writer.owner_id=a.owner_id and writer.name_key=lower(btrim(a.pen_name))
  cross join public.prologue_payment_settings s
  left join public.prologue_payout_accounts p on p.owner_id=a.owner_id and p.live=(s.mode='live')
  left join lateral (select sum(d.amount_cents-d.refunded_cents) cents,count(*) gifts from public.prologue_donations d
    where d.campaign_id=a.id and d.live and d.status in ('paid','partly_refunded')) t on true
  where a.status='published' order by a.published_at desc;
$$;
create function public.prologue_can_save_book(slug text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.prologue_sample_titles s where s.slug=$1)
    or exists(select from public.prologue_applications a where a.id::text=$1 and a.status='published');
$$;
create policy add_bookmark on public.prologue_saved_books for insert to authenticated
  with check(reader_id=(select auth.uid()) and public.prologue_can_save_book(book_slug));
create table public.prologue_writer_updates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.prologue_applications(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 120),
  body text not null check(char_length(btrim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index prologue_updates_by_campaign on public.prologue_writer_updates(campaign_id,created_at desc);
alter table public.prologue_writer_updates enable row level security;
revoke all on public.prologue_writer_updates from public,anon,authenticated;
grant select on public.prologue_writer_updates to anon,authenticated;
grant insert(id,campaign_id,title,body) on public.prologue_writer_updates to authenticated;
create function public.prologue_published(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.prologue_applications where id=p_id and status='published');
$$;
revoke all on function public.prologue_published(uuid) from public,anon,authenticated;
grant execute on function public.prologue_published(uuid) to anon,authenticated;
create policy read_writer_updates on public.prologue_writer_updates for select using(public.prologue_published(campaign_id));
create policy write_own_updates on public.prologue_writer_updates for insert to authenticated with check (
  exists(select from public.prologue_applications a where a.id=campaign_id and a.owner_id=(select auth.uid()) and a.status='published')
);
create function public.prologue_my_donations() returns table (
  id uuid,receipt_token uuid,title text,pen_name text,live boolean,amount_cents integer,refunded_cents integer,status text,created_at timestamptz
) language sql stable security definer set search_path='' as $$
  select d.id,d.receipt_token,a.title,a.pen_name,d.live,d.amount_cents,d.refunded_cents,d.status,d.created_at
  from public.prologue_donations d join public.prologue_applications a on a.id=d.campaign_id
  where d.donor_id=(select auth.uid()) and d.status not in ('pending','expired') order by d.created_at desc;
$$;
create function public.prologue_receipt(p_id uuid,p_token uuid) returns table (
  title text,pen_name text,live boolean,amount_cents integer,refunded_cents integer,status text
) language sql stable security definer set search_path='' as $$
  select a.title,a.pen_name,d.live,d.amount_cents,d.refunded_cents,d.status
  from public.prologue_donations d join public.prologue_applications a on a.id=d.campaign_id
  where d.id=p_id and d.receipt_token=p_token;
$$;

-- The signed webhook is the only writer of settled amounts. A repeated event is a no-op.
create function public.prologue_settle_donation(p_event text,p_time bigint,p_id uuid,p_account text,p_live boolean,
  p_intent text,p_amount integer,p_refunded integer,p_disputed boolean) returns void
language plpgsql security definer set search_path='' as $$
declare d public.prologue_donations;
begin
  select * into strict d from public.prologue_donations where id=p_id for update;
  if d.account_id is distinct from p_account or d.live is distinct from p_live or d.amount_cents is distinct from p_amount
     or nullif(p_intent,'') is null or (d.payment_intent is not null and d.payment_intent<>p_intent)
     or p_refunded is null or p_refunded not between 0 and p_amount or p_disputed is null then
    raise exception 'Payment confirmation does not match the donation.';
  end if;
  insert into public.prologue_payment_events(event_id) values(p_event) on conflict do nothing;
  if not found or p_time < d.last_event_time then return; end if;
  p_refunded := greatest(d.refunded_cents,p_refunded);
  update public.prologue_donations set payment_intent=p_intent,last_event_time=p_time,refunded_cents=p_refunded,
    status=case when p_refunded=p_amount then 'refunded' when p_disputed then 'disputed'
           when p_refunded>0 then 'partly_refunded' else 'paid' end where id=p_id;
end;
$$;
revoke all on function public.prologue_public_campaigns(),public.prologue_can_save_book(text),public.prologue_my_donations(),
  public.prologue_receipt(uuid,uuid),public.prologue_settle_donation(text,bigint,uuid,text,boolean,text,integer,integer,boolean)
  from public,anon,authenticated;
grant execute on function public.prologue_public_campaigns(),public.prologue_receipt(uuid,uuid) to anon,authenticated;
grant execute on function public.prologue_can_save_book(text),public.prologue_my_donations() to authenticated;
grant execute on function public.prologue_settle_donation(text,bigint,uuid,text,boolean,text,integer,integer,boolean) to service_role;
notify pgrst,'reload schema';
commit;
