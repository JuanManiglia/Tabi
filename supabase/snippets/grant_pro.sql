-- Grant a user the Pro tier (unlimited places-per-trip, AI, directions…).
-- One-off admin helper — run from the Supabase SQL editor. Account-specific
-- data, not a schema migration. Change the email below.

UPDATE subscriptions
   SET tier = 'pro', status = 'active', updated_at = now()
 WHERE user_id = (SELECT id FROM users WHERE email = 'jamr1989@gmail.com');

-- Verify:
SELECT u.email, s.tier, s.status
  FROM subscriptions s JOIN users u ON u.id = s.user_id
 WHERE u.email = 'jamr1989@gmail.com';

-- To revert to Free later:
-- UPDATE subscriptions SET tier='free', status='active', updated_at=now()
--  WHERE user_id = (SELECT id FROM users WHERE email = 'jamr1989@gmail.com');
