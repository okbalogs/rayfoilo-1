-- Fixed-window rate limits for the Edge Function (password checks, public endpoints).
-- Server-only: RLS on, no policies, no grants to the API roles.
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Counts one hit for `p_key` in the current window and returns the count so far.
create function public.take_rate_limit(p_key text, p_window_seconds integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into n;
  -- Occasionally drop old windows so the table stays small.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return n;
end $$;
revoke execute on function public.take_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, integer) to service_role;
