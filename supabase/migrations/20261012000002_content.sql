-- 0002 content: site settings, enquiries, newsletter, policy pages, recipes.
-- Writes from the public go only through rate-limited security-definer RPCs.

-- ── Site settings ───────────────────────────────────────────────────
create table public.site_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_.]*$'),
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger site_settings_set_updated_at
  before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;

create policy "public settings are readable by anyone"
  on public.site_settings for select
  to anon, authenticated
  using (is_public or public.is_staff());

create policy "admins manage settings"
  on public.site_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Defaults. Copy comes from PLAN.md §3.7; nothing here states an unverified fact.
insert into public.site_settings (key, is_public, description, value) values
  ('announcement', true, 'Top strip', jsonb_build_object(
    'enabled', true,
    'text', 'Introducing Bhoramdev Chakki Fresh Atta — a Lunia Foods product',
    'href', '/our-story')),
  ('hero', true, 'Homepage hero', jsonb_build_object(
    'eyebrow', 'Rooted in Indian food traditions',
    'headline', 'Everyday goodness. Rooted in tradition.',
    'body', 'Kitchen staples for the way India cooks — chosen with care, packed with clear information, and easy to order.',
    'primary_cta', jsonb_build_object('label', 'Explore Our Products', 'href', '/shop'),
    'secondary_cta', jsonb_build_object('label', 'Our Story', 'href', '/our-story'),
    'featured_note', 'Featuring Bhoramdev Chakki Fresh Atta — a Lunia Foods product',
    'featured_href', '/product/bhoramdev-chakki-fresh-atta')),
  ('trust', true, 'Trust strip — substantiable statements only', jsonb_build_object(
    'items', jsonb_build_array(
      jsonb_build_object('icon', 'label', 'title', 'Clear product information', 'body', 'What''s in the pack, stated plainly.'),
      jsonb_build_object('icon', 'bag', 'title', 'Order online', 'body', 'Browse, choose your pack size, check out.'),
      jsonb_build_object('icon', 'chat', 'title', 'Real people to help', 'body', 'Questions answered by our own team.')))),
  ('story', true, 'Our story section', jsonb_build_object(
    'eyebrow', 'Our story',
    'headline', 'Tradition in spirit. Thoughtful in every detail.',
    'body', jsonb_build_array(
      'Lunia Foods is a family of everyday food essentials — atta first, with more of the pantry to follow.',
      'We care about the things you can check: how a product is described, what the pack says, and how easy it is to get help when you need it.'),
    -- Facility gate photo stays off until the owner confirms it is unedited (BUSINESS_INFO #19).
    'show_gate_photo', false)),
  ('promise', true, 'Three pillars', jsonb_build_object(
    'items', jsonb_build_array(
      jsonb_build_object('title', 'Product transparency', 'body', 'Pack sizes, prices and details shown as they are — nothing implied that we can''t stand behind.'),
      jsonb_build_object('title', 'Thoughtful food essentials', 'body', 'A focused range of staples for daily cooking, added to only when we''re ready.'),
      jsonb_build_object('title', 'Customer-first experience', 'body', 'Straightforward ordering, honest updates, and a real person when you need one.')))),
  ('whatsapp', true, 'WhatsApp — hidden everywhere while phone is empty', jsonb_build_object(
    'phone', '',
    'default_message', 'Hello Lunia Foods, I have a question.',
    'banner_heading', 'Need a little help choosing?',
    'banner_body', 'We''re here to help.',
    'floating_enabled', true)),
  ('newsletter', true, 'Newsletter block', jsonb_build_object(
    'enabled', true,
    'heading', 'Recipes and news from our kitchen',
    'body', 'Occasional emails about new products and everyday cooking. No spam.',
    'consent_text', 'I agree to receive occasional emails from Lunia Foods. I can unsubscribe at any time.')),
  ('business', true, 'Verified business details shown publicly. Empty until confirmed.', jsonb_build_object(
    'legal_name', '', 'address', '', 'fssai', '', 'gstin', '', 'email', '', 'phone', '', 'hours', '')),
  ('socials', true, 'Verified social accounts only', jsonb_build_object('items', jsonb_build_array())),
  -- Admin-only. Copied from packaging artwork; UNVERIFIED. Never rendered publicly.
  ('business_draft', false, 'UNVERIFIED — transcribed from pack artwork, awaiting owner confirmation', jsonb_build_object(
    'legal_name', 'Jayanta Foods Private Limited',
    'address', 'Plot No. A6 & A7, Bhoramdev Industrial Area, Village Harin Chhapra, Tehsil Bodla, District Kabirdham, Chhattisgarh 491995',
    'fssai', '1052009000012? (last digit cropped in artwork)',
    'email', 'carejfpl@gmail.com',
    'website', 'luniafoods.in',
    'source', 'Sooji/Poha/Maida dielines; gate photo shows "JFPL Kawardha"'));

-- ── Enquiries ───────────────────────────────────────────────────────
create type public.enquiry_type as enum ('contact', 'product', 'whatsapp');
create type public.enquiry_status as enum ('new', 'replied', 'closed');

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  type public.enquiry_type not null default 'contact',
  name text not null check (char_length(name) between 1 and 120),
  email extensions.citext check (email is null or (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  message text not null check (char_length(message) between 5 and 4000),
  product_id uuid,
  status public.enquiry_status not null default 'new',
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);

create index enquiries_created_at_idx on public.enquiries (created_at desc);
create index enquiries_email_idx on public.enquiries (email);

create trigger enquiries_set_updated_at
  before update on public.enquiries
  for each row execute function public.set_updated_at();

alter table public.enquiries enable row level security;
revoke insert, update, delete on public.enquiries from anon, authenticated;

create policy "staff read enquiries"
  on public.enquiries for select to authenticated using (public.is_staff());
create policy "staff update enquiries"
  on public.enquiries for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant update (status, admin_notes) on public.enquiries to authenticated;

create or replace function public.submit_enquiry(
  p_name text,
  p_message text,
  p_email text default null,
  p_phone text default null,
  p_type public.enquiry_type default 'contact',
  p_product_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := nullif(trim(p_email), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_id uuid;
begin
  if v_phone is not null and char_length(v_phone) = 12 and left(v_phone, 2) = '91' then
    v_phone := right(v_phone, 10);
  end if;

  -- Rate limits: per contact (5 / hour) and global (60 / 10 min).
  if (select count(*) from public.enquiries e
      where e.created_at > now() - interval '1 hour'
        and ((v_email is not null and e.email = v_email) or (v_phone is not null and e.phone = v_phone))) >= 5
     or (select count(*) from public.enquiries e where e.created_at > now() - interval '10 minutes') >= 60
  then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'Too many messages. Please try again later.';
  end if;

  insert into public.enquiries (type, name, email, phone, message, product_id)
  values (p_type, trim(p_name), v_email, v_phone, trim(p_message), p_product_id)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_enquiry(text, text, text, text, public.enquiry_type, uuid) from public;
grant execute on function public.submit_enquiry(text, text, text, text, public.enquiry_type, uuid) to anon, authenticated;

-- ── Newsletter ──────────────────────────────────────────────────────
create type public.subscription_status as enum ('subscribed', 'unsubscribed');

create table public.newsletter_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (name is null or char_length(name) <= 120),
  consent_text text not null,
  consented_at timestamptz not null default now(),
  status public.subscription_status not null default 'subscribed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger newsletter_set_updated_at
  before update on public.newsletter_subscriptions
  for each row execute function public.set_updated_at();

alter table public.newsletter_subscriptions enable row level security;
revoke insert, update, delete on public.newsletter_subscriptions from anon, authenticated;
create policy "staff read subscriptions"
  on public.newsletter_subscriptions for select to authenticated using (public.is_staff());

-- Returns 'subscribed' | 'already_subscribed' | 'resubscribed'.
create or replace function public.subscribe_newsletter(p_email text, p_consent_text text, p_name text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(trim(p_email));
  v_existing public.subscription_status;
begin
  if coalesce(trim(p_consent_text), '') = '' then
    raise exception 'consent_required' using errcode = 'P0001';
  end if;
  if (select count(*) from public.newsletter_subscriptions s where s.created_at > now() - interval '10 minutes') >= 100 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select status into v_existing from public.newsletter_subscriptions where email = v_email;
  if v_existing = 'subscribed' then
    return 'already_subscribed';
  elsif v_existing = 'unsubscribed' then
    update public.newsletter_subscriptions
      set status = 'subscribed', consent_text = p_consent_text, consented_at = now()
      where email = v_email;
    return 'resubscribed';
  end if;

  insert into public.newsletter_subscriptions (email, name, consent_text)
  values (v_email, nullif(trim(p_name), ''), p_consent_text);
  return 'subscribed';
end;
$$;

revoke all on function public.subscribe_newsletter(text, text, text) from public;
grant execute on function public.subscribe_newsletter(text, text, text) to anon, authenticated;

-- ── Policy pages ────────────────────────────────────────────────────
create type public.page_status as enum ('draft', 'published', 'archived');

create table public.policy_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  summary text,
  body_md text not null default '',
  status public.page_status not null default 'draft',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger policy_pages_set_updated_at
  before update on public.policy_pages
  for each row execute function public.set_updated_at();

alter table public.policy_pages enable row level security;
-- Drafts are readable so the site can show them with a "draft" banner (PLAN §5 Phase 1).
create policy "non-archived policies are readable"
  on public.policy_pages for select to anon, authenticated
  using (status <> 'archived' or public.is_staff());
create policy "admins manage policies"
  on public.policy_pages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Templates only. Bracketed items are decisions the business must make; we do not invent them.
insert into public.policy_pages (slug, title, summary, sort_order, body_md) values
('shipping', 'Shipping policy', 'Where we deliver, how much it costs and how long it takes.', 1,
$md$## Where we deliver
[To be confirmed by Lunia Foods: serviceable states / PIN codes.]

## Shipping charges
[To be confirmed: charges per order or per zone, and any free-shipping threshold.]

## Dispatch and delivery times
[To be confirmed: dispatch time after payment, typical delivery window per region.]

## Tracking your order
Once your order is dispatched we will share a tracking reference. You can also check your order status on the **Track order** page using your order reference and the email or phone number used at checkout.
$md$),
('returns-and-refunds', 'Returns & refunds', 'What to do if something isn''t right with your order.', 2,
$md$## If something is wrong with your order
[To be confirmed by Lunia Foods: eligible reasons (damaged, wrong item, expired), the reporting window, and the evidence needed.]

## Refunds
[To be confirmed: refund method, timelines, and who bears return shipping.]

## Cancellations
[To be confirmed: whether and until when an order can be cancelled.]

## How to reach us
Use the **Contact** page and include your order reference.
$md$),
('privacy', 'Privacy policy', 'What information we collect and how we use it.', 3,
$md$## What we collect
- **Order details:** name, email, phone number, delivery and billing address, and the items you order.
- **Account details** (if you create an account): email address and the details you add to your profile.
- **Messages:** what you send us through the contact form or WhatsApp.
- **Newsletter:** your email address and the consent you gave, if you subscribe.

## Payments
Online payments are processed by Razorpay. We do not receive or store your card, UPI or bank credentials.

## How we use it
To process and deliver orders, respond to you, send emails you have agreed to receive, and meet legal obligations.

## Analytics and cookies
Non-essential analytics cookies are used only if you accept them.

## Your choices
You can ask us to access, correct or delete your information through the **Contact** page. [Retention periods and grievance officer details to be confirmed by Lunia Foods and reviewed by its legal adviser.]
$md$),
('terms', 'Terms of use', 'The terms that apply when you use this site and place an order.', 4,
$md$## About these terms
[Draft to be provided by Lunia Foods' legal adviser, including the legal entity operating this store, governing law and dispute resolution.]

## Prices and availability
Prices and availability are shown on each product page and are confirmed at checkout. The amount you pay is calculated by our system at the time of your order.

## Orders
An order is confirmed only after payment is received and verified (or, where cash on delivery is offered, after we accept the order).
$md$);

-- ── Recipes ─────────────────────────────────────────────────────────
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  summary text,
  image_path text,
  image_alt text,
  prep_minutes int check (prep_minutes is null or prep_minutes >= 0),
  cook_minutes int check (cook_minutes is null or cook_minutes >= 0),
  servings int check (servings is null or servings > 0),
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  related_product_ids uuid[] not null default '{}',
  status public.page_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

alter table public.recipes enable row level security;
create policy "published recipes are readable"
  on public.recipes for select to anon, authenticated
  using (status = 'published' or public.is_staff());
create policy "admins manage recipes"
  on public.recipes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
