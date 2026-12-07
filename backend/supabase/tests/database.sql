-- Database tests: profiles trigger, RLS, the vault compare-and-swap, server-only tables.
-- Run against a database with the migrations applied (see backend/README.md):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/database.sql
-- Everything runs in one transaction and is rolled back.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'ada@example.com', '{"first_name":"Ada","last_name":"Obi","phone":"0803 123 4567"}'),
  ('22222222-2222-4222-8222-222222222222', 'bola@example.com', '{"first_name":"Bola","phone":"12345"}');

do $$ begin
  assert (select first_name from public.profiles where id = '11111111-1111-4111-8111-111111111111') = 'Ada', 'profile created from metadata';
  assert (select phone from public.profiles where id = '11111111-1111-4111-8111-111111111111') = '08031234567', 'phone normalised';
  assert (select phone from public.profiles where id = '22222222-2222-4222-8222-222222222222') is null, 'invalid phone dropped';
end $$;

-- Google sign-ups: names come as given_name/family_name or full_name.
insert into auth.users (id, email, raw_user_meta_data) values
  ('33333333-3333-4333-8333-333333333333', 'chidi@example.com', '{"full_name":"Chidi Okafor Jr","given_name":"Chidi","family_name":"Okafor"}'),
  ('44444444-4444-4444-8444-444444444444', 'dayo@example.com', '{"name":"Dayo Adeyemi Bello"}');
do $$ begin
  assert (select first_name || '|' || last_name from public.profiles where id = '33333333-3333-4333-8333-333333333333') = 'Chidi|Okafor', 'google given/family names';
  assert (select first_name || '|' || last_name from public.profiles where id = '44444444-4444-4444-8444-444444444444') = 'Dayo|Adeyemi Bello', 'full name split';
end $$;

-- ---- signed in as Ada
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

do $$
declare r jsonb;
begin
  r := public.save_vault(0, '{"accounts":[{"id":"a1","name":"Personal"}],"activeId":"a1"}');
  assert (r ->> 'ok')::boolean and (r ->> 'version')::int = 1, 'first write creates version 1: ' || r;

  r := public.save_vault(0, '{"accounts":[],"activeId":null}');
  assert not (r ->> 'ok')::boolean, 'stale write is refused';
  assert (r ->> 'version')::int = 1 and r -> 'data' -> 'accounts' -> 0 ->> 'name' = 'Personal', 'conflict returns the current copy';

  r := public.save_vault(1, '{"accounts":[{"id":"a1","name":"Family"}],"activeId":"a1"}');
  assert (r ->> 'version')::int = 2, 'next write is version 2';
  assert (select data -> 'accounts' -> 0 ->> 'name' from public.vaults) = 'Family', 'reads own vault';

  begin
    r := public.save_vault(2, '{"nope":true}');
    assert false, 'invalid data must fail';
  exception when invalid_parameter_value then null;
  end;

  assert (select count(*) from public.profiles) = 1, 'sees only own profile';
  update public.profiles set first_name = 'Adaeze' where id = '11111111-1111-4111-8111-111111111111';
  assert (select first_name from public.profiles) = 'Adaeze', 'can edit own name';

  begin
    update public.profiles set created_at = now() - interval '1 year';
    assert false, 'non-editable column';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.vaults (user_id, data) values ('11111111-1111-4111-8111-111111111111', '{}');
    assert false, 'direct vault writes are blocked';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.subscriptions;
    assert false, 'subscriptions are server-only';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.take_ai_quota('11111111-1111-4111-8111-111111111111', 'coach');
    assert false, 'quota function is server-only';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- signed in as Bola: nothing of Ada's
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.vaults) = 0, 'cannot read other vaults';
  update public.profiles set first_name = 'Hacked' where id = '11111111-1111-4111-8111-111111111111';
  assert (select count(*) from public.profiles where first_name = 'Hacked') = 0, 'cannot edit other profiles';
end $$;

-- ---- anonymous
reset role;
set local role anon;
set local request.jwt.claim.sub = '';
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert (select count(*) from public.profiles) = 0, 'anon sees no profiles';
  begin
    perform public.save_vault(0, '{"accounts":[],"activeId":null}');
    assert false, 'anon cannot sync';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- service role (the Edge Function)
reset role;
set local role service_role;
do $$ begin
  assert public.take_ai_quota('11111111-1111-4111-8111-111111111111', 'coach') = 1, 'quota starts at 1';
  assert public.take_ai_quota('11111111-1111-4111-8111-111111111111', 'coach') = 2, 'quota counts up';
  assert public.take_rate_limit('test:key', 60) = 1, 'rate limit starts at 1';
  assert public.take_rate_limit('test:key', 60) = 2, 'rate limit counts up';
  assert public.take_rate_limit('test:other', 60) = 1, 'rate limits are per key';
end $$;

-- the API roles cannot touch rate limits
reset role;
set local role authenticated;
do $$ begin
  begin
    perform public.take_rate_limit('x', 60);
    assert false, 'authenticated cannot call take_rate_limit';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.rate_limits;
    assert false, 'authenticated cannot read rate_limits';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- memberships: made only by claim_membership() (service role), one per user, readable by its owner
reset role;
set local role service_role;
do $$
declare first_id text; again text;
begin
  select member_id into first_id from public.claim_membership('11111111-1111-4111-8111-111111111111', 'Junior');
  assert first_id ~ '^RF-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$', 'membership id format: ' || first_id;
  select member_id into again from public.claim_membership('11111111-1111-4111-8111-111111111111', 'Senior');
  assert again = first_id, 'claiming twice returns the same id';
  assert (select count(*) from public.membership_history where user_id = '11111111-1111-4111-8111-111111111111') = 1, 'one history row from the claim';
  perform public.claim_membership('22222222-2222-4222-8222-222222222222', 'Junior');
  assert (select count(distinct member_id) from public.memberships) = 2, 'ids are unique';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.memberships) = 1, 'members only see their own membership';
  begin
    perform public.claim_membership('22222222-2222-4222-8222-222222222222', 'Partner');
    assert false, 'authenticated cannot make membership ids';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.memberships set member_id = 'RF-2026-AAAAAA';
    assert false, 'authenticated cannot change membership ids';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- deleting a user removes their data
reset role;
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
do $$ begin
  assert (select count(*) from public.vaults) = 0 and (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111') = 0, 'cascade delete';
  assert (select count(*) from public.memberships where user_id = '11111111-1111-4111-8111-111111111111') = 0, 'membership deleted with the user';
end $$;

rollback;
\echo 'database tests passed'
