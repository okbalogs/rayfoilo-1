-- RAYFOLIO schema on Supabase.
-- Auth is Supabase Auth (auth.users). Users reach their own rows through Row Level
-- Security; billing and AI bookkeeping are server-only (the `api` Edge Function
-- uses the service role).

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 60),
  last_name text not null default '' check (char_length(last_name) <= 60),
  phone text check (phone is null or phone ~ '^(\+?234|0)[789][01][0-9]{8}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Only these columns are editable by the user.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (first_name, last_name, phone) on public.profiles to authenticated;

-- A profile for every new user, from the sign-up form's metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  p text := nullif(regexp_replace(coalesce(m ->> 'phone', ''), '[\s-]', '', 'g'), '');
begin
  insert into public.profiles (id, first_name, last_name, phone)
  values (
    new.id,
    left(coalesce(m ->> 'first_name', ''), 60),
    left(coalesce(m ->> 'last_name', ''), 60),
    case when p ~ '^(\+?234|0)[789][01][0-9]{8}$' then p end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- vaults
-- The user's money data (accounts, wallets, goals, transactions) as one versioned
-- document. Bank alerts detected on Android are never stored here.
create table public.vaults (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version integer not null default 0,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.vaults enable row level security;
create policy "vaults: read own" on public.vaults
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.vaults from anon, authenticated;

-- Compare-and-swap write: succeeds only if `base_version` is still current, so two
-- devices never silently overwrite each other. On conflict, returns the current copy.
create function public.save_vault(base_version integer, new_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v integer;
  cur public.vaults%rowtype;
begin
  if uid is null then
    raise exception 'Sign in to sync' using errcode = '28000';
  end if;
  if base_version < 0 or jsonb_typeof(new_data -> 'accounts') is distinct from 'array'
     or jsonb_array_length(new_data -> 'accounts') > 50 then
    raise exception 'Invalid vault data' using errcode = '22023';
  end if;
  if octet_length(new_data::text) > 2000000 then
    raise exception 'Vault data is larger than the sync limit' using errcode = '54000';
  end if;

  if base_version = 0 then
    insert into public.vaults (user_id, version, data) values (uid, 1, new_data)
    on conflict (user_id) do nothing
    returning version into v;
  else
    update public.vaults set version = version + 1, data = new_data, updated_at = now()
    where user_id = uid and version = base_version
    returning version into v;
  end if;

  if v is not null then
    return jsonb_build_object('ok', true, 'version', v);
  end if;
  select * into cur from public.vaults where user_id = uid;
  return jsonb_build_object('ok', false, 'version', coalesce(cur.version, 0), 'data', cur.data, 'updatedAt', cur.updated_at);
end $$;
revoke execute on function public.save_vault(integer, jsonb) from public, anon;
grant execute on function public.save_vault(integer, jsonb) to authenticated;

-- ---------------------------------------------------------------- billing (server only)
create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text not null check (tier in ('Senior', 'Manager', 'Partner')),
  status text not null check (status in ('active', 'non-renewing', 'attention', 'cancelled')),
  plan_code text,
  customer_code text,
  subscription_code text unique,
  email_token text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
create index subscriptions_customer_code on public.subscriptions (customer_code);

create table public.payments (
  reference text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  tier text not null,
  amount bigint not null, -- kobo
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending', 'success', 'failed', 'abandoned')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_user on public.payments (user_id);

create table public.webhook_events (
  id text primary key,
  event text not null,
  received_at timestamptz not null default now()
);

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null,
  count integer not null default 0,
  primary key (user_id, day, kind)
);

alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.ai_usage enable row level security;
-- No policies: only the service role (the Edge Function) can touch these.
revoke all on public.subscriptions, public.payments, public.webhook_events, public.ai_usage from anon, authenticated;

-- Counts one AI request for today (UTC) and returns the new count. Atomic.
create function public.take_ai_quota(p_user uuid, p_kind text) returns integer
language sql security definer set search_path = '' as $$
  insert into public.ai_usage (user_id, day, kind, count)
  values (p_user, (now() at time zone 'utc')::date, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = public.ai_usage.count + 1
  returning count;
$$;
revoke execute on function public.take_ai_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.take_ai_quota(uuid, text) to service_role;

-- Finds a user by email (Paystack webhooks identify customers by email). Server-only.
create function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;
