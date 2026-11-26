-- Apply once to an existing pemetaan_kos_ubb_new database to preserve its data.
-- Fresh databases created from database_full.sql already include these columns.
USE pemetaan_kos_ubb_new;

ALTER TABLE booking_requests
  ADD COLUMN admin_reply TEXT NULL AFTER notes,
  ADD COLUMN is_read_by_user TINYINT(1) NOT NULL DEFAULT 0 AFTER admin_reply;
