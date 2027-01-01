CREATE TABLE IF NOT EXISTS customer_preferences (
    account_id uuid PRIMARY KEY REFERENCES platform_accounts(id),
    language varchar(2) NOT NULL CHECK (language IN ('ru', 'kk', 'en')),
    pickup_reminders boolean NOT NULL,
    new_offer_notifications boolean NOT NULL,
    preferred_categories varchar(120) NOT NULL
);

-- A removed membership remains as a tombstone for delayed imports from other devices.
-- Retain the offer ID even after the offer is no longer publicly accessible.
CREATE TABLE IF NOT EXISTS customer_favorites (
    account_id uuid NOT NULL REFERENCES platform_accounts(id),
    offer_id varchar(36) NOT NULL,
    selected boolean NOT NULL,
    changed_at timestamp with time zone NOT NULL,
    PRIMARY KEY (account_id, offer_id)
);
CREATE INDEX IF NOT EXISTS customer_favorites_selected
    ON customer_favorites(account_id, selected, changed_at DESC, offer_id);
