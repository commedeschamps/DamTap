\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'damtap_load_test' OR NOT EXISTS (
      SELECT FROM flyway_schema_history WHERE version = '8' AND success
  ) THEN
    RAISE EXCEPTION 'Use a fresh, migrated damtap_load_test database';
  END IF;
  IF EXISTS (SELECT FROM offers) OR EXISTS (SELECT FROM reservations) THEN
    RAISE EXCEPTION 'Load fixture requires an empty database';
  END IF;
END $$;

-- Expired history plus 2,000 active listings. Half of the active set has variable prices.
INSERT INTO offers (
    id, title, venue, category, district, address, image, distance_km,
    price, old_price, pickup_starts_at, ends_at, pickup_instructions, quantity_left,
    created_at, initial_marketplace_price, minimum_price, initial_quantity
)
SELECT 'hardening-load-' || lpad(i::text, 5, '0'),
    'Load sample ' || i, 'Load fixture',
    (ARRAY['ready', 'bakery', 'fruits', 'dairy', 'meat', 'groceries', 'drinks'])[1 + i % 7],
    'District ' || (i % 12), 'Fixture street', '/images/food/chocolate-croissant.webp',
    (i % 100)::double precision / 10, 800, 1600,
    now() - CASE WHEN i <= 2000 THEN interval '90 minutes' ELSE interval '1 day' END,
    now() + CASE WHEN i <= 2000 THEN interval '30 minutes' ELSE interval '-1 hour' END,
    'Fixture pickup', 10, now() - interval '2 days', 800,
    CASE WHEN i <= 1000 THEN 800 ELSE 500 END, 10
FROM generate_series(1, 20000) AS rows(i);
ANALYZE offers;
