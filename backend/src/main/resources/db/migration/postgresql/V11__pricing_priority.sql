ALTER TABLE offers ADD COLUMN pricing_priority varchar(20);
ALTER TABLE offers ADD CONSTRAINT offers_pricing_priority
    CHECK (pricing_priority IS NULL OR pricing_priority IN ('BALANCED', 'WASTE_REDUCTION', 'REVENUE_RECOVERY'));
