-- Dollar spend budget per user. Lets a guest get full Pro access but be hard-
-- stopped at a total $ cap across all SERVER-side paid APIs (Google Places /
-- Directions / Anthropic). NULL budget = no cap (normal tier quotas apply).

ALTER TABLE user_quota
  ADD COLUMN IF NOT EXISTS spend_cents  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS budget_cents INTEGER;   -- NULL = no budget cap

-- Atomic meter: if a budget is set and spend+cost would exceed it, reject and
-- do NOT charge. Otherwise add the cost and allow. Always accumulates spend so
-- you can see how much a user has used.
CREATE OR REPLACE FUNCTION public.try_spend(p_user UUID, p_cents INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_budget INTEGER;
  v_spend  INTEGER;
  v_cost   INTEGER := GREATEST(COALESCE(p_cents, 0), 0);
BEGIN
  SELECT budget_cents, spend_cents INTO v_budget, v_spend
    FROM user_quota WHERE user_id = p_user;

  IF NOT FOUND THEN
    INSERT INTO user_quota (user_id, spend_cents) VALUES (p_user, v_cost)
      ON CONFLICT (user_id) DO UPDATE SET spend_cents = user_quota.spend_cents + v_cost;
    RETURN TRUE;
  END IF;

  IF v_budget IS NOT NULL AND v_spend + v_cost > v_budget THEN
    RETURN FALSE;  -- over budget: block, don't charge
  END IF;

  UPDATE user_quota SET spend_cents = spend_cents + v_cost, updated_at = now()
    WHERE user_id = p_user;
  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.try_spend(UUID, INTEGER) TO authenticated;
