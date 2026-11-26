-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: Nov 03, 2026 at 04:04 PM
-- Server version: 8.4.3
-- PHP Version: 8.3.33

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `pemetaan_kos_ubb`
--

-- --------------------------------------------------------

--
-- Table structure for table `access_routes`
--

CREATE TABLE `access_routes` (
  `route_id` int NOT NULL,
  `house_id` int DEFAULT NULL,
  `route_name` varchar(100) DEFAULT NULL,
  `path` linestring NOT NULL SRID 4326
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `access_routes`
--

INSERT INTO `access_routes` (`route_id`, `house_id`, `route_name`, `path`) VALUES
(1, 1, 'Jalur Utama Kos Melati ke Gerbang UBB', 0xe6100000010200000003000000bbb88d06f0865a40fed478e926b100c07b14ae47e1865a401904560e2db200c0105839b4c8865a404e62105839b400c0),
(2, 2, 'Jalur Utama Kos Garuda ke Gerbang Depan UBB', 0xe610000001020000000300000082e2c798bb865a40bc96900f7ab600c0105839b4c8865a406891ed7c3fb500c0105839b4c8865a404e62105839b400c0),
(3, 3, 'Gang Tikus Kos Mawar ke Fakultas Ekonomi UBB', 0xe61000000102000000030000006688635ddc865a40c976be9f1aaf00c0894160e5d0865a40e3a59bc420b000c0105839b4c8865a403333333333b300c0),
(4, 4, 'Jalur Pintas Kos Bintang ke Kampus UBB', 0xe6100000010200000003000000a69bc420b0865a40bf0e9c33a2b400c0986e1283c0865a404e62105839b400c0105839b4c8865a404e62105839b400c0);

-- --------------------------------------------------------

--
-- Table structure for table `boarding_houses`
--

CREATE TABLE `boarding_houses` (
  `house_id` int NOT NULL,
  `owner_id` int DEFAULT NULL,
  `zone_id` int DEFAULT NULL,
  `house_name` varchar(100) DEFAULT NULL,
  `category` enum('PUTRA','PUTRI','CAMPUR') DEFAULT NULL,
  `total_rooms` int DEFAULT NULL,
  `location` point NOT NULL SRID 4326
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `boarding_houses`
--

INSERT INTO `boarding_houses` (`house_id`, `owner_id`, `zone_id`, `house_name`, `category`, `total_rooms`, `location`) VALUES
(1, 1, 1, 'Kos Melati (Khusus Putri)', 'PUTRI', 10, 0xe61000000101000000bbb88d06f0865a40fed478e926b100c0),
(2, 2, 1, 'Kos Garuda (Khusus Putra)', 'PUTRA', 8, 0xe6100000010100000082e2c798bb865a40bc96900f7ab600c0),
(3, 1, 1, 'Kos Mawar (Khusus Putri)', 'PUTRI', 12, 0xe610000001010000006688635ddc865a40c976be9f1aaf00c0),
(4, 2, 1, 'Kos Bintang (Khusus Putra)', 'PUTRA', 15, 0xe61000000101000000a69bc420b0865a40bf0e9c33a2b400c0),
(5, 3, 1, 'Kos Anggrek (Khusus Putri)', 'PUTRI', 10, 0xe61000000101000000e5d022dbf9865a40b1bfec9e3cac00c0),
(6, 4, 1, 'Pondok Hijau (Kos Campur)', 'CAMPUR', 20, 0xe61000000101000000ca54c1a8a4865a40d34d621058b900c0),
(7, 5, 1, 'Kos Nusantara (Khusus Putra)', 'PUTRA', 14, 0xe6100000010100000034a2b437f8865a40ddb5847cd0b300c0),
(8, 3, 1, 'Kos Barokah (Khusus Putri)', 'PUTRI', 8, 0xe61000000101000000894160e5d0865a40448b6ce7fba900c0),
(9, 4, 1, 'Kos Cendrawasih (Khusus Putra)', 'PUTRA', 10, 0xe61000000101000000c286a757ca865a404772f90fe9b700c0),
(10, 5, 1, 'Kos Melati Indah (Khusus Putri)', 'PUTRI', 16, 0xe610000001010000003bdf4f8d97865a40e3a59bc420b000c0);

-- --------------------------------------------------------

--
-- Table structure for table `safe_zones`
--

CREATE TABLE `safe_zones` (
  `zone_id` int NOT NULL,
  `zone_name` varchar(100) DEFAULT NULL,
  `security_level` enum('TINGGI','SEDANG','RENDAH') DEFAULT NULL,
  `boundary` polygon NOT NULL SRID 4326
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `safe_zones`
--

INSERT INTO `safe_zones` (`zone_id`, `zone_name`, `security_level`, `boundary`) VALUES
(1, 'Zona Utama Balunijuk (Padat & Terang)', 'TINGGI', 0xe6100000010300000001000000050000002db29defa7865a40ae47e17a14ae00c0d7a3703d0a875a40ae47e17a14ae00c0d7a3703d0a875a40ee7c3f355eba00c02db29defa7865a40ee7c3f355eba00c02db29defa7865a40ae47e17a14ae00c0),
(2, 'Zona Perbatasan Timur (Minim Penerangan & Gang Sepi)', 'RENDAH', 0xe6100000010300000001000000050000004a0c022b87865a40448b6ce7fba900c01f85eb51b8865a40448b6ce7fba900c01f85eb51b8865a401904560e2db200c04a0c022b87865a401904560e2db200c04a0c022b87865a40448b6ce7fba900c0),
(3, 'Zona Pemukiman Warga Balunijuk (Cukup Ramai)', 'SEDANG', 0xe610000001030000000100000005000000105839b4c8865a401904560e2db200c0c976be9f1a875a401904560e2db200c0c976be9f1a875a4023dbf97e6abc00c0105839b4c8865a4023dbf97e6abc00c0105839b4c8865a401904560e2db200c0);

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` int NOT NULL,
  `full_name` varchar(100) DEFAULT NULL,
  `phone_number` varchar(15) DEFAULT NULL,
  `role` enum('OWNER','STUDENT','ADMIN') DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `full_name`, `phone_number`, `role`, `created_at`) VALUES
(1, 'Bapak Subakti', '081234567890', 'OWNER', '2026-11-03 15:48:55'),
(2, 'Ibu Ratna', '089876543210', 'OWNER', '2026-11-03 15:48:55'),
(3, 'Bapak Hendra', '081311112222', 'OWNER', '2026-11-03 15:50:43'),
(4, 'Ibu Sumiati', '085233334444', 'OWNER', '2026-11-03 15:50:43'),
(5, 'Bapak Rusli', '081955556666', 'OWNER', '2026-11-03 15:50:43');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `access_routes`
--
ALTER TABLE `access_routes`
  ADD PRIMARY KEY (`route_id`),
  ADD KEY `house_id` (`house_id`);

--
-- Indexes for table `boarding_houses`
--
ALTER TABLE `boarding_houses`
  ADD PRIMARY KEY (`house_id`),
  ADD KEY `owner_id` (`owner_id`),
  ADD KEY `fk_boarding_safe_zone` (`zone_id`);

--
-- Indexes for table `safe_zones`
--
ALTER TABLE `safe_zones`
  ADD PRIMARY KEY (`zone_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `access_routes`
--
ALTER TABLE `access_routes`
  MODIFY `route_id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `boarding_houses`
--
ALTER TABLE `boarding_houses`
  MODIFY `house_id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `safe_zones`
--
ALTER TABLE `safe_zones`
  MODIFY `zone_id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `access_routes`
--
ALTER TABLE `access_routes`
  ADD CONSTRAINT `access_routes_ibfk_1` FOREIGN KEY (`house_id`) REFERENCES `boarding_houses` (`house_id`);

--
-- Constraints for table `boarding_houses`
--
ALTER TABLE `boarding_houses`
  ADD CONSTRAINT `boarding_houses_ibfk_1` FOREIGN KEY (`owner_id`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_boarding_safe_zone` FOREIGN KEY (`zone_id`) REFERENCES `safe_zones` (`zone_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
