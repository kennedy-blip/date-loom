-- Separate transaction from reservation: rejected/failed attempts must still
-- consume their admission quota. One bounded-size counter per existing page.
create table dateloom.request_buckets (
 page_id uuid primary key references dateloom.pages(id) on delete cascade,
 bucket timestamptz not null,
 total integer not null check (total between 1 and 121)
);
alter table dateloom.request_buckets enable row level security;
revoke all on dateloom.request_buckets from public, anon, authenticated;
grant select, insert, update on dateloom.request_buckets to service_role;
create function public.dateloom_admit(page_slug text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
 page uuid;
 attempts integer;
 current_bucket timestamptz := pg_catalog.date_trunc('minute', now());
begin
 select id into page from dateloom.pages where slug=page_slug;
 if not found then return false; end if;
 insert into dateloom.request_buckets(page_id,bucket,total) values(page,current_bucket,1)
 on conflict(page_id) do update set bucket=excluded.bucket,
  total=case when dateloom.request_buckets.bucket=excluded.bucket then least(dateloom.request_buckets.total+1,121) else 1 end
 returning total into attempts;
 return attempts <= 120;
end;
$$;
revoke all on function public.dateloom_admit(text) from public, anon, authenticated;
grant execute on function public.dateloom_admit(text) to service_role;
