-- Service-only transactional gateway. Identity is supplied ONLY by the server
-- after verifying the bearer token with Supabase Auth, never by browser input.
create function public.dateloom_gateway(action text, actor uuid, payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 p dateloom.pages%rowtype;
 b dateloom.bookings%rowtype;
 old dateloom.bookings%rowtype;
 v_start timestamptz;
 v_end timestamptz;
 v_before interval;
 v_after interval;
 result jsonb;
begin
 if action = 'owner-list' then
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  return jsonb_build_object('pages', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from dateloom.pages x where x.owner_id=actor), '[]'::jsonb),
   'bookings', coalesce((select jsonb_agg(to_jsonb(x) order by x.starts_at) from dateloom.bookings x join dateloom.pages y on y.id=x.page_id where y.owner_id=actor), '[]'::jsonb));
 end if;
 if action = 'owner-save' then
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  if jsonb_typeof(payload->'config') <> 'object' or jsonb_typeof(payload->'busy') <> 'array' or jsonb_array_length(payload->'busy') > 2000 then raise exception 'INVALID_INPUT'; end if;
  select * into p from dateloom.pages where slug=payload->'config'->>'slug' for update;
  if found then
   if p.owner_id <> actor then raise exception 'SLUG_UNAVAILABLE'; end if;
   if p.revision is distinct from (payload->>'revision')::bigint then raise exception 'REVISION_CONFLICT'; end if;
   update dateloom.pages set config=payload->'config', published=(payload->>'published')::boolean, revision=revision+1, busy_updated_at=now(), updated_at=now() where id=p.id returning * into p;
  else
   if payload->>'revision' is not null then raise exception 'REVISION_CONFLICT'; end if;
   -- Serialize creation per owner without reading or modifying shared Auth data.
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text, 0));
   if (select count(*) from dateloom.pages where owner_id=actor) >= 10 then raise exception 'PAGE_LIMIT'; end if;
   insert into dateloom.pages(owner_id,slug,config,published,busy_updated_at)
    values(actor,payload->'config'->>'slug',payload->'config',(payload->>'published')::boolean,now()) returning * into p;
  end if;
  delete from dateloom.busy_intervals where page_id=p.id;
  insert into dateloom.busy_intervals(page_id,starts_at,ends_at)
   select p.id,(x->>0)::timestamptz,(x->>1)::timestamptz from jsonb_array_elements(payload->'busy') x;
  return to_jsonb(p);
 end if;
 if action = 'owner-unpublish' then
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  update dateloom.pages set published=false, revision=revision+1,updated_at=now() where slug=payload->>'slug' and owner_id=actor returning * into p;
  if not found then raise exception 'NOT_FOUND'; end if;
  return to_jsonb(p);
 end if;
 if action = 'owner-status' then
  if actor is null then raise exception 'AUTH_REQUIRED'; end if;
  -- All reservation/status mutations lock page first to keep lock order stable.
  select x.* into p from dateloom.pages x join dateloom.bookings y on y.page_id=x.id where y.id=(payload->>'id')::uuid and x.owner_id=actor for update of x;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into b from dateloom.bookings where id=(payload->>'id')::uuid for update;
  if b.status=payload->>'status' then return to_jsonb(b); end if;
  if not ((b.status='pending' and payload->>'status' in ('confirmed','declined','cancelled')) or (b.status='confirmed' and payload->>'status'='cancelled')) then raise exception 'INVALID_TRANSITION'; end if;
  update dateloom.bookings set status=payload->>'status' where id=b.id returning * into b;
  return to_jsonb(b);
 end if;
 if action = 'public-page' then
  select * into p from dateloom.pages where slug=payload->>'slug' and published;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p.busy_updated_at < now()-interval '10 minutes' or p.busy_updated_at is null then raise exception 'AVAILABILITY_STALE'; end if;
  -- This response is internal to the edge function, which strips busy intervals.
  return jsonb_build_object('page',to_jsonb(p),'busy',coalesce((select jsonb_agg(jsonb_build_array(starts_at,ends_at)) from dateloom.busy_intervals where page_id=p.id),'[]'::jsonb),
   'reserved',coalesce((select jsonb_agg(jsonb_build_array(starts_at,ends_at)) from dateloom.bookings where page_id=p.id and status in ('pending','confirmed')),'[]'::jsonb));
 end if;
 if action = 'receipt' then
  select x.* into b from dateloom.bookings x join dateloom.pages y on y.id=x.page_id where y.slug=payload->>'slug' and x.request_id=payload->>'requestId';
  if not found then raise exception 'NOT_FOUND'; end if;
  return to_jsonb(b);
 end if;
 if action = 'reserve' then
  select * into p from dateloom.pages where slug=payload->>'slug' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into old from dateloom.bookings where page_id=p.id and request_id=payload->>'requestId';
  if found then
   if old.type_id <> payload->>'typeId' or old.starts_at <> (payload->>'start')::timestamptz or old.guest_name <> payload->>'name' or old.guest_email <> payload->>'email' or old.answers <> payload->'answers' then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
   return to_jsonb(old);
  end if;
  if not p.published then raise exception 'NOT_FOUND'; end if;
  if p.busy_updated_at < now()-interval '10 minutes' or p.busy_updated_at is null then raise exception 'AVAILABILITY_STALE'; end if;
  if p.revision is distinct from (payload->>'revision')::bigint then raise exception 'REVISION_CONFLICT'; end if;
  v_start := (payload->>'start')::timestamptz;
  v_end := (payload->>'end')::timestamptz;
  v_before := make_interval(mins => (p.config->>'bufferBefore')::integer);
  v_after := make_interval(mins => (p.config->>'bufferAfter')::integer);
  if v_start < now()+make_interval(mins => (p.config->>'minNotice')::integer) or v_end <= v_start then raise exception 'SLOT_UNAVAILABLE'; end if;
  if exists(select 1 from dateloom.busy_intervals where page_id=p.id and starts_at < v_end+v_after and ends_at > v_start-v_before)
   or exists(select 1 from dateloom.bookings where page_id=p.id and status in ('pending','confirmed') and starts_at < v_end+v_after and ends_at > v_start-v_before) then raise exception 'SLOT_UNAVAILABLE'; end if;
  -- Working-hours/DST/guest validation happens in the trusted server mirror;
  -- revision binds that computation to the exact locked configuration here.
  insert into dateloom.bookings(page_id,request_id,type_id,starts_at,ends_at,blocked_start,blocked_end,guest_name,guest_email,answers,meeting_url)
   values(p.id,payload->>'requestId',payload->>'typeId',v_start,v_end,v_start-v_before,v_end+v_after,payload->>'name',payload->>'email',payload->'answers',payload->>'meetingUrl') returning * into b;
  return to_jsonb(b);
 end if;
 raise exception 'UNKNOWN_ACTION';
end;
$$;
revoke all on function public.dateloom_gateway(text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.dateloom_gateway(text,uuid,jsonb) to service_role;
