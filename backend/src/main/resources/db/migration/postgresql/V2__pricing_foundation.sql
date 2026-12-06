-- No historical backfill: previous initial prices/inventory and partner floor are unknown.
ALTER TABLE offers ADD COLUMN initial_marketplace_price integer;
ALTER TABLE offers ADD COLUMN minimum_price integer;
ALTER TABLE offers ADD COLUMN initial_quantity integer;
ALTER TABLE offers ADD CONSTRAINT offers_initial_price CHECK (
    initial_marketplace_price IS NULL OR initial_marketplace_price BETWEEN 1 AND old_price);
ALTER TABLE offers ADD CONSTRAINT offers_minimum_price CHECK (
    minimum_price IS NULL OR (minimum_price >= 1 AND minimum_price <= price
        AND (initial_marketplace_price IS NULL OR minimum_price <= initial_marketplace_price)));
ALTER TABLE offers ADD CONSTRAINT offers_initial_inventory CHECK (
    initial_quantity IS NULL OR (initial_quantity >= quantity_left AND initial_quantity <= 10000));
