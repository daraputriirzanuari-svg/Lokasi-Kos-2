import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, inTransaction } from './db.js';
import { allowRoles, asyncRoute, requireAuth } from './middleware.js';
import { lineWkt, normalizeGeoRows, pointWkt, polygonWkt } from './geo.js';

dotenv.config();
const app = express();
const port = Number(process.env.PORT || 5000);
const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const uploadDirectory = fileURLToPath(new URL('../uploads/', import.meta.url));
mkdirSync(uploadDirectory, { recursive: true });
app.use(cors({ origin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(uploadDirectory, { immutable: true, maxAge: '1y' }));

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 10, fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      const error = new Error('Gunakan gambar JPG, PNG, atau WEBP.');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

const longLat = "'axis-order=long-lat'";
const pointExpression = `ST_GeomFromText(?, 4326, ${longLat})`;
const lineExpression = `ST_GeomFromText(?, 4326, ${longLat})`;
const polygonExpression = `ST_GeomFromText(?, 4326, ${longLat})`;
const HOUSE_SELECT = `
  SELECT h.house_id, h.owner_id, h.zone_id, h.house_name, h.address, h.category,
    h.price_per_month, h.total_rooms, h.available_rooms, h.facilities, h.photo_url,
    h.verification_status, h.created_at, u.full_name AS owner_name, u.phone_number AS owner_phone_number,
    ST_AsGeoJSON(h.location) AS location_geojson, z.zone_name, z.security_level, z.lighting_condition,
    ST_Distance_Sphere(h.location, ST_GeomFromText('POINT(106.0755 -2.0625)', 4326, 'axis-order=long-lat')) AS distance_meters,
    COALESCE(route_stats.route_distance_meters,
      ST_Distance_Sphere(h.location, ST_GeomFromText('POINT(106.0755 -2.0625)', 4326, 'axis-order=long-lat'))) AS route_distance_meters,
    CEIL(COALESCE(route_stats.route_distance_meters,
      ST_Distance_Sphere(h.location, ST_GeomFromText('POINT(106.0755 -2.0625)', 4326, 'axis-order=long-lat'))) * 60 / 5000) AS walking_minutes,
    CEIL(COALESCE(route_stats.route_distance_meters,
      ST_Distance_Sphere(h.location, ST_GeomFromText('POINT(106.0755 -2.0625)', 4326, 'axis-order=long-lat'))) * 60 / 30000) AS motorcycle_minutes
  FROM boarding_houses h
  LEFT JOIN users u ON u.user_id = h.owner_id
  LEFT JOIN safe_zones z ON z.zone_id = h.zone_id
  LEFT JOIN (
    SELECT house_id, MIN(distance_meters) AS route_distance_meters
    FROM access_routes
    GROUP BY house_id
  ) route_stats ON route_stats.house_id = h.house_id`;

const asyncHandler = asyncRoute;
const parseNumber = (value, fallback = null) => value === undefined || value === '' ? fallback : Number(value);
const validEnum = (value, values, field) => {
  if (!values.includes(value)) throw new Error(`${field} tidak valid.`);
  return value;
};
const parseHouse = (body) => {
  const required = ['house_name', 'address', 'category', 'location'];
  for (const key of required) if (body[key] === undefined || body[key] === '') throw new Error(`Kolom ${key} wajib diisi.`);
  validEnum(body.category, ['PUTRA', 'PUTRI', 'CAMPUR'], 'category');
  const price = Number(body.price_per_month);
  const total = Number(body.total_rooms);
  const available = Number(body.available_rooms ?? total);
  if (!Number.isInteger(price) || price < 0 || !Number.isInteger(total) || total < 0 || !Number.isInteger(available) || available < 0 || available > total) {
    throw new Error('Harga dan jumlah kamar harus berupa bilangan valid.');
  }
  return { ...body, price_per_month: price, total_rooms: total, available_rooms: available, location_wkt: pointWkt(body.location) };
};
const photoSelect = 'SELECT photo_id, house_id, photo_url, caption FROM kos_photos';
async function attachFirstPhotos(houses) {
  if (!houses.length) return houses;
  const houseIds = houses.map((house) => house.house_id);
  const placeholders = houseIds.map(() => '?').join(', ');
  const [photos] = await pool.execute(
    `SELECT photo.photo_id, photo.house_id, photo.photo_url, photo.caption
     FROM kos_photos photo
     JOIN (
       SELECT house_id, MIN(photo_id) AS photo_id
       FROM kos_photos
       WHERE house_id IN (${placeholders})
       GROUP BY house_id
     ) first_photo ON first_photo.photo_id = photo.photo_id`,
    houseIds
  );
  const photoByHouse = new Map(photos.map((photo) => [photo.house_id, photo]));
  return houses.map((house) => {
    const firstPhoto = photoByHouse.get(house.house_id);
    return {
      ...house,
      image_url: house.image_url || house.photo_url || firstPhoto?.photo_url || null,
      photos: firstPhoto ? [firstPhoto] : []
    };
  });
}
const requireOwnerHouse = asyncHandler(async (req, res, next) => {
  const houseId = Number(req.params.id);
  if (!Number.isInteger(houseId) || houseId < 1) return res.status(404).json({ message: 'Kos tidak ditemukan atau bukan milik Anda.' });
  const [rows] = await pool.execute('SELECT house_id FROM boarding_houses WHERE house_id = ? AND owner_id = ?', [houseId, req.user.user_id]);
  if (!rows.length) return res.status(404).json({ message: 'Kos tidak ditemukan atau bukan milik Anda.' });
  next();
});

function detectImageExtension(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

async function removeStoredPhoto(photoUrl) {
  const storedName = String(photoUrl || '').match(/^\/uploads\/([a-f0-9-]+\.(?:jpg|png|webp))$/i)?.[1];
  if (!storedName || basename(storedName) !== storedName) return;
  try {
    await unlink(resolve(uploadDirectory, storedName));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

app.get('/api/health', asyncHandler(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));

app.post('/api/auth/register', asyncHandler(async (req, res) => {
  const { full_name, email, password, phone_number, role = 'STUDENT' } = req.body;
  if (typeof full_name !== 'string' || !full_name.trim() || typeof email !== 'string' || !email.trim() || typeof password !== 'string' || password.length < 8) return res.status(400).json({ message: 'Nama, email, dan kata sandi minimal 8 karakter wajib diisi.' });
  if (!['STUDENT', 'OWNER'].includes(role)) return res.status(400).json({ message: 'Pendaftaran hanya tersedia untuk mahasiswa dan pemilik kos.' });
  const hash = await bcrypt.hash(password, 10);
  try {
    const [result] = await pool.execute(
      'INSERT INTO users (full_name, email, password, phone_number, role, is_verified) VALUES (?, ?, ?, ?, ?, ?)',
      [full_name.trim(), email.trim().toLowerCase(), hash, phone_number || null, role, role === 'STUDENT']
    );
    return sendToken(res, { user_id: result.insertId, full_name, email, role });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Email sudah terdaftar.' });
    throw error;
  }
}));

const loginHandler = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) return res.status(400).json({ message: 'Email dan kata sandi wajib diisi.' });
  const [rows] = await pool.execute('SELECT user_id, full_name, email, password, role FROM users WHERE email = ?', [email.trim().toLowerCase()]);
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password))) return res.status(401).json({ message: 'Email atau kata sandi salah.' });
  const { password: _password, ...user } = rows[0];
  sendToken(res, user);
});

app.post('/api/login', loginHandler);
app.post('/api/auth/login', loginHandler);

function sendToken(res, user) {
  const token = jwt.sign({ user_id: user.user_id, role: user.role, full_name: user.full_name }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '1d' });
  res.json({ token, user });
}

app.get('/api/houses', asyncHandler(async (req, res) => {
  const where = ["h.verification_status = 'APPROVED'"];
  const args = [];
  if (req.query.category) { where.push('h.category = ?'); args.push(validEnum(req.query.category, ['PUTRA', 'PUTRI', 'CAMPUR'], 'category')); }
  const min = parseNumber(req.query.min_price);
  const max = parseNumber(req.query.max_price);
  if (min !== null && Number.isFinite(min)) { where.push('h.price_per_month >= ?'); args.push(min); }
  if (max !== null && Number.isFinite(max)) { where.push('h.price_per_month <= ?'); args.push(max); }
  if (req.query.security_level) { where.push('z.security_level = ?'); args.push(validEnum(req.query.security_level, ['TINGGI', 'SEDANG', 'RENDAH'], 'security_level')); }
  if (req.query.available_only === 'true') where.push('h.available_rooms > 0');
  if (req.query.search) { where.push('(h.house_name LIKE ? OR h.address LIKE ?)'); args.push(`%${req.query.search}%`, `%${req.query.search}%`); }
  const distance = parseNumber(req.query.max_distance_km);
  if (distance !== null && Number.isFinite(distance)) { where.push(`ST_Distance_Sphere(h.location, ST_GeomFromText('POINT(106.0755 -2.0625)', 4326, 'axis-order=long-lat')) <= ?`); args.push(Math.max(0, distance) * 1000); }
  const [rows] = await pool.execute(`${HOUSE_SELECT} WHERE ${where.join(' AND ')} ORDER BY h.created_at DESC`, args);
  const houses = normalizeGeoRows(rows, { location_geojson: 'location' });
  res.json(await attachFirstPhotos(houses));
}));

app.get('/api/houses/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(`${HOUSE_SELECT} WHERE h.house_id = ? AND h.verification_status = 'APPROVED'`, [req.params.id]);
  if (!rows.length) return res.status(404).json({ message: 'Kos tidak ditemukan.' });
  const house = normalizeGeoRows(rows, { location_geojson: 'location' })[0];
  const [[routes], [reports], [nearestLandmarks], [photos]] = await Promise.all([
    pool.execute(`SELECT route_id, route_name, route_type, road_condition, distance_meters, estimated_minutes, ST_AsGeoJSON(path) AS path_geojson FROM access_routes WHERE house_id = ?`, [req.params.id]),
    pool.execute(`SELECT r.report_id, r.rating_security, r.lighting_score, r.comment, r.report_date, u.full_name FROM security_reports r JOIN users u ON u.user_id = r.user_id WHERE r.house_id = ? AND r.report_type = 'ULASAN' ORDER BY r.report_date DESC`, [req.params.id]),
    pool.execute(
      `SELECT l.landmark_id, l.landmark_name, l.landmark_type,
        ST_AsGeoJSON(l.location) AS location_geojson,
        ST_Distance_Sphere(h.location, l.location) AS distance_meters
       FROM boarding_houses h CROSS JOIN campus_landmarks l
       WHERE h.house_id = ?
       ORDER BY distance_meters ASC LIMIT 3`,
      [req.params.id]
    ),
    pool.execute(`${photoSelect} WHERE house_id = ? ORDER BY photo_id`, [req.params.id])
  ]);
  house.routes = normalizeGeoRows(routes, { path_geojson: 'path' });
  house.reports = reports;
  house.nearest_landmarks = normalizeGeoRows(nearestLandmarks, { location_geojson: 'location' });
  house.photos = photos;
  res.json(house);
}));

app.get('/api/houses/:id/photos', asyncHandler(async (req, res) => {
  const [houses] = await pool.execute("SELECT house_id FROM boarding_houses WHERE house_id = ? AND verification_status = 'APPROVED'", [req.params.id]);
  if (!houses.length) return res.status(404).json({ message: 'Kos tidak ditemukan.' });
  const [photos] = await pool.execute(`${photoSelect} WHERE house_id = ? ORDER BY photo_id`, [req.params.id]);
  res.json(photos);
}));

app.get('/api/zones', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT zone_id, zone_name, security_level, lighting_condition, description, ST_AsGeoJSON(boundary) AS boundary_geojson FROM safe_zones ORDER BY zone_id');
  res.json(normalizeGeoRows(rows, { boundary_geojson: 'boundary' }));
}));

app.get('/api/landmarks', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT landmark_id, landmark_name, landmark_type, ST_AsGeoJSON(location) AS location_geojson FROM campus_landmarks ORDER BY landmark_id');
  res.json(normalizeGeoRows(rows, { location_geojson: 'location' }));
}));

app.get('/api/facilities', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query('SELECT facility_id, facility_name, facility_type, ST_AsGeoJSON(location) AS location_geojson FROM surrounding_facilities ORDER BY facility_type, facility_name');
  res.json(normalizeGeoRows(rows, { location_geojson: 'location' }));
}));

app.post('/api/reports', requireAuth, asyncHandler(async (req, res) => {
  const { house_id, rating_security, lighting_score, comment } = req.body;
  if (!Number.isInteger(Number(house_id)) || ![rating_security, lighting_score].every((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 5)) {
    return res.status(400).json({ message: 'Kos dan nilai keamanan/penerangan (1-5) wajib valid.' });
  }
  const [result] = await pool.execute(
    `INSERT INTO security_reports (house_id, user_id, rating_security, lighting_score, comment)
     SELECT h.house_id, ?, ?, ?, ? FROM boarding_houses h WHERE h.house_id = ? AND h.verification_status = 'APPROVED'`,
    [req.user.user_id, Number(rating_security), Number(lighting_score), comment || '', Number(house_id)]
  );
  if (!result.affectedRows) return res.status(404).json({ message: 'Kos tidak ditemukan atau belum disetujui.' });
  res.status(201).json({ report_id: result.insertId, message: 'Ulasan berhasil dikirim.' });
}));

app.post('/api/security-reports', requireAuth, allowRoles('STUDENT'), asyncHandler(async (req, res) => {
  const houseId = Number(req.body.house_id);
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
  const urgency = req.body.urgency;
  if (!Number.isInteger(houseId) || !title || title.length > 150 || !description || description.length > 2000) {
    return res.status(400).json({ message: 'Kos, judul, dan deskripsi laporan wajib diisi dengan benar.' });
  }
  validEnum(urgency, ['RENDAH', 'SEDANG', 'TINGGI'], 'urgency');
  const [result] = await pool.execute(
    `INSERT INTO security_reports (house_id, user_id, rating_security, lighting_score, comment, report_type, report_title, report_description, urgency, status)
     SELECT h.house_id, ?, 3, 3, ?, 'LAPORAN', ?, ?, ?, 'DIPROSES'
     FROM boarding_houses h WHERE h.house_id = ? AND h.verification_status = 'APPROVED'`,
    [req.user.user_id, description, title, description, urgency, houseId]
  );
  if (!result.affectedRows) return res.status(404).json({ message: 'Kos tidak ditemukan atau belum disetujui.' });
  res.status(201).json({ report_id: result.insertId, message: 'Laporan keamanan berhasil dikirim.' });
}));

app.post('/api/bookings', requireAuth, allowRoles('STUDENT'), asyncHandler(async (req, res) => {
  const { house_id, survey_date, notes = '' } = req.body;
  const houseId = Number(house_id);
  const parsedDate = typeof survey_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(survey_date)
    ? new Date(`${survey_date}T00:00:00.000Z`)
    : null;
  if (!Number.isInteger(houseId) || !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== survey_date) {
    return res.status(400).json({ message: 'Kos dan tanggal survey wajib diisi dengan benar.' });
  }
  if (survey_date < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ message: 'Tanggal survey tidak boleh di masa lalu.' });
  }
  const [result] = await pool.execute(
    `INSERT INTO booking_requests (house_id, student_id, survey_date, notes)
     SELECT house_id, ?, ?, ? FROM boarding_houses
     WHERE house_id = ? AND verification_status = 'APPROVED' AND available_rooms > 0`,
    [req.user.user_id, survey_date, String(notes).trim(), houseId]
  );
  if (!result.affectedRows) return res.status(409).json({ message: 'Kos tidak tersedia untuk pengajuan survey.' });
  res.status(201).json({ booking_id: result.insertId, status: 'MENUNGGU_ADMIN', message: 'Pengajuan survey dikirim kepada Admin.' });
}));

app.get('/api/bookings/my', requireAuth, allowRoles('STUDENT'), asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT b.booking_id, b.house_id, h.house_name,
      DATE_FORMAT(b.survey_date, '%Y-%m-%d') AS survey_date,
      b.notes, b.status, b.admin_reply, b.is_read_by_user, b.created_at
     FROM booking_requests b
     JOIN boarding_houses h ON h.house_id = b.house_id
     WHERE b.student_id = ?
     ORDER BY b.created_at DESC, b.booking_id DESC`,
    [req.user.user_id]
  );
  res.json(rows);
}));

app.patch('/api/bookings/my/mark-read', requireAuth, allowRoles('STUDENT'), asyncHandler(async (req, res) => {
  const [result] = await pool.execute(
    'UPDATE booking_requests SET is_read_by_user = 1 WHERE student_id = ? AND is_read_by_user = 0',
    [req.user.user_id]
  );
  res.json({ updated_count: result.affectedRows, message: 'Notifikasi pengajuan telah ditandai sudah dibaca.' });
}));

app.get('/api/admin/bookings', requireAuth, allowRoles('ADMIN'), asyncRoute(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT b.booking_id, b.house_id, b.student_id, DATE_FORMAT(b.survey_date, '%Y-%m-%d') AS survey_date,
      b.notes, b.status, b.admin_reply, b.is_read_by_user, b.created_at,
      h.house_name, h.address, u.full_name AS student_name, u.email AS student_email, u.phone_number AS student_phone
     FROM booking_requests b
     JOIN boarding_houses h ON h.house_id = b.house_id
     JOIN users u ON u.user_id = b.student_id
     ORDER BY FIELD(b.status, 'MENUNGGU_ADMIN', 'DISETUJUI', 'DITOLAK'), b.survey_date ASC, b.created_at DESC`
  );
  res.json(rows);
}));

app.patch('/api/admin/bookings/:id', requireAuth, allowRoles('ADMIN'), asyncRoute(async (req, res) => {
  const hasStatus = Object.prototype.hasOwnProperty.call(req.body, 'status');
  const hasReply = Object.prototype.hasOwnProperty.call(req.body, 'admin_reply');
  if (!hasStatus && !hasReply) return res.status(400).json({ message: 'Status atau pesan balasan wajib disertakan.' });
  const status = hasStatus && ['DISETUJUI', 'DITOLAK'].includes(req.body.status) ? req.body.status : null;
  if (hasStatus && !status) return res.status(400).json({ message: 'Status harus DISETUJUI atau DITOLAK.' });
  let adminReply = null;
  if (hasReply) {
    if (typeof req.body.admin_reply !== 'string' || req.body.admin_reply.length > 2000) {
      return res.status(400).json({ message: 'Pesan balasan harus berupa teks maksimal 2000 karakter.' });
    }
    adminReply = req.body.admin_reply.trim() || null;
  }
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId) || bookingId < 1) return res.status(400).json({ message: 'ID pengajuan tidak valid.' });
  const updates = [];
  const values = [];
  if (hasStatus) { updates.push('status = ?'); values.push(status); }
  if (hasReply) { updates.push('admin_reply = ?'); values.push(adminReply); }
  updates.push('is_read_by_user = 0');
  const [result] = await pool.execute(
    `UPDATE booking_requests SET ${updates.join(', ')} WHERE booking_id = ?`,
    [...values, bookingId]
  );
  if (!result.affectedRows) {
    const [[booking]] = await pool.execute('SELECT booking_id, status FROM booking_requests WHERE booking_id = ?', [bookingId]);
    if (!booking) return res.status(404).json({ message: 'Pengajuan booking tidak ditemukan.' });
    return res.json({ message: 'Pembaruan pengajuan berhasil dikirim kepada mahasiswa.', status: booking.status });
  }
  const [[booking]] = await pool.execute('SELECT status FROM booking_requests WHERE booking_id = ?', [bookingId]);
  res.json({ message: 'Pembaruan pengajuan berhasil dikirim kepada mahasiswa.', status: booking.status });
}));

app.get('/api/owner/houses', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(`${HOUSE_SELECT} WHERE h.owner_id = ? ORDER BY h.created_at DESC`, [req.user.user_id]);
  const houses = normalizeGeoRows(rows, { location_geojson: 'location' });
  if (houses.length) {
    const houseIds = houses.map((house) => house.house_id);
    const placeholders = houseIds.map(() => '?').join(', ');
    const [[routes], [photos]] = await Promise.all([
      pool.execute(
        `SELECT r.house_id, r.route_id, r.route_name, r.route_type, r.road_condition, r.distance_meters, r.estimated_minutes,
          ST_AsGeoJSON(r.path) AS path_geojson
         FROM access_routes r WHERE r.house_id IN (${placeholders}) ORDER BY r.route_id`,
        houseIds
      ),
      pool.execute(`${photoSelect} WHERE house_id IN (${placeholders}) ORDER BY photo_id`, houseIds)
    ]);
    const routesByHouse = new Map();
    for (const route of normalizeGeoRows(routes, { path_geojson: 'path' })) {
      if (!routesByHouse.has(route.house_id)) routesByHouse.set(route.house_id, []);
      routesByHouse.get(route.house_id).push(route);
    }
    const photosByHouse = new Map();
    for (const photo of photos) {
      if (!photosByHouse.has(photo.house_id)) photosByHouse.set(photo.house_id, []);
      photosByHouse.get(photo.house_id).push(photo);
    }
    for (const house of houses) {
      house.routes = routesByHouse.get(house.house_id) || [];
      house.photos = photosByHouse.get(house.house_id) || [];
    }
  }
  res.json(houses);
}));

app.get('/api/owner/houses/:id/photos', requireAuth, allowRoles('OWNER'), requireOwnerHouse, asyncHandler(async (req, res) => {
  const [photos] = await pool.execute(`${photoSelect} WHERE house_id = ? ORDER BY photo_id`, [req.params.id]);
  res.json(photos);
}));

app.post('/api/owner/houses/:id/photos', requireAuth, allowRoles('OWNER'), requireOwnerHouse, imageUpload.array('photos', 10), asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ message: 'Pilih setidaknya satu foto untuk diunggah.' });
  let captions;
  try {
    captions = JSON.parse(req.body.captions || '[]');
  } catch {
    return res.status(400).json({ message: 'Keterangan foto tidak valid.' });
  }
  if (!Array.isArray(captions) || captions.length !== files.length || captions.some((caption) => typeof caption !== 'string' || !caption.trim() || caption.trim().length > 120)) {
    return res.status(400).json({ message: 'Tambahkan keterangan maksimal 120 karakter untuk setiap foto.' });
  }

  const imageTypes = files.map((file) => detectImageExtension(file.buffer));
  if (imageTypes.some((extension) => !extension)) return res.status(400).json({ message: 'Isi file bukan gambar JPG, PNG, atau WEBP yang valid.' });

  const storedFiles = [];
  try {
    for (const [index, file] of files.entries()) {
      const fileName = `${randomUUID()}.${imageTypes[index]}`;
      const filePath = resolve(uploadDirectory, fileName);
      await writeFile(filePath, file.buffer, { flag: 'wx' });
      storedFiles.push({ filePath, photoUrl: `/uploads/${fileName}`, caption: captions[index].trim() });
    }
    const photos = await inTransaction(async (connection) => {
      const insertedPhotos = [];
      for (const stored of storedFiles) {
        const [result] = await connection.execute(
          'INSERT INTO kos_photos (house_id, photo_url, caption) VALUES (?, ?, ?)',
          [req.params.id, stored.photoUrl, stored.caption]
        );
        insertedPhotos.push({ photo_id: result.insertId, house_id: Number(req.params.id), photo_url: stored.photoUrl, caption: stored.caption });
      }
      return insertedPhotos;
    });
    res.status(201).json({ photos, message: 'Foto detail berhasil diunggah.' });
  } catch (error) {
    await Promise.all(storedFiles.map(async (stored) => {
      try { await unlink(stored.filePath); }
      catch (cleanupError) { if (cleanupError.code !== 'ENOENT') console.error('Gagal membersihkan file foto setelah upload gagal:', cleanupError); }
    }));
    throw error;
  }
}));

app.delete('/api/owner/houses/:id/photos/:photoId', requireAuth, allowRoles('OWNER'), requireOwnerHouse, asyncHandler(async (req, res) => {
  const [photos] = await pool.execute(
    'SELECT photo_url FROM kos_photos WHERE photo_id = ? AND house_id = ?',
    [req.params.photoId, req.params.id]
  );
  if (!photos.length) return res.status(404).json({ message: 'Foto tidak ditemukan untuk kos ini.' });
  await pool.execute('DELETE FROM kos_photos WHERE photo_id = ? AND house_id = ?', [req.params.photoId, req.params.id]);
  await removeStoredPhoto(photos[0].photo_url);
  res.json({ message: 'Foto detail dihapus.' });
}));

app.post('/api/owner/houses', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const house = parseHouse(req.body);
  const result = await inTransaction(async (connection) => {
    const [insert] = await connection.execute(
      `INSERT INTO boarding_houses (owner_id, zone_id, house_name, address, category, price_per_month, total_rooms, available_rooms, facilities, photo_url, verification_status, location)
       VALUES (?, (SELECT zone_id FROM safe_zones WHERE ST_Contains(boundary, ${pointExpression}) LIMIT 1), ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ${pointExpression})`,
      [req.user.user_id, house.location_wkt, house.house_name, house.address, house.category, house.price_per_month, house.total_rooms, house.available_rooms, house.facilities || '', house.photo_url || null, house.location_wkt]
    );
    await saveRoutes(connection, insert.insertId, req.body.routes || []);
    return insert.insertId;
  });
  res.status(201).json({ house_id: result, verification_status: 'PENDING', message: 'Kos diajukan untuk moderasi.' });
}));

app.put('/api/owner/houses/:id', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const house = parseHouse(req.body);
  await inTransaction(async (connection) => {
    const [existing] = await connection.execute('SELECT house_id FROM boarding_houses WHERE house_id = ? AND owner_id = ?', [req.params.id, req.user.user_id]);
    if (!existing.length) { const error = new Error('Kos tidak ditemukan atau bukan milik Anda.'); error.status = 404; throw error; }
    await connection.execute(
      `UPDATE boarding_houses SET zone_id = (SELECT zone_id FROM safe_zones WHERE ST_Contains(boundary, ${pointExpression}) LIMIT 1),
       house_name = ?, address = ?, category = ?, price_per_month = ?, total_rooms = ?, available_rooms = ?, facilities = ?, photo_url = ?, location = ${pointExpression}, verification_status = 'PENDING'
       WHERE house_id = ? AND owner_id = ?`,
      [house.location_wkt, house.house_name, house.address, house.category, house.price_per_month, house.total_rooms, house.available_rooms, house.facilities || '', house.photo_url || null, house.location_wkt, req.params.id, req.user.user_id]
    );
    await connection.execute('DELETE FROM access_routes WHERE house_id = ?', [req.params.id]);
    await saveRoutes(connection, Number(req.params.id), req.body.routes || []);
  });
  res.json({ message: 'Perubahan disimpan dan menunggu moderasi.' });
}));

app.patch('/api/owner/houses/:id/availability', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const availableRooms = Number(req.body.available_rooms);
  if (!Number.isInteger(availableRooms) || availableRooms < 0) {
    return res.status(400).json({ message: 'Jumlah kamar tersedia harus berupa bilangan bulat nol atau lebih.' });
  }
  const [[house]] = await pool.execute(
    'SELECT total_rooms FROM boarding_houses WHERE house_id = ? AND owner_id = ?',
    [req.params.id, req.user.user_id]
  );
  if (!house) return res.status(404).json({ message: 'Kos tidak ditemukan atau bukan milik Anda.' });
  if (availableRooms > house.total_rooms) {
    return res.status(400).json({ message: 'Jumlah kamar tersedia tidak boleh melebihi total kamar.' });
  }
  await pool.execute(
    'UPDATE boarding_houses SET available_rooms = ? WHERE house_id = ? AND owner_id = ?',
    [availableRooms, req.params.id, req.user.user_id]
  );
  res.json({ message: 'Jumlah kamar tersedia diperbarui.', available_rooms: availableRooms });
}));

app.delete('/api/owner/houses/:id', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const [photos] = await pool.execute(
    `SELECT p.photo_url FROM kos_photos p
     JOIN boarding_houses h ON h.house_id = p.house_id
     WHERE h.house_id = ? AND h.owner_id = ?`,
    [req.params.id, req.user.user_id]
  );
  const [result] = await pool.execute('DELETE FROM boarding_houses WHERE house_id = ? AND owner_id = ?', [req.params.id, req.user.user_id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Kos tidak ditemukan atau bukan milik Anda.' });
  await Promise.all(photos.map((photo) => removeStoredPhoto(photo.photo_url)));
  res.json({ message: 'Kos berhasil dihapus.' });
}));

async function saveRoutes(connection, houseId, routes) {
  for (const route of routes) {
    const path = lineWkt(route.path);
    const type = validEnum(route.route_type || 'JALAN_KAKI', ['JALAN_KAKI', 'KENDARAAN'], 'route_type');
    const speed = type === 'KENDARAAN' ? 400 : 80;
    const metricLine = `ST_Transform(${lineExpression}, 3857)`;
    await connection.execute(
      `INSERT INTO access_routes (house_id, route_name, route_type, distance_meters, estimated_minutes, path)
       VALUES (?, ?, ?, ST_Length(${metricLine}), CEIL(ST_Length(${metricLine}) / ?), ${lineExpression})`,
      [houseId, route.route_name || 'Rute utama', type, path, path, speed, path]
    );
  }
}

app.get('/api/admin/stats', requireAuth, allowRoles('ADMIN'), asyncHandler(async (_req, res) => {
  const [[zoneStats], [categoryStats], [rooms], [reports], [totals]] = await Promise.all([
    pool.query(`SELECT z.zone_id, z.zone_name, z.security_level, COUNT(h.house_id) AS house_count FROM safe_zones z LEFT JOIN boarding_houses h ON h.zone_id = z.zone_id AND h.verification_status = 'APPROVED' GROUP BY z.zone_id`),
    pool.query(`SELECT category, COUNT(*) AS house_count FROM boarding_houses WHERE verification_status = 'APPROVED' GROUP BY category`),
    pool.query(`SELECT COALESCE(SUM(available_rooms), 0) AS available_rooms FROM boarding_houses WHERE verification_status = 'APPROVED'`),
    pool.query("SELECT COUNT(*) AS report_count FROM security_reports WHERE report_type = 'LAPORAN'"),
    pool.query(`SELECT COUNT(*) AS house_count FROM boarding_houses WHERE verification_status = 'APPROVED'`)
  ]);
  const [[bookingStats]] = await pool.query(
    `SELECT COUNT(*) AS booking_count,
      COALESCE(SUM(status = 'MENUNGGU_ADMIN'), 0) AS pending_bookings FROM booking_requests`
  );
  res.json({ zones: zoneStats, categories: categoryStats, available_rooms: rooms[0].available_rooms, report_count: reports[0].report_count, approved_houses: totals[0].house_count, ...bookingStats });
}));

app.get('/api/admin/houses', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const status = req.query.status;
  const where = status ? 'WHERE h.verification_status = ?' : '';
  const [rows] = await pool.execute(`${HOUSE_SELECT} ${where} ORDER BY FIELD(h.verification_status, 'PENDING', 'REJECTED', 'APPROVED'), h.created_at DESC`, status ? [validEnum(status, ['PENDING', 'APPROVED', 'REJECTED'], 'status')] : []);
  res.json(normalizeGeoRows(rows, { location_geojson: 'location' }));
}));

app.get('/api/owner/security-reports', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT r.report_id, r.report_title, r.report_description, r.urgency, r.status, r.report_date,
      r.owner_notice, r.owner_notified_at, r.owner_notice_read, h.house_name, h.address
     FROM security_reports r
     JOIN boarding_houses h ON h.house_id = r.house_id
     WHERE h.owner_id = ? AND r.report_type = 'LAPORAN'
       AND r.owner_notice IS NOT NULL AND r.owner_notice <> ''
     ORDER BY r.owner_notified_at DESC, r.report_date DESC`,
    [req.user.user_id]
  );
  res.json(rows);
}));

app.patch('/api/owner/security-reports/:id/read', requireAuth, allowRoles('OWNER'), asyncHandler(async (req, res) => {
  const [result] = await pool.execute(
    `UPDATE security_reports r
     JOIN boarding_houses h ON h.house_id = r.house_id
     SET r.owner_notice_read = TRUE
     WHERE r.report_id = ? AND h.owner_id = ? AND r.report_type = 'LAPORAN'
       AND r.owner_notice IS NOT NULL AND r.owner_notice <> ''`,
    [req.params.id, req.user.user_id]
  );
  if (!result.affectedRows) {
    const [rows] = await pool.execute(
      `SELECT r.report_id FROM security_reports r
       JOIN boarding_houses h ON h.house_id = r.house_id
       WHERE r.report_id = ? AND h.owner_id = ? AND r.report_type = 'LAPORAN'
         AND r.owner_notice IS NOT NULL AND r.owner_notice <> ''`,
      [req.params.id, req.user.user_id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Pemberitahuan tidak ditemukan.' });
  }
  res.json({ message: 'Pemberitahuan ditandai sudah dibaca.' });
}));

app.get('/api/admin/security-reports', requireAuth, allowRoles('ADMIN'), asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT r.report_id, r.report_title, r.report_description, r.urgency, r.status, r.report_date,
      r.owner_notice, r.owner_notified_at, r.owner_notice_read,
      h.house_id, h.house_name, property_owner.full_name AS owner_name, property_owner.email AS owner_email,
      u.full_name AS student_name, u.email AS student_email
     FROM security_reports r
     JOIN boarding_houses h ON h.house_id = r.house_id
     JOIN users property_owner ON property_owner.user_id = h.owner_id
     JOIN users u ON u.user_id = r.user_id
     WHERE r.report_type = 'LAPORAN'
     ORDER BY FIELD(r.status, 'DIPROSES', 'SELESAI'), r.report_date DESC`
  );
  res.json(rows);
}));

app.patch('/api/admin/security-reports/:id', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const hasNotice = Object.prototype.hasOwnProperty.call(req.body, 'owner_notice');
  const status = req.body.status === undefined ? undefined : validEnum(req.body.status, ['DIPROSES', 'SELESAI'], 'status');
  if (!hasNotice && !status) return res.status(400).json({ message: 'Status atau pesan pemberitahuan wajib diisi.' });
  let result;
  if (hasNotice) {
    const ownerNotice = typeof req.body.owner_notice === 'string' ? req.body.owner_notice.trim() : '';
    if (!ownerNotice || ownerNotice.length > 2000) return res.status(400).json({ message: 'Pesan pemberitahuan wajib diisi dan maksimal 2000 karakter.' });
    [result] = await pool.execute(
      `UPDATE security_reports
       SET status = ?, owner_notice = ?, owner_notified_at = CURRENT_TIMESTAMP, owner_notice_read = FALSE
       WHERE report_id = ? AND report_type = 'LAPORAN'`,
      [status || 'DIPROSES', ownerNotice, req.params.id]
    );
  } else {
    [result] = await pool.execute(
      "UPDATE security_reports SET status = ? WHERE report_id = ? AND report_type = 'LAPORAN'",
      [status, req.params.id]
    );
  }
  if (!result.affectedRows) {
    const [rows] = await pool.execute(
      "SELECT report_id FROM security_reports WHERE report_id = ? AND report_type = 'LAPORAN'",
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Laporan keamanan tidak ditemukan.' });
  }
  if (hasNotice) return res.json({ message: `Pemberitahuan berhasil dikirim kepada pemilik kos. Status laporan menjadi ${status === 'SELESAI' ? 'Selesai' : 'Diproses'}.` });
  res.json({ message: `Status laporan diperbarui menjadi ${status === 'SELESAI' ? 'Selesai' : 'Diproses'}.` });
}));

app.patch('/api/admin/houses/:id/verify', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const status = validEnum(req.body.verification_status, ['APPROVED', 'REJECTED'], 'verification_status');
  const [result] = await pool.execute('UPDATE boarding_houses SET verification_status = ? WHERE house_id = ?', [status, req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Kos tidak ditemukan.' });
  res.json({ message: `Kos ${status === 'APPROVED' ? 'disetujui' : 'ditolak'}.` });
}));

app.post('/api/admin/zones', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const { zone_name, security_level, lighting_condition, description, boundary } = req.body;
  validEnum(security_level, ['TINGGI', 'SEDANG', 'RENDAH'], 'security_level');
  validEnum(lighting_condition, ['BAIK', 'MINIM', 'GELAP'], 'lighting_condition');
  const [result] = await pool.execute(`INSERT INTO safe_zones (zone_name, security_level, lighting_condition, description, boundary) VALUES (?, ?, ?, ?, ${polygonExpression})`,
    [zone_name, security_level, lighting_condition, description || '', polygonWkt(boundary)]);
  res.status(201).json({ zone_id: result.insertId });
}));

app.put('/api/admin/zones/:id', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const { zone_name, security_level, lighting_condition, description, boundary } = req.body;
  validEnum(security_level, ['TINGGI', 'SEDANG', 'RENDAH'], 'security_level');
  validEnum(lighting_condition, ['BAIK', 'MINIM', 'GELAP'], 'lighting_condition');
  const [result] = await pool.execute(`UPDATE safe_zones SET zone_name = ?, security_level = ?, lighting_condition = ?, description = ?, boundary = ${polygonExpression} WHERE zone_id = ?`,
    [zone_name, security_level, lighting_condition, description || '', polygonWkt(boundary), req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Zona tidak ditemukan.' });
  res.json({ message: 'Zona diperbarui.' });
}));

app.delete('/api/admin/zones/:id', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  try {
    const [result] = await pool.execute('DELETE FROM safe_zones WHERE zone_id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Zona tidak ditemukan.' });
    res.json({ message: 'Zona dihapus.' });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'Zona masih digunakan kos dan tidak dapat dihapus.' });
    throw error;
  }
}));

app.post('/api/admin/landmarks', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const { landmark_name, landmark_type, location } = req.body;
  validEnum(landmark_type, ['GERBANG_KAMPUS', 'FAKULTAS', 'POS_KEAMANAN', 'FASILITAS_UMUM'], 'landmark_type');
  const [result] = await pool.execute(`INSERT INTO campus_landmarks (landmark_name, landmark_type, location) VALUES (?, ?, ${pointExpression})`, [landmark_name, landmark_type, pointWkt(location)]);
  res.status(201).json({ landmark_id: result.insertId });
}));

app.delete('/api/admin/landmarks/:id', requireAuth, allowRoles('ADMIN'), asyncHandler(async (req, res) => {
  const [result] = await pool.execute('DELETE FROM campus_landmarks WHERE landmark_id = ?', [req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Landmark tidak ditemukan.' });
  res.json({ message: 'Landmark dihapus.' });
}));

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'Ukuran setiap foto maksimal 5 MB.' : 'Maksimal 10 foto per unggahan.';
    return res.status(status).json({ message });
  }
  const status = error.status || (error.message?.includes('tidak valid') || error.message?.includes('wajib') || error.message?.includes('harus') ? 400 : 500);
  res.status(status).json({ message: status === 500 ? 'Terjadi kesalahan pada server.' : error.message });
});

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET belum disetel. Salin .env.example menjadi .env dan isi rahasia JWT.');
  process.exit(1);
}
app.listen(port, () => console.log(`WebGIS UBB API berjalan di http://localhost:${port}`));
