-- Fresh install/reset script for pemetaan_kos_ubb_new.
-- Back up existing data before importing: application tables are dropped below.
CREATE DATABASE IF NOT EXISTS pemetaan_kos_ubb_new
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE pemetaan_kos_ubb_new;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS booking_requests;
DROP TABLE IF EXISTS kos_photos;
DROP TABLE IF EXISTS security_reports;
DROP TABLE IF EXISTS surrounding_facilities;
DROP TABLE IF EXISTS access_routes;
DROP TABLE IF EXISTS boarding_houses;
DROP TABLE IF EXISTS campus_landmarks;
DROP TABLE IF EXISTS safe_zones;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  user_id INT NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  phone_number VARCHAR(20) DEFAULT NULL,
  role ENUM('OWNER','STUDENT','ADMIN') NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE safe_zones (
  zone_id INT NOT NULL AUTO_INCREMENT,
  zone_name VARCHAR(100) NOT NULL,
  security_level ENUM('TINGGI','SEDANG','RENDAH') NOT NULL,
  lighting_condition ENUM('BAIK','MINIM','GELAP') NOT NULL DEFAULT 'MINIM',
  description TEXT,
  boundary POLYGON NOT NULL SRID 4326,
  PRIMARY KEY (zone_id),
  SPATIAL INDEX idx_safe_zones_boundary (boundary)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE boarding_houses (
  house_id INT NOT NULL AUTO_INCREMENT,
  owner_id INT NOT NULL,
  zone_id INT DEFAULT NULL,
  house_name VARCHAR(100) NOT NULL,
  address VARCHAR(255) NOT NULL,
  category ENUM('PUTRA','PUTRI','CAMPUR') NOT NULL,
  price_per_month INT NOT NULL DEFAULT 0,
  total_rooms INT NOT NULL DEFAULT 0,
  available_rooms INT NOT NULL DEFAULT 0,
  facilities TEXT,
  photo_url VARCHAR(500) DEFAULT NULL,
  verification_status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  location POINT NOT NULL SRID 4326,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (house_id),
  KEY idx_houses_owner (owner_id),
  KEY idx_houses_zone (zone_id),
  KEY idx_houses_status_category (verification_status, category),
  SPATIAL INDEX idx_houses_location (location),
  CONSTRAINT fk_houses_owner FOREIGN KEY (owner_id) REFERENCES users (user_id),
  CONSTRAINT fk_houses_zone FOREIGN KEY (zone_id) REFERENCES safe_zones (zone_id) ON DELETE SET NULL,
  CONSTRAINT chk_houses_rooms CHECK (available_rooms <= total_rooms AND total_rooms >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE access_routes (
  route_id INT NOT NULL AUTO_INCREMENT,
  house_id INT NOT NULL,
  route_name VARCHAR(100) NOT NULL,
  route_type ENUM('JALAN_KAKI','KENDARAAN') NOT NULL DEFAULT 'JALAN_KAKI',
  road_condition ENUM('BAIK','SEDANG','PERLU_PERHATIAN') NOT NULL DEFAULT 'BAIK',
  distance_meters FLOAT NOT NULL DEFAULT 0,
  estimated_minutes INT NOT NULL DEFAULT 0,
  path LINESTRING NOT NULL SRID 4326,
  PRIMARY KEY (route_id),
  KEY idx_routes_house (house_id),
  SPATIAL INDEX idx_routes_path (path),
  CONSTRAINT fk_routes_house FOREIGN KEY (house_id) REFERENCES boarding_houses (house_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE kos_photos (
  photo_id INT NOT NULL AUTO_INCREMENT,
  house_id INT NOT NULL,
  photo_url VARCHAR(500) NOT NULL,
  caption VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (photo_id),
  KEY idx_kos_photos_house (house_id),
  CONSTRAINT fk_kos_photos_house FOREIGN KEY (house_id) REFERENCES boarding_houses (house_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE campus_landmarks (
  landmark_id INT NOT NULL AUTO_INCREMENT,
  landmark_name VARCHAR(100) NOT NULL,
  landmark_type ENUM('GERBANG_KAMPUS','FAKULTAS','POS_KEAMANAN','FASILITAS_UMUM') NOT NULL,
  location POINT NOT NULL SRID 4326,
  PRIMARY KEY (landmark_id),
  SPATIAL INDEX idx_landmarks_location (location)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE surrounding_facilities (
  facility_id INT NOT NULL AUTO_INCREMENT,
  facility_name VARCHAR(100) NOT NULL,
  facility_type ENUM('WARUNG_MAKAN','LAUNDRY','MINIMARKET_ATM') NOT NULL,
  location POINT NOT NULL SRID 4326,
  PRIMARY KEY (facility_id),
  SPATIAL INDEX idx_surrounding_facilities_location (location)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE security_reports (
  report_id INT NOT NULL AUTO_INCREMENT,
  house_id INT NOT NULL,
  user_id INT NOT NULL,
  report_type ENUM('ULASAN','LAPORAN') NOT NULL DEFAULT 'ULASAN',
  report_title VARCHAR(150) DEFAULT NULL,
  report_description TEXT DEFAULT NULL,
  urgency ENUM('RENDAH','SEDANG','TINGGI') DEFAULT NULL,
  status ENUM('DIPROSES','SELESAI') NOT NULL DEFAULT 'DIPROSES',
  owner_notice TEXT DEFAULT NULL,
  owner_notified_at TIMESTAMP NULL DEFAULT NULL,
  owner_notice_read BOOLEAN NOT NULL DEFAULT FALSE,
  rating_security INT NOT NULL,
  lighting_score INT NOT NULL,
  comment TEXT,
  report_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (report_id),
  KEY idx_reports_house (house_id),
  KEY idx_reports_user (user_id),
  CONSTRAINT fk_reports_house FOREIGN KEY (house_id) REFERENCES boarding_houses (house_id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
  CONSTRAINT chk_reports_security CHECK (rating_security BETWEEN 1 AND 5),
  CONSTRAINT chk_reports_lighting CHECK (lighting_score BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE booking_requests (
  booking_id INT NOT NULL AUTO_INCREMENT,
  house_id INT NOT NULL,
  student_id INT NOT NULL,
  survey_date DATE NOT NULL,
  notes TEXT,
  admin_reply TEXT NULL,
  is_read_by_user TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('MENUNGGU_ADMIN','DISETUJUI','DITOLAK') NOT NULL DEFAULT 'MENUNGGU_ADMIN',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (booking_id),
  KEY idx_bookings_house (house_id),
  KEY idx_bookings_student (student_id),
  KEY idx_bookings_status_date (status, survey_date),
  CONSTRAINT fk_bookings_house FOREIGN KEY (house_id) REFERENCES boarding_houses (house_id) ON DELETE CASCADE,
  CONSTRAINT fk_bookings_student FOREIGN KEY (student_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Demo accounts use distinct bcrypt-hashed passwords; replace credentials before public deployment.
INSERT INTO users (user_id, full_name, email, password, phone_number, role, is_verified) VALUES
(1, 'Bapak Subakti', 'owner@ubb.test', '$2a$10$FzEaNtvNj2BD05DRqfBYSuTX9TWGpnpAMznZewDYEBehcOdU0F7Du', '081234567890', 'OWNER', TRUE),
(2, 'Ibu Ratna', 'ratna.owner@ubb.test', '$2a$10$loA8E5kqMoBsvqfqgAArJuR5HtZV/Z9PSXtL.8y2soRZu0fLOWaeS', '089876543210', 'OWNER', TRUE),
(3, 'Bapak Hendra', 'hendra.owner@ubb.test', '$2a$10$tFJVFWxo/xfZwBne.Pj6geBkiLNQLww0JpR6bne/MezkPoTqskBUO', '081311112222', 'OWNER', TRUE),
(4, 'Ibu Sumiati', 'sumiati.owner@ubb.test', '$2a$10$.8mE2HhPAT9uu6P0TqP09OVNl99RlrHqCFGf/DSK9rRhJog4i7XKO', '085233334444', 'OWNER', TRUE),
(5, 'Bapak Rusli', 'rusli.owner@ubb.test', '$2a$10$aXhv0k.QDcBF8XcOlDjbU.RQThY17XNP/MPXDHBwCbhTsdae8v18.', '081955556666', 'OWNER', TRUE),
(6, 'Administrator WebGIS', 'admin@ubb.test', '$2a$10$DlZb4jlA4GpbGPjp6XsRIumpXBNSWVOryLJ3BIcIKYlWUAhqRZOSy', '081200000001', 'ADMIN', TRUE),
(7, 'Mahasiswa Demo', 'student@ubb.test', '$2a$10$9orzpWKeSgVCI9KvcFk7CusimwZEFQmNfIhdXiHgEiWgmUXYOyDr2', '081200000002', 'STUDENT', TRUE);

-- Adjacent, non-overlapping rectangular zones around the UBB gate (-2.0625, 106.0755).
INSERT INTO safe_zones (zone_id, zone_name, security_level, lighting_condition, description, boundary) VALUES
(1, 'Zona Depan Kampus & Jalan Utama', 'TINGGI', 'BAIK', 'Koridor gerbang dan jalan utama kampus dengan aktivitas tinggi.', ST_GeomFromText('POLYGON((106.0732 -2.0600,106.0783 -2.0600,106.0783 -2.0634,106.0732 -2.0634,106.0732 -2.0600))', 4326, 'axis-order=long-lat')),
(2, 'Zona Koridor Barat Kampus', 'TINGGI', 'BAIK', 'Akses jalan sisi barat kampus dan fasilitas publik.', ST_GeomFromText('POLYGON((106.0705 -2.0600,106.0731 -2.0600,106.0731 -2.0634,106.0705 -2.0634,106.0705 -2.0600))', 4326, 'axis-order=long-lat')),
(3, 'Zona Pemukiman Tengah Balunijuk', 'SEDANG', 'MINIM', 'Permukiman warga bagian tengah dengan penerangan lingkungan sedang.', ST_GeomFromText('POLYGON((106.0705 -2.0635,106.0783 -2.0635,106.0783 -2.0665,106.0705 -2.0665,106.0705 -2.0635))', 4326, 'axis-order=long-lat')),
(4, 'Zona Gang Belakang & Perbatasan', 'RENDAH', 'GELAP', 'Area gang belakang dan perbatasan yang lebih sepi pada malam hari.', ST_GeomFromText('POLYGON((106.0705 -2.0666,106.0783 -2.0666,106.0783 -2.0695,106.0705 -2.0695,106.0705 -2.0666))', 4326, 'axis-order=long-lat'));

INSERT INTO boarding_houses
(house_id, owner_id, zone_id, house_name, address, category, price_per_month, total_rooms, available_rooms, facilities, photo_url, verification_status, location) VALUES
(1, 1, 1, 'Kos Mentari Putra', 'Jl. Kampus Terpadu, Balunijuk', 'PUTRA', 650000, 12, 4, 'WiFi, parkir motor, dapur bersama, CCTV', 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0751 -2.0631)', 4326, 'axis-order=long-lat')),
(2, 1, 1, 'Asrama Rantau', 'Jl. Gerbang UBB, Balunijuk', 'PUTRA', 800000, 10, 3, 'WiFi, kamar mandi dalam, laundry, parkir', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0763 -2.0617)', 4326, 'axis-order=long-lat')),
(3, 2, 1, 'Pondok Teknik', 'Jl. Lintas Kampus, Balunijuk', 'PUTRA', 400000, 14, 6, 'Meja belajar, WiFi, air sumur, parkir luas', 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0741 -2.0622)', 4326, 'axis-order=long-lat')),
(4, 2, 1, 'Kos Bahari Putra', 'Jl. Raya Balunijuk, Merawang', 'PUTRA', 700000, 9, 2, 'AC, WiFi, CCTV, dapur bersama', 'https://images.unsplash.com/photo-1564078516393-cf04bd966897?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0772 -2.0630)', 4326, 'axis-order=long-lat')),
(5, 3, 2, 'Kos Melati Balunijuk', 'Jl. Kampus Terpadu, Balunijuk', 'PUTRI', 750000, 10, 3, 'CCTV, WiFi, kamar mandi dalam, dapur', 'https://images.unsplash.com/photo-1560185008-b033106af5c3?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0722 -2.0624)', 4326, 'axis-order=long-lat')),
(6, 3, 3, 'Paviliun Anggrek', 'Jl. Pemukiman Kampus, Balunijuk', 'PUTRI', 900000, 8, 2, 'AC, WiFi, lemari, laundry, akses gerbang 24 jam', 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0760 -2.0642)', 4326, 'axis-order=long-lat')),
(7, 4, 2, 'Kos Putri Cempaka', 'Jl. Pendidikan, Balunijuk', 'PUTRI', 600000, 12, 5, 'WiFi, dapur, parkir, ruang santai', 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0726 -2.0631)', 4326, 'axis-order=long-lat')),
(8, 4, 3, 'Rumah Kos Lavender', 'Gang Melati, Desa Balunijuk', 'PUTRI', 1100000, 7, 1, 'AC, kamar mandi dalam, WiFi cepat, security 24 jam', 'https://images.unsplash.com/photo-1615874694520-474822394e73?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0773 -2.0653)', 4326, 'axis-order=long-lat')),
(9, 5, 3, 'Kos Putri Permata', 'Jl. Warga Balunijuk, Merawang', 'PUTRI', 500000, 10, 0, 'WiFi, dapur bersama, parkir motor', 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0745 -2.0655)', 4326, 'axis-order=long-lat')),
(10, 5, 3, 'Pondok Keluarga Balunijuk', 'Jl. Pemukiman Tengah, Balunijuk', 'CAMPUR', 850000, 16, 5, 'WiFi, CCTV, dapur, ruang komunal, parkir', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0750 -2.0648)', 4326, 'axis-order=long-lat')),
(11, 1, 3, 'Kos Harmoni', 'Jl. Raya Balunijuk, Merawang', 'CAMPUR', 950000, 11, 4, 'AC, WiFi, laundry, area komunal', 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0765 -2.0658)', 4326, 'axis-order=long-lat')),
(12, 2, 4, 'Pondok Pinang', 'Gang Belakang, Desa Balunijuk', 'CAMPUR', 450000, 9, 2, 'Parkir, dapur bersama, air bersih', 'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1000&q=85', 'APPROVED', ST_GeomFromText('POINT(106.0728 -2.0672)', 4326, 'axis-order=long-lat'));

INSERT INTO access_routes (house_id, route_name, route_type, distance_meters, estimated_minutes, path) VALUES
(1, 'Jalur utama ke Gerbang UBB', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0751 -2.0631,106.0752 -2.0628,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 1, ST_GeomFromText('LINESTRING(106.0751 -2.0631,106.0752 -2.0628,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(2, 'Koridor Gerbang Utama', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0763 -2.0617,106.0759 -2.0620,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 2, ST_GeomFromText('LINESTRING(106.0763 -2.0617,106.0759 -2.0620,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(3, 'Jalur Fakultas ke Gerbang', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0741 -2.0622,106.0748 -2.0623,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 2, ST_GeomFromText('LINESTRING(106.0741 -2.0622,106.0748 -2.0623,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(4, 'Jalur Raya Balunijuk', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0772 -2.0630,106.0764 -2.0628,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 2, ST_GeomFromText('LINESTRING(106.0772 -2.0630,106.0764 -2.0628,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(5, 'Jalan Kampus sisi barat', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0722 -2.0624,106.0738 -2.0625,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 3, ST_GeomFromText('LINESTRING(106.0722 -2.0624,106.0738 -2.0625,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(6, 'Jalur pemukiman menuju kampus', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0760 -2.0642,106.0758 -2.0635,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 3, ST_GeomFromText('LINESTRING(106.0760 -2.0642,106.0758 -2.0635,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(7, 'Koridor barat ke Gerbang UBB', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0726 -2.0631,106.0738 -2.0628,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 3, ST_GeomFromText('LINESTRING(106.0726 -2.0631,106.0738 -2.0628,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(8, 'Jalan Melati ke Kampus', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0773 -2.0653,106.0767 -2.0642,106.0760 -2.0633,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 4, ST_GeomFromText('LINESTRING(106.0773 -2.0653,106.0767 -2.0642,106.0760 -2.0633,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(9, 'Jalan warga ke kampus', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0745 -2.0655,106.0748 -2.0644,106.0750 -2.0634,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 3, ST_GeomFromText('LINESTRING(106.0745 -2.0655,106.0748 -2.0644,106.0750 -2.0634,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(10, 'Jalur pemukiman tengah ke kampus', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0750 -2.0648,106.0752 -2.0640,106.0754 -2.0632,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 3, ST_GeomFromText('LINESTRING(106.0750 -2.0648,106.0752 -2.0640,106.0754 -2.0632,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(11, 'Jalur Raya Balunijuk ke kampus', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0765 -2.0658,106.0761 -2.0645,106.0758 -2.0635,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 4, ST_GeomFromText('LINESTRING(106.0765 -2.0658,106.0761 -2.0645,106.0758 -2.0635,106.0755 -2.0625)',4326,'axis-order=long-lat')),
(12, 'Gang belakang menuju UBB', 'JALAN_KAKI', ST_Length(ST_Transform(ST_GeomFromText('LINESTRING(106.0728 -2.0672,106.0735 -2.0655,106.0743 -2.0640,106.0755 -2.0625)',4326,'axis-order=long-lat'),3857)), 6, ST_GeomFromText('LINESTRING(106.0728 -2.0672,106.0735 -2.0655,106.0743 -2.0640,106.0755 -2.0625)',4326,'axis-order=long-lat'));

UPDATE access_routes
SET estimated_minutes = CEIL(distance_meters / CASE WHEN route_type = 'KENDARAAN' THEN 400 ELSE 80 END);
UPDATE access_routes SET road_condition = 'SEDANG' WHERE house_id IN (5, 9);
UPDATE access_routes SET road_condition = 'PERLU_PERHATIAN' WHERE house_id IN (8, 12);

INSERT INTO campus_landmarks (landmark_name, landmark_type, location) VALUES
('Gerbang Utama Universitas Bangka Belitung', 'GERBANG_KAMPUS', ST_GeomFromText('POINT(106.0755 -2.0625)',4326,'axis-order=long-lat')),
('Fakultas Teknik UBB', 'FAKULTAS', ST_GeomFromText('POINT(106.0742 -2.0611)',4326,'axis-order=long-lat')),
('Fakultas Ekonomi dan Bisnis UBB', 'FAKULTAS', ST_GeomFromText('POINT(106.0768 -2.0617)',4326,'axis-order=long-lat')),
('Pos Keamanan Gerbang Utama', 'POS_KEAMANAN', ST_GeomFromText('POINT(106.0751 -2.0626)',4326,'axis-order=long-lat')),
('Pos Keamanan Fakultas Teknik', 'POS_KEAMANAN', ST_GeomFromText('POINT(106.0738 -2.0618)',4326,'axis-order=long-lat')),
('Minimarket Balunijuk', 'FASILITAS_UMUM', ST_GeomFromText('POINT(106.0717 -2.0638)',4326,'axis-order=long-lat')),
('Area Parkir Kampus', 'FASILITAS_UMUM', ST_GeomFromText('POINT(106.0762 -2.0608)',4326,'axis-order=long-lat'));

INSERT INTO surrounding_facilities (facility_name, facility_type, location) VALUES
('Warung Makan Bu Yati', 'WARUNG_MAKAN', ST_GeomFromText('POINT(106.0735 -2.0630)',4326,'axis-order=long-lat')),
('Warung Sederhana Balunijuk', 'WARUNG_MAKAN', ST_GeomFromText('POINT(106.0770 -2.0640)',4326,'axis-order=long-lat')),
('Warung Makan Kampus', 'WARUNG_MAKAN', ST_GeomFromText('POINT(106.0718 -2.0619)',4326,'axis-order=long-lat')),
('Laundry Kilat Balunijuk', 'LAUNDRY', ST_GeomFromText('POINT(106.0748 -2.0640)',4326,'axis-order=long-lat')),
('Laundry Bersih', 'LAUNDRY', ST_GeomFromText('POINT(106.0728 -2.0650)',4326,'axis-order=long-lat')),
('Minimarket Balunijuk', 'MINIMARKET_ATM', ST_GeomFromText('POINT(106.0717 -2.0638)',4326,'axis-order=long-lat')),
('ATM Area Kampus', 'MINIMARKET_ATM', ST_GeomFromText('POINT(106.0762 -2.0608)',4326,'axis-order=long-lat'));

INSERT INTO security_reports (house_id, user_id, rating_security, lighting_score, comment) VALUES
(1, 7, 5, 5, 'Jalan menuju gerbang ramai dan terang pada malam hari.'),
(5, 7, 4, 3, 'Lingkungan nyaman, penerangan gang cukup.'),
(12, 7, 3, 2, 'Gang belakang relatif sepi setelah malam.');

ALTER TABLE users AUTO_INCREMENT = 8;
ALTER TABLE safe_zones AUTO_INCREMENT = 5;
ALTER TABLE boarding_houses AUTO_INCREMENT = 13;
ALTER TABLE access_routes AUTO_INCREMENT = 13;
ALTER TABLE campus_landmarks AUTO_INCREMENT = 8;
ALTER TABLE surrounding_facilities AUTO_INCREMENT = 8;
