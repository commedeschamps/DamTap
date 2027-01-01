-- On rollout schedule reminders and expiry for existing live reservations.
-- Past bookings and confirmations are historical and do not generate a burst of notices.
INSERT INTO customer_outbox(event_key, event_type, reservation_id, occurred_at, available_at)
SELECT kind || '/' || r.id, kind, r.id, r.created_at,
       CASE WHEN kind = 'EXPIRED' THEN o.ends_at
            ELSE greatest(r.created_at, o.pickup_starts_at) END
FROM reservations r
JOIN offers o ON o.id = r.offer_id
JOIN platform_accounts a ON a.subject = r.customer_id
CROSS JOIN (VALUES ('PICKUP_REMINDER'), ('EXPIRED')) events(kind)
WHERE r.status = 'ACTIVE' AND o.ends_at > CURRENT_TIMESTAMP
ON CONFLICT (event_key) DO NOTHING;
