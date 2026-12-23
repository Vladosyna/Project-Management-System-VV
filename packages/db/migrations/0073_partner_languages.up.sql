-- 0073_partner_languages — I5 (D-58): the languages an installer's team works in, so a PM sees before the visit that
-- nobody there speaks the store's language. ISO 639-1 codes; NULL = not asked yet. Additive.
ALTER TABLE partner ADD COLUMN languages text[]
  CHECK (languages IS NULL OR (cardinality(languages) BETWEEN 1 AND 10
         AND array_to_string(languages, ',') ~ '^[a-z]{2}(,[a-z]{2})*$'));
