CREATE TABLE offer_photos (
    id uuid PRIMARY KEY,
    restaurant_id uuid NOT NULL REFERENCES restaurants(id),
    created_at timestamp with time zone NOT NULL,
    ready boolean NOT NULL
);

CREATE INDEX offer_photos_cleanup ON offer_photos (created_at, id);
CREATE INDEX offers_photo_reference ON offers (image);
