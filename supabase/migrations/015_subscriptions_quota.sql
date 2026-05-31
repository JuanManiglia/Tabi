-- Subscriptions: which tier each user is on. Stripe ids populated when checkout is wired.
CREATE TABLE subscriptions (
  user_id                UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tier                   VARCHAR(20) NOT NULL DEFAULT 'free',
  status                 VARCHAR(20) NOT NULL DEFAULT 'active',
  stripe_customer_id     VARCHAR(255),
  stripe_subscription_id VARCHAR(255),
  current_period_end     TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_tier   CHECK (tier   IN ('free','pro','agency')),
  CONSTRAINT valid_status CHECK (status IN ('active','trialing','past_due','canceled','incomplete'))
);

CREATE INDEX ON subscriptions(tier);
CREATE INDEX ON subscriptions(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- Read your own subscription
CREATE POLICY "subscriptions_select_self" ON subscriptions
  FOR SELECT USING (auth.uid() = user_id);

-- Insert/update gated to self (server actions via service role bypass anyway)
CREATE POLICY "subscriptions_upsert_self" ON subscriptions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Bootstrap a 'free' row when a new user is created
CREATE OR REPLACE FUNCTION public.bootstrap_subscription()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO subscriptions (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_user_created_bootstrap_subscription
  AFTER INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION public.bootstrap_subscription();

-- Backfill existing users
INSERT INTO subscriptions (user_id)
SELECT id FROM users
ON CONFLICT DO NOTHING;

-- Quota: rate-limited counters that reset on a monthly cadence
CREATE TABLE user_quota (
  user_id              UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  maps_calls           INTEGER NOT NULL DEFAULT 0,
  ai_calls             INTEGER NOT NULL DEFAULT 0,
  period_start         DATE    NOT NULL DEFAULT date_trunc('month', CURRENT_DATE)::DATE,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE user_quota ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_quota_select_self" ON user_quota
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "user_quota_upsert_self" ON user_quota
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Bootstrap quota row alongside subscription
CREATE OR REPLACE FUNCTION public.bootstrap_quota()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_quota (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_user_created_bootstrap_quota
  AFTER INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION public.bootstrap_quota();

INSERT INTO user_quota (user_id)
SELECT id FROM users
ON CONFLICT DO NOTHING;

-- Atomic "check + increment" RPC. Resets counters when crossing into a new month.
-- Returns the resulting count after increment; caller compares with the tier limit.
CREATE OR REPLACE FUNCTION public.consume_quota(p_user UUID, p_kind TEXT, p_delta INT DEFAULT 1)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_period_now DATE := date_trunc('month', CURRENT_DATE)::DATE;
  v_count      INT;
BEGIN
  -- Roll the period if we crossed into a new month
  UPDATE user_quota
     SET maps_calls = 0, ai_calls = 0, period_start = v_period_now, updated_at = now()
   WHERE user_id = p_user AND period_start < v_period_now;

  -- Increment the right counter and return the new value
  IF p_kind = 'maps' THEN
    UPDATE user_quota
       SET maps_calls = maps_calls + p_delta, updated_at = now()
     WHERE user_id = p_user
    RETURNING maps_calls INTO v_count;
  ELSIF p_kind = 'ai' THEN
    UPDATE user_quota
       SET ai_calls = ai_calls + p_delta, updated_at = now()
     WHERE user_id = p_user
    RETURNING ai_calls INTO v_count;
  ELSE
    RAISE EXCEPTION 'Unknown quota kind: %', p_kind;
  END IF;

  -- If no row existed yet (shouldn't happen post-bootstrap), create it
  IF v_count IS NULL THEN
    INSERT INTO user_quota (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
    IF p_kind = 'maps' THEN
      UPDATE user_quota SET maps_calls = p_delta WHERE user_id = p_user RETURNING maps_calls INTO v_count;
    ELSE
      UPDATE user_quota SET ai_calls   = p_delta WHERE user_id = p_user RETURNING ai_calls   INTO v_count;
    END IF;
  END IF;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.consume_quota(UUID, TEXT, INT) TO authenticated;
