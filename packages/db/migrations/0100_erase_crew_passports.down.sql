-- Reverts 0100_erase_crew_passports. Erased numbers do not come back.
DROP FUNCTION app.erase_crew_passports(date);
