ALTER TABLE offers ADD COLUMN safe_until timestamp with time zone;
ALTER TABLE offers ADD CONSTRAINT offers_safe_until
    CHECK (safe_until IS NULL OR safe_until >= ends_at);
