-- Apply once to an existing WebGIS database after security_reports has been created.
USE pemetaan_kos_ubb_new;

ALTER TABLE security_reports
  ADD COLUMN owner_notice TEXT DEFAULT NULL,
  ADD COLUMN owner_notified_at TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN owner_notice_read BOOLEAN NOT NULL DEFAULT FALSE;
