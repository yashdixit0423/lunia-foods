\set ON_ERROR_STOP on
begin;

create function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ASSERTION FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin2@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'cust2@test.local');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'admin');

-- ── anon ────────────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claim.sub', '', true);

select pg_temp.assert((select count(*) from public.site_settings where key = 'hero') = 1, 'anon reads public settings');
select pg_temp.assert((select count(*) from public.site_settings where key = 'business_draft') = 0, 'anon cannot read unverified business draft');
select pg_temp.assert((select count(*) from public.policy_pages) = 4, 'anon reads draft policy templates');

do $$ begin
  update public.site_settings set value = '{}' where key = 'hero';
  if found then raise exception 'anon updated settings'; end if;
  raise notice 'ok - anon update on settings affects no rows';
end $$;

-- enquiry via RPC works, direct insert does not
select pg_temp.assert(
  public.submit_enquiry(p_name => 'Asha', p_message => 'Do you deliver to Raipur?', p_email => 'asha@example.com', p_phone => null) is not null,
  'anon submits enquiry via RPC');
select pg_temp.assert(
  public.submit_enquiry(p_name => 'Ravi', p_message => 'Is the 1 kg pack available?', p_email => null, p_phone => '+91 98765 43210') is not null,
  'enquiry with +91 phone is normalised and accepted');
do $$ begin
  insert into public.enquiries (name, email, message) values ('x', 'x@example.com', 'hello there');
  raise exception 'anon inserted enquiry directly';
exception when insufficient_privilege then raise notice 'ok - anon cannot insert enquiries directly';
end $$;
select pg_temp.assert((select count(*) from public.enquiries) = 0, 'anon cannot read enquiries');

do $$ begin
  perform public.submit_enquiry(p_name => 'Bad', p_message => 'hello there', p_email => 'not-an-email', p_phone => null);
  raise exception 'invalid email accepted';
exception when check_violation then raise notice 'ok - invalid email rejected';
end $$;
do $$ begin
  perform public.submit_enquiry(p_name => 'Bad', p_message => 'hello there', p_email => null, p_phone => null);
  raise exception 'enquiry without contact accepted';
exception when check_violation then raise notice 'ok - enquiry needs email or phone';
end $$;

-- per-contact rate limit: 5/hour
do $$ begin
  for i in 1..4 loop perform public.submit_enquiry(p_name => 'Asha', p_message => 'Message number ' || i, p_email => 'asha@example.com', p_phone => null); end loop;
  begin
    perform public.submit_enquiry(p_name => 'Asha', p_message => 'One too many', p_email => 'asha@example.com', p_phone => null);
    raise exception 'rate limit not enforced';
  exception when raise_exception then
    if sqlerrm <> 'rate_limited' then raise; end if;
    raise notice 'ok - sixth enquiry within an hour is rate limited';
  end;
end $$;

-- newsletter
select pg_temp.assert(public.subscribe_newsletter('Reader@Example.com', 'I agree') = 'subscribed', 'newsletter subscribe');
select pg_temp.assert(public.subscribe_newsletter('reader@example.com', 'I agree') = 'already_subscribed', 'duplicate (case-insensitive) is detected');
do $$ begin
  perform public.subscribe_newsletter('x@example.com', '');
  raise exception 'subscribed without consent';
exception when raise_exception then raise notice 'ok - consent text required';
end $$;
select pg_temp.assert((select count(*) from public.newsletter_subscriptions) = 0, 'anon cannot read subscriber list');
reset role;

-- ── customer ────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select pg_temp.assert((select count(*) from public.enquiries) = 0, 'customer cannot read enquiries');
select pg_temp.assert((select count(*) from public.site_settings where key = 'business_draft') = 0, 'customer cannot read business draft');
do $$ begin
  update public.policy_pages set status = 'published';
  if found then raise exception 'customer published policies'; end if;
  raise notice 'ok - customer cannot change policies';
end $$;
reset role;

-- ── admin ───────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select pg_temp.assert((select count(*) from public.enquiries where created_at = now()) = 6, 'admin reads all enquiries (2 + 4; the rate-limited one was not stored)');
select pg_temp.assert((select phone from public.enquiries where name = 'Ravi' and created_at = now()) = '9876543210', 'phone stored as 10 digits');
select pg_temp.assert((select count(*) from public.site_settings where key = 'business_draft') = 1, 'admin reads business draft');
update public.policy_pages set status = 'published' where slug = 'privacy';
select pg_temp.assert((select status from public.policy_pages where slug = 'privacy') = 'published', 'admin publishes a policy');
reset role;

rollback;
