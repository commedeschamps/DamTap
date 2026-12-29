ALTER TABLE partner_applications ADD COLUMN rejected_reason varchar(1000);
ALTER TABLE restaurants ADD COLUMN suspended boolean NOT NULL DEFAULT false;

CREATE TABLE platform_accounts (
    id uuid PRIMARY KEY,
    subject varchar(200) NOT NULL UNIQUE,
    created_at timestamp with time zone NOT NULL,
    suspended boolean NOT NULL DEFAULT false
);
INSERT INTO platform_accounts (id, subject, created_at)
SELECT gen_random_uuid(), subject, min(seen_at)
FROM (
    SELECT customer_id AS subject, created_at AS seen_at FROM reservations
    UNION ALL SELECT applicant_id, created_at FROM partner_applications
    UNION ALL SELECT m.subject, a.created_at FROM restaurant_members m
        JOIN restaurants r ON r.id = m.restaurant_id
        JOIN partner_applications a ON a.id = r.application_id
) identities WHERE subject IS NOT NULL GROUP BY subject;

CREATE TABLE administration_events (
    id uuid PRIMARY KEY,
    actor_id varchar(200) NOT NULL,
    action varchar(40) NOT NULL,
    target_type varchar(24) NOT NULL,
    target_id varchar(200) NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    reason varchar(1000),
    change_summary varchar(80) NOT NULL,
    correlation_id uuid NOT NULL
);
CREATE INDEX administration_events_recent ON administration_events(occurred_at DESC, id DESC);
CREATE INDEX administration_events_target
    ON administration_events(target_type, target_id, occurred_at DESC, id DESC);
CREATE INDEX reservations_admin_period ON reservations(created_at DESC, id DESC);

CREATE TABLE reservation_disputes (
    reservation_id uuid PRIMARY KEY REFERENCES reservations(id),
    status varchar(8) NOT NULL CHECK (status IN ('OPEN', 'RESOLVED'))
);
