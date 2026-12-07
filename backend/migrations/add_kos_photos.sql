-- Run once on an existing WebGIS database to enable owner-managed photo galleries.
USE pemetaan_kos_ubb_new;

CREATE TABLE IF NOT EXISTS kos_photos (
  photo_id INT NOT NULL AUTO_INCREMENT,
  house_id INT NOT NULL,
  photo_url VARCHAR(500) NOT NULL,
  caption VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (photo_id),
  KEY idx_kos_photos_house (house_id),
  CONSTRAINT fk_kos_photos_house FOREIGN KEY (house_id) REFERENCES boarding_houses (house_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
