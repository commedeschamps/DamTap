ALTER TABLE reservations ADD COLUMN status varchar(20) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE reservations ADD COLUMN cancelled_at timestamp with time zone;
ALTER TABLE reservations ADD COLUMN picked_up_at timestamp with time zone;
ALTER TABLE reservations ADD CONSTRAINT reservations_status
    CHECK (status IN ('ACTIVE', 'CANCELLED', 'PICKED_UP'));
ALTER TABLE reservations ADD CONSTRAINT reservations_status_timestamps
    CHECK (
        (status = 'ACTIVE' AND cancelled_at IS NULL AND picked_up_at IS NULL)
        OR (status = 'CANCELLED' AND cancelled_at IS NOT NULL AND picked_up_at IS NULL)
        OR (status = 'PICKED_UP' AND picked_up_at IS NOT NULL AND cancelled_at IS NULL)
    );
