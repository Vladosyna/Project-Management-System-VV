-- 0050_add_site_status — down. Every store counts as open again; the reasons stay in the audit log.
ALTER TABLE site DROP CONSTRAINT site_status_reason;
ALTER TABLE site DROP COLUMN status_since;
ALTER TABLE site DROP COLUMN status_reason;
ALTER TABLE site DROP COLUMN status;
