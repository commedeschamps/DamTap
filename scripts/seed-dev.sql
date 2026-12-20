-- Run through make dev-seed after Flyway. Partner analytics reads these reservations.
BEGIN;

DO $$
BEGIN
    IF inet_server_addr() IS NOT NULL
        OR current_database() IN ('damtap_refactor_test', 'damtap_load_test') THEN
        RAISE EXCEPTION 'Development fixtures require the local Compose database';
    END IF;
    IF to_regclass('public.flyway_schema_history') IS NULL THEN
        RAISE EXCEPTION 'Start make dev and wait for Flyway before loading fixtures';
    END IF;
    IF NOT EXISTS (SELECT FROM flyway_schema_history WHERE version = '9' AND success) THEN
        RAISE EXCEPTION 'Start make dev and wait for Flyway before loading fixtures';
    END IF;
END $$;

-- Serialize parallel invocations and use the first seeded application as a marker.
SELECT pg_advisory_xact_lock(170717);
SELECT EXISTS (
    SELECT FROM partner_applications WHERE id = md5('damtap-local-bakery-application')::uuid
) AS already_seeded \gset
\if :already_seeded
    \echo 'Development fixtures already loaded.'
\else

CREATE TEMP TABLE demo_venues ON COMMIT DROP AS
SELECT fixture.*,
    md5('damtap-local-' || slug || '-application')::uuid AS application_id,
    md5('damtap-local-' || slug || '-restaurant')::uuid AS restaurant_id,
    md5('damtap-local-' || slug || '-location')::uuid AS location_id,
    slug || '@damtap.example' AS email
FROM (VALUES
    ('bakery', 'Демо-пекарня', 'Есиль', 'Демо-адрес, 1',
     'Набор круассанов', '/images/food/chocolate-croissant.webp', 1200, 2600),
    ('ready', 'Демо-кафе', 'Алматы', 'Демо-адрес, 2',
     'Салат с киноа', '/images/food/vegetable-quinoa-salad.webp', 1500, 3200)
) AS fixture(slug, venue, district, address, title, image, price, old_price);

INSERT INTO partner_applications (id, venue, email, created_at, email_key, applicant_id)
SELECT application_id, venue, email, now() - interval '8 days', email,
    'damtap-local-applicant-' || slug
FROM demo_venues;

INSERT INTO restaurants (id, application_id, name)
SELECT restaurant_id, application_id, venue FROM demo_venues;

INSERT INTO restaurant_members (id, restaurant_id, subject, role)
SELECT md5('damtap-local-' || slug || '-owner')::uuid, restaurant_id, :'owner_subject', 'OWNER'
FROM demo_venues;

INSERT INTO restaurant_locations (id, restaurant_id, name, district, address)
SELECT location_id, restaurant_id, venue, district, address FROM demo_venues;

INSERT INTO location_hours (location_id, day_of_week, opens_at, closes_at)
SELECT location_id, day, time '09:00', time '21:00'
FROM demo_venues CROSS JOIN generate_series(1, 7) AS days(day);

INSERT INTO offers (
    id, title, venue, category, district, address, image, distance_km, price, old_price,
    pickup_starts_at, ends_at, pickup_instructions, quantity_left, created_at,
    initial_marketplace_price, minimum_price, initial_quantity,
    restaurant_id, location_id, publication_state, pricing_mode
)
SELECT 'damtap-local-' || slug || '-' || sample.kind, title, venue, slug, district, address,
    image, 0, price, old_price,
    (pickup_date + time '17:00') AT TIME ZONE 'Asia/Almaty',
    (pickup_date + time '20:00') AT TIME ZONE 'Asia/Almaty',
    'Покажите код получения.', sample.stock, now() + sample.created,
    price, price, 8, restaurant_id, location_id, 'PUBLISHED', 'STATIC'
FROM demo_venues CROSS JOIN (VALUES
    ('current', 1, 7, interval '-2 hours'),
    ('past', -2, 4, interval '-5 days')
) AS sample(kind, pickup_day, stock, created)
CROSS JOIN LATERAL (
    SELECT (now() AT TIME ZONE 'Asia/Almaty')::date + sample.pickup_day AS pickup_date
) AS pickup;

INSERT INTO offer_allergens (offer_id, allergen_order, allergen)
VALUES ('damtap-local-bakery-current', 0, 'Глютен'), ('damtap-local-bakery-past', 0, 'Глютен');

INSERT INTO reservations (
    id, offer_id, customer_id, quantity, unit_price, expected_unit_price, created_at,
    status, cancelled_at, picked_up_at, no_show_at
)
SELECT md5('damtap-local-' || slug || '-reservation-' || booking.label)::uuid,
    'damtap-local-' || slug || '-' || booking.kind,
    'damtap-local-customer', booking.quantity, price, price, now() + booking.created,
    booking.status,
    CASE WHEN booking.status = 'CANCELLED' THEN now() - interval '3 days' END,
    CASE WHEN booking.status = 'PICKED_UP'
        THEN ((now() AT TIME ZONE 'Asia/Almaty')::date - 2 + time '18:00')
            AT TIME ZONE 'Asia/Almaty'
    END,
    CASE WHEN booking.status = 'NO_SHOW' THEN now() - interval '1 day' END
FROM demo_venues CROSS JOIN (VALUES
    ('active', 'current', 1, interval '-30 minutes', 'ACTIVE'),
    ('expired', 'past', 1, interval '-3 days', 'ACTIVE'),
    ('cancelled', 'past', 1, interval '-4 days', 'CANCELLED'),
    ('collected', 'past', 2, interval '-4 days', 'PICKED_UP'),
    ('missed', 'past', 1, interval '-3 days', 'NO_SHOW')
) AS booking(label, kind, quantity, created, status);

\endif
COMMIT;
