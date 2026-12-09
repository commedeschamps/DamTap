CREATE TABLE offer_price_history (
    id uuid PRIMARY KEY,
    offer_id varchar(36) NOT NULL REFERENCES offers(id),
    previous_price integer NOT NULL CHECK (previous_price BETWEEN 1 AND 1000000),
    new_price integer NOT NULL CHECK (new_price BETWEEN 1 AND 1000000),
    previous_minimum_price integer NOT NULL CHECK (previous_minimum_price BETWEEN 1 AND previous_price),
    new_minimum_price integer NOT NULL CHECK (new_minimum_price BETWEEN 1 AND new_price),
    strategy varchar(64) NOT NULL,
    reason varchar(200) NOT NULL,
    recorded_at timestamp with time zone NOT NULL
);
CREATE INDEX offer_price_history_offer_recorded
    ON offer_price_history(offer_id, recorded_at DESC, id DESC);
