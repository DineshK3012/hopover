-- Synthetic test travellers for local development only. Never real people, never real numbers.
-- Sign in with +91 90000 0000N and code 123456 (see [auth.sms.test_otp] in supabase/config.toml).
set search_path = public, extensions;

with people (n, first_name, birth, gender, show_me, intents, headline) as (values
  (1, 'Mila',  date '1999-03-01', 'woman', '{man}',   '{dating,networking}', 'Product designer'),
  (2, 'Ryan',  date '1997-07-12', 'man',   '{woman}', '{dating}',            'Founder, travel tech'),
  (3, 'Asha',  date '1994-11-20', 'woman', '{man}',   '{networking}',        'Investor, early stage'),
  (4, 'Kabir', date '1998-05-05', 'man',   '{woman}', '{dating,networking}', 'Engineer')
),
u as (
  -- Auth reads these token columns as text, so they must be '' rather than null.
  insert into auth.users (id, instance_id, aud, role, phone, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token, email_change_token_new,
                          email_change, phone_change, phone_change_token, email_change_token_current, reauthentication_token)
  select ('00000000-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000',
         'authenticated', 'authenticated', '91900000000' || n, now(),
         '{"provider":"phone","providers":["phone"]}', '{}', now(), now(), '', '', '', '', '', '', '', ''
  from people returning id, phone
),
i as (
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'phone', u.phone), 'phone', now(), now(), now()
  from u returning user_id
),
a as (
  insert into core.accounts (id, state, first_name, birth_date, is_selfie_verified, house_rules_version, house_rules_accepted_at)
  select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'active', first_name, birth, true, 1, now() from people
  returning id
)
insert into core.profiles (account_id, intent, first_name, gender, show_me, headline)
select ('00000000-0000-4000-8000-00000000000' || p.n)::uuid, it::core.intent, p.first_name,
       case when it = 'dating' then p.gender::core.gender end,
       case when it = 'dating' then p.show_me::core.gender[] end,
       p.headline
from people p, unnest(p.intents::text[]) it;
