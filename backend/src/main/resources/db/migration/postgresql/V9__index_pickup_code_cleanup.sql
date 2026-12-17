-- Only rows with an issued code participate. Preserve all reservation and offer data.
CREATE INDEX CONCURRENTLY reservations_pickup_cleanup
    ON reservations (offer_id, id) WHERE pickup_code_hash IS NOT NULL;
