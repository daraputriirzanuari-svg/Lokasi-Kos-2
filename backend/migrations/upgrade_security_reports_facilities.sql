-- Apply once to an existing WebGIS database to preserve current records.
USE pemetaan_kos_ubb_new;

ALTER TABLE access_routes
  ADD COLUMN road_condition ENUM('BAIK','SEDANG','PERLU_PERHATIAN') NOT NULL DEFAULT 'BAIK';

ALTER TABLE security_reports
  ADD COLUMN report_type ENUM('ULASAN','LAPORAN') NOT NULL DEFAULT 'ULASAN',
  ADD COLUMN report_title VARCHAR(150) DEFAULT NULL,
  ADD COLUMN report_description TEXT DEFAULT NULL,
  ADD COLUMN urgency ENUM('RENDAH','SEDANG','TINGGI') DEFAULT NULL,
  ADD COLUMN status ENUM('DIPROSES','SELESAI') NOT NULL DEFAULT 'DIPROSES';

CREATE TABLE IF NOT EXISTS surrounding_facilities (
  facility_id INT NOT NULL AUTO_INCREMENT,
  facility_name VARCHAR(100) NOT NULL,
  facility_type ENUM('WARUNG_MAKAN','LAUNDRY','MINIMARKET_ATM') NOT NULL,
  location POINT NOT NULL SRID 4326,
  PRIMARY KEY (facility_id),
  SPATIAL INDEX idx_surrounding_facilities_location (location)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO surrounding_facilities (facility_name, facility_type, location)
SELECT samples.facility_name, samples.facility_type,
  ST_GeomFromText(samples.location_wkt, 4326, 'axis-order=long-lat')
FROM (
  SELECT 'Warung Makan Bu Yati' AS facility_name, 'WARUNG_MAKAN' AS facility_type, 'POINT(106.0735 -2.0630)' AS location_wkt
  UNION ALL SELECT 'Warung Sederhana Balunijuk', 'WARUNG_MAKAN', 'POINT(106.0770 -2.0640)'
  UNION ALL SELECT 'Warung Makan Kampus', 'WARUNG_MAKAN', 'POINT(106.0718 -2.0619)'
  UNION ALL SELECT 'Laundry Kilat Balunijuk', 'LAUNDRY', 'POINT(106.0748 -2.0640)'
  UNION ALL SELECT 'Laundry Bersih', 'LAUNDRY', 'POINT(106.0728 -2.0650)'
  UNION ALL SELECT 'Minimarket Balunijuk', 'MINIMARKET_ATM', 'POINT(106.0717 -2.0638)'
  UNION ALL SELECT 'ATM Area Kampus', 'MINIMARKET_ATM', 'POINT(106.0762 -2.0608)'
) AS samples
WHERE NOT EXISTS (
  SELECT 1 FROM surrounding_facilities existing
  WHERE existing.facility_name = samples.facility_name
);

UPDATE access_routes SET road_condition = 'SEDANG' WHERE house_id IN (5, 9);
UPDATE access_routes SET road_condition = 'PERLU_PERHATIAN' WHERE house_id IN (8, 12);
