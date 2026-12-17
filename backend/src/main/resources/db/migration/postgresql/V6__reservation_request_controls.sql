ALTER TABLE reservations ADD COLUMN idempotency_key varchar(64);
ALTER TABLE reservations ADD COLUMN expected_unit_price integer;

ALTER TABLE reservations
    ADD CONSTRAINT reservations_customer_idempotency_key
        UNIQUE (customer_id, idempotency_key),
    ADD CONSTRAINT reservations_key_requires_customer
        CHECK (idempotency_key IS NULL OR customer_id IS NOT NULL),
    ADD CONSTRAINT reservations_expected_unit_price
        CHECK (expected_unit_price IS NULL OR expected_unit_price = unit_price);

CREATE INDEX reservations_customer_history ON reservations (customer_id, created_at DESC, id DESC);
