-- Reverts 0072_end_access.
DROP POLICY user_archive ON auth."user";
REVOKE UPDATE ("archivedAt") ON auth."user" FROM ocs_app;
