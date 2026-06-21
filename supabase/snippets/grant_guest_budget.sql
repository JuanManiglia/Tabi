-- Give a user FULL Pro access but hard-cap total SERVER-side paid-API spend.
-- Run in the Supabase SQL editor. Change the email and the budget if needed.
-- budget_cents = 2000  →  $20.00 total (lifetime, no monthly reset).

-- 1) Pro tier (unlocks feature gates: unlimited places/trip, AI features, etc.)
UPDATE subscriptions
   SET tier = 'pro', status = 'active', updated_at = now()
 WHERE user_id = (SELECT id FROM users WHERE email = 'AMIGA@EMAIL.com');

-- 2) Dollar cap on paid API calls (Places / Directions / Anthropic)
UPDATE user_quota
   SET budget_cents = 2000, spend_cents = 0
 WHERE user_id = (SELECT id FROM users WHERE email = 'AMIGA@EMAIL.com');

-- See how much she has spent (and the cap):
SELECT u.email,
       q.spend_cents  AS gastado_centavos,
       q.budget_cents AS tope_centavos
  FROM user_quota q JOIN users u ON u.id = q.user_id
 WHERE u.email = 'AMIGA@EMAIL.com';

-- To raise the cap later:  UPDATE user_quota SET budget_cents = 4000 WHERE ...
-- To remove the cap:       UPDATE user_quota SET budget_cents = NULL WHERE ...
-- To reset what she spent:  UPDATE user_quota SET spend_cents = 0 WHERE ...
