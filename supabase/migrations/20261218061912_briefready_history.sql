-- Matches the applied Supabase migration 20261218061912.
begin;
create table public.briefready_profiles (
  owner uuid primary key default auth.uid() references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_-]{3,32}$')
);
create table public.briefready_requests (
  id bigint generated always as identity primary key,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null check(length(body) between 1 and 10000),
  created bigint not null default (extract(epoch from now())*1000)::bigint
);
create index on public.briefready_requests(owner,id);
create table public.briefready_versions (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users on delete cascade,
  project uuid not null, revision uuid not null, body jsonb not null,
  unique(owner,revision)
);
create index on public.briefready_versions(owner,id);
create table public.briefready_deleted (
  owner uuid references auth.users on delete cascade, project uuid, primary key(owner,project)
);
alter table public.briefready_profiles enable row level security;
alter table public.briefready_versions enable row level security;
alter table public.briefready_deleted enable row level security;
alter table public.briefready_requests enable row level security;
revoke all on public.briefready_profiles,public.briefready_requests,public.briefready_versions,public.briefready_deleted from public,anon,authenticated;
grant select on public.briefready_profiles, public.briefready_versions,public.briefready_requests to authenticated;
grant insert(username) on public.briefready_profiles to authenticated;
grant insert(body),delete on public.briefready_requests to authenticated;
create policy own_profile on public.briefready_profiles to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
create policy own_requests on public.briefready_requests to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
create policy own_versions on public.briefready_versions for select to authenticated using(owner=(select auth.uid()));

-- Serialize saves and deletion for one user's project, including retries from older tabs.
create function public.briefready_write(project_id uuid, snapshot jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or project_id is null then raise exception 'Invalid account or project'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || project_id::text,0));
  if snapshot is null then
    insert into public.briefready_deleted values(actor,project_id) on conflict do nothing;
    delete from public.briefready_versions where owner=actor and project=project_id;
  elsif exists(select from public.briefready_deleted where owner=actor and project=project_id) then
    return false;
  else
    if (snapshot->>'id')::uuid is distinct from project_id or octet_length(snapshot::text)>1000000
      or jsonb_typeof(snapshot#>'{project,pieces}') is distinct from 'array' then raise exception 'Invalid snapshot'; end if;
    insert into public.briefready_versions(owner,project,revision,body)
      values(actor,project_id,(snapshot->>'revision')::uuid,snapshot) on conflict(owner,revision) do nothing;
  end if;
  return true;
end $$;
revoke all on function public.briefready_write(uuid,jsonb) from public,anon;
grant execute on function public.briefready_write(uuid,jsonb) to authenticated;
commit;
