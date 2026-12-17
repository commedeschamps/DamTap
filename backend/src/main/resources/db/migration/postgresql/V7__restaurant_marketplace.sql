CREATE TABLE restaurants (
    id uuid PRIMARY KEY,
    application_id uuid NOT NULL UNIQUE REFERENCES partner_applications(id),
    name varchar(120) NOT NULL
);

CREATE TABLE restaurant_members (
    id uuid PRIMARY KEY,
    restaurant_id uuid NOT NULL REFERENCES restaurants(id),
    subject varchar(200) NOT NULL,
    role varchar(8) NOT NULL CHECK (role IN ('OWNER', 'STAFF')),
    UNIQUE (restaurant_id, subject)
);
CREATE UNIQUE INDEX restaurant_single_owner ON restaurant_members(restaurant_id) WHERE role = 'OWNER';
CREATE INDEX restaurant_members_subject ON restaurant_members(subject, restaurant_id);

CREATE TABLE restaurant_locations (
    id uuid PRIMARY KEY,
    restaurant_id uuid NOT NULL REFERENCES restaurants(id),
    name varchar(120) NOT NULL,
    district varchar(100) NOT NULL,
    address varchar(240) NOT NULL,
    latitude double precision,
    longitude double precision,
    UNIQUE (restaurant_id, id),
    CHECK ((latitude IS NULL AND longitude IS NULL) OR
        (latitude IS NOT NULL AND longitude IS NOT NULL
         AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);

CREATE TABLE location_hours (
    location_id uuid NOT NULL REFERENCES restaurant_locations(id),
    day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    opens_at time NOT NULL,
    closes_at time NOT NULL,
    PRIMARY KEY (location_id, day_of_week),
    CHECK (opens_at < closes_at)
);

ALTER TABLE offers ADD COLUMN restaurant_id uuid;
ALTER TABLE offers ADD COLUMN location_id uuid;
ALTER TABLE offers ADD COLUMN publication_state varchar(12);
ALTER TABLE offers ADD COLUMN pricing_mode varchar(10);
ALTER TABLE offers ADD CONSTRAINT offers_restaurant_location
    FOREIGN KEY (restaurant_id, location_id) REFERENCES restaurant_locations(restaurant_id, id);
ALTER TABLE offers ADD CONSTRAINT offers_publication_owner CHECK (
    (restaurant_id IS NULL AND location_id IS NULL AND publication_state IS NULL AND pricing_mode IS NULL) OR
    (restaurant_id IS NOT NULL AND location_id IS NOT NULL AND publication_state IS NOT NULL
     AND pricing_mode IS NOT NULL AND publication_state IN ('DRAFT', 'PUBLISHED', 'WITHDRAWN')
     AND pricing_mode IN ('STATIC', 'DYNAMIC'))
);
CREATE INDEX offers_restaurant_history ON offers(restaurant_id, created_at DESC, id DESC);
CREATE INDEX reservations_offer_history ON reservations(offer_id, created_at DESC, id DESC);
