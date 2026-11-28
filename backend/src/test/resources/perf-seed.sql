-- Performance dataset from TEST.md: 1,000 items, 90 days of usage and 10,000 movements.
-- Run against a scratch database, never production:
--   docker compose exec -T db psql -U smartstock -d smartstock < backend/src/test/resources/perf-seed.sql
-- Then time item search, reorder suggestions, the dashboard and a stock movement POST.

DO $$
DECLARE
  item_id BIGINT;
  perf_user_id BIGINT;
  i INT;
  d INT;
  qty NUMERIC(12,3);
  running NUMERIC(12,3);
BEGIN
  -- Movements need a user row; this account cannot log in (no valid password).
  SELECT id INTO perf_user_id FROM users WHERE email = 'perf@smartstock.local';
  IF perf_user_id IS NULL THEN
    INSERT INTO users (name, email, password_hash, role, active)
    VALUES ('Perf Load', 'perf@smartstock.local', 'x', 'STAFF', false)
    RETURNING id INTO perf_user_id;
  END IF;

  FOR i IN 1..1000 LOOP
    INSERT INTO items (sku, name_en, name_ms, unit, perishable, quantity,
                       safety_stock, review_days, active)
    VALUES (format('PERF-%04s', i), format('Perf item %s', i), format('Barang perf %s', i),
            'kg', false, 0, 5, 7, true)
    RETURNING id INTO item_id;

    -- 90 days of usage history, one row per day.
    FOR d IN 1..90 LOOP
      qty := 1 + ((i + d) % 5);
      INSERT INTO daily_usage (item_id, usage_date, usage_qty, weekday)
      VALUES (item_id,
              CURRENT_DATE - (91 - d),
              qty,
              EXTRACT(ISODOW FROM CURRENT_DATE - (91 - d))::smallint);
    END LOOP;

    -- 10 received movements per item with a consistent quantity_after.
    running := 0;
    FOR d IN 1..10 LOOP
      running := running + 5;
      INSERT INTO stock_movements (item_id, type, quantity, quantity_after, user_id, created_at)
      VALUES (item_id, 'IN', 5, running, perf_user_id,
              now() - make_interval(days => 11 - d));
    END LOOP;
    UPDATE items SET quantity = running WHERE id = item_id;
  END LOOP;
END $$;

ANALYZE items;
ANALYZE daily_usage;
ANALYZE stock_movements;
