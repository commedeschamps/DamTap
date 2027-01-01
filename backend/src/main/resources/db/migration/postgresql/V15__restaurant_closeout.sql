ALTER TABLE offers ADD COLUMN published_at timestamp with time zone;
ALTER TABLE offers ADD COLUMN allocated_portions integer;
ALTER TABLE offers ADD COLUMN published_pricing_mode varchar(10);
ALTER TABLE offers ADD CONSTRAINT offer_publication_snapshot CHECK (
    (published_at IS NULL AND allocated_portions IS NULL AND published_pricing_mode IS NULL)
    OR (published_at IS NOT NULL AND allocated_portions IS NOT NULL
        AND allocated_portions BETWEEN 1 AND 10000 AND published_pricing_mode IS NOT NULL
        AND published_pricing_mode IN ('STATIC', 'DYNAMIC'))
);

CREATE INDEX offers_pickup_day ON offers (restaurant_id, pickup_starts_at);
CREATE INDEX offers_publication_day ON offers (restaurant_id, published_at);

CREATE TABLE offer_stock_movements (
    id uuid PRIMARY KEY,
    offer_id varchar(36) NOT NULL REFERENCES offers(id),
    delta integer NOT NULL CHECK (delta <> 0 AND delta BETWEEN -10000 AND 10000),
    actor varchar(200) NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    reason varchar(200)
);

CREATE INDEX offer_stock_movements_by_offer ON offer_stock_movements (offer_id, recorded_at);

CREATE TABLE offer_reconciliations (
    id uuid PRIMARY KEY,
    offer_id varchar(36) NOT NULL REFERENCES offers(id),
    revision integer NOT NULL CHECK (revision > 0),
    remaining integer NOT NULL CHECK (remaining BETWEEN 0 AND 10000),
    donated integer NOT NULL CHECK (donated BETWEEN 0 AND 10000),
    discarded integer NOT NULL CHECK (discarded BETWEEN 0 AND 10000),
    other integer NOT NULL CHECK (other BETWEEN 0 AND 10000),
    waste_grams integer CHECK (waste_grams BETWEEN 0 AND 10000000 AND discarded > 0),
    other_note varchar(200),
    reason varchar(200),
    actor varchar(200) NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    UNIQUE (offer_id, revision),
    CHECK (other = 0 OR (other_note IS NOT NULL AND length(trim(other_note)) > 0)),
    CHECK (revision = 1 OR (reason IS NOT NULL AND length(trim(reason)) > 0))
);

CREATE TABLE restaurant_day_events (
    id uuid PRIMARY KEY,
    restaurant_id uuid NOT NULL REFERENCES restaurants(id),
    trading_day date NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    closed boolean NOT NULL,
    reason varchar(200),
    actor varchar(200) NOT NULL,
    recorded_at timestamp with time zone NOT NULL,
    UNIQUE (restaurant_id, trading_day, revision),
    CHECK (closed OR (reason IS NOT NULL AND length(trim(reason)) > 0))
);
