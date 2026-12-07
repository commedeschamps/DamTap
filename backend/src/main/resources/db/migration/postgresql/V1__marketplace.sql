-- Fresh PostgreSQL schema only. Never baseline a legacy database automatically.
CREATE TABLE offers (
    id varchar(36) PRIMARY KEY,
    title varchar(160) NOT NULL,
    venue varchar(120) NOT NULL,
    category varchar(20) NOT NULL,
    district varchar(100) NOT NULL,
    address varchar(240) NOT NULL,
    image varchar(255) NOT NULL,
    distance_km double precision NOT NULL CHECK (distance_km BETWEEN 0 AND 1000),
    price integer NOT NULL CHECK (price BETWEEN 1 AND 1000000),
    old_price integer NOT NULL CHECK (old_price >= price AND old_price <= 1000000),
    ends_at timestamp with time zone NOT NULL,
    pickup_starts_at timestamp with time zone NOT NULL,
    pickup_instructions varchar(1000) NOT NULL,
    quantity_left integer NOT NULL CHECK (quantity_left BETWEEN 0 AND 10000),
    created_at timestamp with time zone NOT NULL,
    CONSTRAINT offers_pickup_window CHECK (pickup_starts_at < ends_at),
    CONSTRAINT offers_category CHECK (category IN ('ready','bakery','fruits','dairy','meat','groceries','drinks'))
);
CREATE TABLE offer_allergens (
    offer_id varchar(36) NOT NULL REFERENCES offers(id),
    allergen_order integer NOT NULL CHECK (allergen_order >= 0),
    allergen varchar(80) NOT NULL,
    PRIMARY KEY (offer_id, allergen_order)
);
CREATE TABLE reservations (
    id uuid PRIMARY KEY,
    offer_id varchar(36) NOT NULL REFERENCES offers(id),
    customer_id varchar(200), -- nullable only for explicitly imported legacy anonymous records
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 3),
    unit_price integer NOT NULL CHECK (unit_price BETWEEN 1 AND 1000000),
    created_at timestamp with time zone NOT NULL
);
CREATE TABLE partner_applications (
    id uuid PRIMARY KEY,
    venue varchar(100) NOT NULL,
    email varchar(254) NOT NULL,
    created_at timestamp with time zone NOT NULL,
    email_key varchar(254) UNIQUE,
    applicant_id varchar(200) UNIQUE
);
CREATE INDEX offers_active_expiry ON offers(ends_at, id) WHERE quantity_left > 0;
CREATE INDEX offers_active_category_price ON offers(category, price, id) WHERE quantity_left > 0;
CREATE INDEX reservations_offer_customer ON reservations(offer_id, customer_id);
CREATE INDEX partner_applications_created ON partner_applications(created_at DESC, id DESC);
CREATE INDEX partner_applications_email ON partner_applications(lower(email));
