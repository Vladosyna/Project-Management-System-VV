-- 0087_add_partner_countries — Vlad, 24 Dec: an installer works in several countries, beside the one it is registered in, so that it is
-- offered first for the markets it serves. ISO 3166-1 alpha-2 codes; NULL = only its own country. Additive.
ALTER TABLE partner ADD COLUMN work_countries text[]
  CHECK (work_countries IS NULL OR (cardinality(work_countries) BETWEEN 1 AND 60
         AND array_to_string(work_countries, ',') ~ '^[A-Z]{2}(,[A-Z]{2})*$'));
