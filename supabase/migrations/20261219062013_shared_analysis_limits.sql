create schema if not exists briefready_private;
revoke all on schema briefready_private from public,anon,authenticated;
create table briefready_private.analysis_key (digest text primary key);
create table briefready_private.analysis_calls (
  session_hash text not null, expires timestamptz not null
);
create function public.briefready_analysis_limit(secret text, visitor text, cooldown integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz;
  deadline timestamptz;
  reason text;
begin
  if not exists(select from briefready_private.analysis_key where digest=encode(sha256(convert_to(secret,'UTF8')),'hex'))
    or visitor is null or visitor !~ '^[0-9a-f]{64}$' or cooldown is null or cooldown not between 0 and 86400
    then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(62231984);
  stamp:=clock_timestamp();
  delete from briefready_private.analysis_calls where expires<=stamp;
  if cooldown>0 then
    insert into briefready_private.analysis_calls values ('provider',stamp+make_interval(secs=>cooldown));
  end if;
  select max(expires) into deadline from briefready_private.analysis_calls where session_hash='provider';
  reason:='provider';
  if deadline is null then
    select min(expires) into deadline from briefready_private.analysis_calls where session_hash=visitor having count(*)>=4;
    reason:='session';
  end if;
  if deadline is null then
    select min(expires) into deadline from briefready_private.analysis_calls having count(*)>=12;
    reason:='global';
  end if;
  if deadline is null then
    insert into briefready_private.analysis_calls values (visitor,stamp+interval '60 seconds');
    return jsonb_build_object('seconds',0);
  end if;
  return jsonb_build_object('seconds',ceil(extract(epoch from deadline-stamp))::int,'reason',reason);
end $$;
revoke all on function public.briefready_analysis_limit(text,text,integer) from public,authenticated;
grant execute on function public.briefready_analysis_limit(text,text,integer) to anon;
