-- Google (and other OAuth) sign-ups send their names as given_name / family_name or
-- full_name / name rather than first_name / last_name. Fill the profile from whichever is present.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  p text := nullif(regexp_replace(coalesce(m ->> 'phone', ''), '[\s-]', '', 'g'), '');
  full_name text := btrim(coalesce(nullif(m ->> 'full_name', ''), m ->> 'name', ''));
  first text := btrim(coalesce(nullif(m ->> 'first_name', ''), nullif(m ->> 'given_name', ''), split_part(full_name, ' ', 1)));
  last text := btrim(coalesce(
    nullif(m ->> 'last_name', ''),
    nullif(m ->> 'family_name', ''),
    case when position(' ' in full_name) > 0 then substr(full_name, position(' ' in full_name) + 1) else '' end
  ));
begin
  insert into public.profiles (id, first_name, last_name, phone)
  values (
    new.id,
    left(first, 60),
    left(last, 60),
    case when p ~ '^(\+?234|0)[789][01][0-9]{8}$' then p end
  );
  return new;
end $$;
