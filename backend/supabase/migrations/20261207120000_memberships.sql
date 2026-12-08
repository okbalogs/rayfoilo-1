-- RAYFOLIO Membership IDs (the last onboarding step) and the plan history behind each card.
-- IDs are only ever made here, by claim_membership(), never by the app or the AI.

create table public.memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  member_id text not null unique check (member_id ~ '^RF-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$'),
  -- Whether the card's QR code verification page shows this member at all.
  public_verify boolean not null default true,
  created_at timestamptz not null default now()
);

-- One row each time the member's active plan changes (first row: the plan when the ID was made).
create table public.membership_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  tier text not null check (tier in ('Junior', 'Senior', 'Manager', 'Partner')),
  at timestamptz not null default now()
);
create index membership_history_user_at on public.membership_history (user_id, at desc);

alter table public.memberships enable row level security;
alter table public.membership_history enable row level security;
-- Members can read their own rows; every write goes through the Edge Function (service role).
create policy "read own membership" on public.memberships for select to authenticated using (user_id = (select auth.uid()));
create policy "read own membership history" on public.membership_history for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.memberships, public.membership_history from anon, authenticated;
revoke all on public.memberships, public.membership_history from anon;

-- Returns the member's membership, creating it (with a new unique ID) the first time.
-- ID format: RF-<year>-<6 characters>, without look-alike characters (no I, O, 0, 1).
create function public.claim_membership(p_user uuid, p_tier text)
returns table (member_id text, public_verify boolean, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  bytes bytea;
  i integer;
begin
  if not exists (select 1 from public.memberships m where m.user_id = p_user) then
    loop
      bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
      candidate := 'RF-' || to_char(now(), 'YYYY') || '-';
      for i in 0..5 loop
        candidate := candidate || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
      end loop;
      begin
        insert into public.memberships (user_id, member_id) values (p_user, candidate);
        insert into public.membership_history (user_id, tier) values (p_user, p_tier);
        exit;
      exception when unique_violation then
        -- Same user claimed twice at once: done. Same ID drawn twice: draw again.
        exit when exists (select 1 from public.memberships m where m.user_id = p_user);
      end;
    end loop;
  end if;
  return query select m.member_id, m.public_verify, m.created_at from public.memberships m where m.user_id = p_user;
end $$;
revoke execute on function public.claim_membership(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_membership(uuid, text) to service_role;
