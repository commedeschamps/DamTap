ALTER TABLE reservations ADD COLUMN paid_amount_kzt integer;
ALTER TABLE reservations ADD COLUMN paid_recorded_at timestamp with time zone;
ALTER TABLE reservations ADD COLUMN payment_revision integer;

ALTER TABLE reservations ADD CONSTRAINT reservation_payment_state CHECK (
    (paid_amount_kzt IS NULL AND paid_recorded_at IS NULL AND payment_revision IS NULL)
    OR (paid_amount_kzt IS NOT NULL AND paid_amount_kzt BETWEEN 0 AND 3000000
        AND paid_recorded_at IS NOT NULL AND payment_revision IS NOT NULL
        AND payment_revision > 0 AND status = 'PICKED_UP')
);

CREATE TABLE reservation_payment_events (
    id uuid PRIMARY KEY,
    reservation_id uuid NOT NULL REFERENCES reservations(id),
    request_id uuid NOT NULL,
    actor varchar(200) NOT NULL,
    amount_kzt integer NOT NULL CHECK (amount_kzt BETWEEN 0 AND 3000000),
    revision integer NOT NULL CHECK (revision > 0),
    reason varchar(200),
    recorded_at timestamp with time zone NOT NULL,
    UNIQUE (reservation_id, request_id),
    UNIQUE (reservation_id, revision),
    CHECK (revision = 1 OR (reason IS NOT NULL AND length(trim(reason)) > 0))
);
