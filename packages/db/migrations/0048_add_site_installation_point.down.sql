ALTER TABLE device_movement DROP COLUMN point_id;
DROP TABLE site_installation_point;
ALTER TABLE site_proposal DROP CONSTRAINT site_proposal_owner;
