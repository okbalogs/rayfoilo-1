-- Server check of the plan allocation limit (master AI script, section 11).
-- The app already stops funding at the limit; this makes the database refuse a saved vault
-- that adds money to active wallets beyond the plan's limit, so a modified app can't get past it.
-- Rules match web/src/lib/limits.ts: combined balances of active wallets across all profiles,
-- in NGN; the Main Wallet and archived wallets don't count. Going over after a downgrade
-- deletes nothing: any save that doesn't add to the total (spending, moving, archiving) is kept.

-- Units of each currency per 1 USD. Seeded with the Edge Function's fallback rates and
-- refreshed by it whenever it fetches live rates.
create table public.fx_rates (
  code text primary key check (code ~ '^[A-Z]{3}$'),
  per_usd numeric not null check (per_usd > 0),
  updated_at timestamptz not null default now()
);
insert into public.fx_rates (code, per_usd) values
  ('NGN', 1650), ('USD', 1), ('GBP', 0.79), ('EUR', 0.92), ('CAD', 1.36), ('KES', 129), ('GHS', 15.4), ('ZAR', 18.2);
alter table public.fx_rates enable row level security;
revoke all on public.fx_rates from anon, authenticated;

-- The plan a user is entitled to now; same rules as services/entitlements.ts (3 days' grace on a missed renewal).
create function public.plan_tier(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select s.tier from public.subscriptions s
    where s.user_id = p_user and (
      (s.status in ('active', 'attention') and coalesce(s.current_period_end, '-infinity') + interval '3 days' > now())
      or (s.status in ('non-renewing', 'cancelled') and coalesce(s.current_period_end, '-infinity') > now()))
  ), 'Junior')
$$;
revoke execute on function public.plan_tier(uuid) from public, anon, authenticated;

-- Largest combined active wallet balance (NGN) per plan; null means unlimited.
create function public.allocation_cap(p_tier text) returns numeric
language sql immutable set search_path = '' as $$
  select case p_tier when 'Senior' then 10000000 when 'Manager' then 100000000 when 'Partner' then null else 500000 end::numeric
$$;

-- Combined positive balances of active wallets in a vault, in NGN. Unknown currencies count as USD.
create function public.vault_allocation_ngn(p_data jsonb) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(greatest(0, (w ->> 'balance')::numeric) * ngn.per_usd / coalesce(r.per_usd, 1)), 0)
  from jsonb_array_elements(case when jsonb_typeof(p_data -> 'accounts') = 'array' then p_data -> 'accounts' else '[]'::jsonb end) a
  cross join lateral jsonb_array_elements(case when jsonb_typeof(a -> 'wallets') = 'array' then a -> 'wallets' else '[]'::jsonb end) w
  cross join (select f.per_usd from public.fx_rates f where f.code = 'NGN') ngn
  left join public.fx_rates r on r.code = a ->> 'currency'
  where jsonb_typeof(w -> 'balance') = 'number'
$$;
revoke execute on function public.vault_allocation_ngn(jsonb) from public, anon, authenticated;

create or replace function public.save_vault(base_version integer, new_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v integer;
  cur public.vaults%rowtype;
  tier text;
  cap numeric;
  new_alloc numeric;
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
    -- First upload (data from before sign-in) is kept whatever it holds, like a downgrade:
    -- nothing is lost, and funding pauses until it's back under the limit.
    insert into public.vaults (user_id, version, data) values (uid, 1, new_data)
    on conflict (user_id) do nothing
    returning version into v;
  else
    select * into cur from public.vaults where user_id = uid for update;
    if cur.version = base_version then
      tier := public.plan_tier(uid);
      cap := public.allocation_cap(tier);
      if cap is not null then
        new_alloc := public.vault_allocation_ngn(new_data);
        -- 5% margin: the app converts other currencies with its own copy of the rates.
        if new_alloc > cap * 1.05 and new_alloc > public.vault_allocation_ngn(cur.data) + 1 then
          return jsonb_build_object('ok', false, 'reason', 'allocation_limit', 'tier', tier, 'cap', cap,
            'version', cur.version, 'data', cur.data, 'updatedAt', cur.updated_at);
        end if;
      end if;
      update public.vaults set version = version + 1, data = new_data, updated_at = now()
      where user_id = uid and version = base_version
      returning version into v;
    end if;
  end if;

  if v is not null then
    return jsonb_build_object('ok', true, 'version', v);
  end if;
  select * into cur from public.vaults where user_id = uid;
  return jsonb_build_object('ok', false, 'version', coalesce(cur.version, 0), 'data', cur.data, 'updatedAt', cur.updated_at);
end $$;
revoke execute on function public.save_vault(integer, jsonb) from public, anon;
grant execute on function public.save_vault(integer, jsonb) to authenticated;

-- Called by the Edge Function (service role) after it fetches live rates.
create function public.set_fx_rates(p_rates jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.fx_rates (code, per_usd, updated_at)
  select k, (p_rates ->> k)::numeric, now() from jsonb_object_keys(p_rates) k
  where k ~ '^[A-Z]{3}$' and jsonb_typeof(p_rates -> k) = 'number' and (p_rates ->> k)::numeric > 0
  on conflict (code) do update set per_usd = excluded.per_usd, updated_at = excluded.updated_at
$$;
revoke execute on function public.set_fx_rates(jsonb) from public, anon, authenticated;
grant execute on function public.set_fx_rates(jsonb) to service_role;
