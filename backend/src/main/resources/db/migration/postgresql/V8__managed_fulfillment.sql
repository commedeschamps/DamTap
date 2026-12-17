ALTER TABLE reservations ADD COLUMN pickup_code_hash varchar(64);
ALTER TABLE reservations ADD COLUMN no_show_at timestamp with time zone;

ALTER TABLE reservations DROP CONSTRAINT reservations_status;
ALTER TABLE reservations DROP CONSTRAINT reservations_status_timestamps;
ALTER TABLE reservations ADD CONSTRAINT reservations_status CHECK (
    status IN ('ACTIVE', 'CANCELLED', 'PICKED_UP', 'NO_SHOW')
);
ALTER TABLE reservations ADD CONSTRAINT reservations_status_timestamps CHECK (
    (status = 'ACTIVE' AND cancelled_at IS NULL AND picked_up_at IS NULL AND no_show_at IS NULL)
    OR (status = 'CANCELLED' AND cancelled_at IS NOT NULL AND picked_up_at IS NULL AND no_show_at IS NULL)
    OR (status = 'PICKED_UP' AND picked_up_at IS NOT NULL AND cancelled_at IS NULL AND no_show_at IS NULL)
    OR (status = 'NO_SHOW' AND no_show_at IS NOT NULL AND cancelled_at IS NULL AND picked_up_at IS NULL)
);
ALTER TABLE reservations ADD CONSTRAINT reservations_pickup_code CHECK (
    pickup_code_hash IS NULL OR (status = 'ACTIVE' AND length(pickup_code_hash) = 64)
);
