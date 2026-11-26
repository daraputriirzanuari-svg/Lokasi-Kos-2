const coordinate = (value) => Number.isFinite(Number(value));

export function pointWkt(point) {
  const pair = Array.isArray(point) ? point : [point?.lng ?? point?.longitude, point?.lat ?? point?.latitude];
  if (!pair || pair.length < 2 || !coordinate(pair[0]) || !coordinate(pair[1])) {
    throw new Error('Koordinat titik tidak valid; gunakan [longitude, latitude].');
  }
  const [lng, lat] = pair.map(Number);
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) throw new Error('Koordinat berada di luar rentang yang valid.');
  return `POINT(${lng} ${lat})`;
}

export function lineWkt(path) {
  if (!Array.isArray(path) || path.length < 2) throw new Error('Rute harus memiliki minimal dua titik.');
  return `LINESTRING(${path.map((point) => pointWkt(point).slice(6, -1)).join(',')})`;
}

export function polygonWkt(boundary) {
  const raw = Array.isArray(boundary?.[0]?.[0]) ? boundary[0] : boundary;
  if (!Array.isArray(raw) || raw.length < 3) throw new Error('Batas zona harus memiliki minimal tiga titik.');
  const ring = raw.map((point) => {
    const wkt = pointWkt(point);
    return wkt.slice(6, -1);
  });
  if (ring[0] !== ring[ring.length - 1]) ring.push(ring[0]);
  if (ring.length < 4) throw new Error('Poligon tidak valid.');
  return `POLYGON((${ring.join(',')}))`;
}

export function geoJson(value) {
  if (!value) return null;
  return typeof value === 'string' ? JSON.parse(value) : value;
}

export function normalizeGeoRows(rows, columns) {
  return rows.map((row) => {
    const result = { ...row };
    for (const [source, target] of Object.entries(columns)) {
      result[target] = geoJson(result[source]);
      delete result[source];
    }
    return result;
  });
}
