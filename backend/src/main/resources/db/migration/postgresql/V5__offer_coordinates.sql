-- Coordinates must be supplied from verified venue data. Existing rows stay unknown.
ALTER TABLE offers ADD COLUMN latitude double precision;
ALTER TABLE offers ADD COLUMN longitude double precision;
ALTER TABLE offers ADD CONSTRAINT offers_coordinates CHECK (
  (latitude IS NULL AND longitude IS NULL) OR
  (latitude IS NOT NULL AND longitude IS NOT NULL
   AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
);
