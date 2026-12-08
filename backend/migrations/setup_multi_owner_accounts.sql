-- Apply once to an existing WebGIS database; safe to re-run.
USE pemetaan_kos_ubb_new;

INSERT INTO users (full_name, email, password, phone_number, role, is_verified) VALUES
('Bapak Subakti', 'owner@ubb.test', '$2a$10$FzEaNtvNj2BD05DRqfBYSuTX9TWGpnpAMznZewDYEBehcOdU0F7Du', '081234567890', 'OWNER', TRUE),
('Ibu Ratna', 'ratna.owner@ubb.test', '$2a$10$loA8E5kqMoBsvqfqgAArJuR5HtZV/Z9PSXtL.8y2soRZu0fLOWaeS', '089876543210', 'OWNER', TRUE),
('Bapak Hendra', 'hendra.owner@ubb.test', '$2a$10$tFJVFWxo/xfZwBne.Pj6geBkiLNQLww0JpR6bne/MezkPoTqskBUO', '081311112222', 'OWNER', TRUE),
('Ibu Sumiati', 'sumiati.owner@ubb.test', '$2a$10$.8mE2HhPAT9uu6P0TqP09OVNl99RlrHqCFGf/DSK9rRhJog4i7XKO', '085233334444', 'OWNER', TRUE),
('Bapak Rusli', 'rusli.owner@ubb.test', '$2a$10$aXhv0k.QDcBF8XcOlDjbU.RQThY17XNP/MPXDHBwCbhTsdae8v18.', '081955556666', 'OWNER', TRUE),
('Administrator WebGIS', 'admin@ubb.test', '$2a$10$DlZb4jlA4GpbGPjp6XsRIumpXBNSWVOryLJ3BIcIKYlWUAhqRZOSy', '081200000001', 'ADMIN', TRUE),
('Mahasiswa Demo', 'student@ubb.test', '$2a$10$9orzpWKeSgVCI9KvcFk7CusimwZEFQmNfIhdXiHgEiWgmUXYOyDr2', '081200000002', 'STUDENT', TRUE)
ON DUPLICATE KEY UPDATE
  full_name = VALUES(full_name),
  password = VALUES(password),
  phone_number = VALUES(phone_number),
  role = VALUES(role),
  is_verified = VALUES(is_verified);

UPDATE boarding_houses AS houses
JOIN users AS owners
  ON owners.email = CASE
    WHEN houses.house_id IN (1, 2, 11) THEN 'owner@ubb.test'
    WHEN houses.house_id IN (3, 4, 12) THEN 'ratna.owner@ubb.test'
    WHEN houses.house_id IN (5, 6) THEN 'hendra.owner@ubb.test'
    WHEN houses.house_id IN (7, 8) THEN 'sumiati.owner@ubb.test'
    WHEN houses.house_id IN (9, 10) THEN 'rusli.owner@ubb.test'
  END
SET houses.owner_id = owners.user_id
WHERE houses.house_id BETWEEN 1 AND 12;
