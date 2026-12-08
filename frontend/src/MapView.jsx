import { useEffect, useRef, useState } from 'react';
import { CircleMarker, LayersControl, MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { Layers2, Map as MapIcon, Minus, Plus, Satellite } from 'lucide-react';
import L from 'leaflet';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.css';
import 'react-leaflet-cluster/dist/assets/MarkerCluster.Default.css';

const CENTER = [-2.0625, 106.0755];
const zoneColors = { TINGGI: '#29966f', SEDANG: '#e4a927', RENDAH: '#df5e5e' };
const houseColors = { PUTRA: '#3b82f6', PUTRI: '#ec4899', CAMPUR: '#8b5cf6' };
const facilityTypes = [
  { value: 'WARUNG_MAKAN', label: 'Warung makan', emoji: '🍜', color: '#f97316' },
  { value: 'LAUNDRY', label: 'Laundry', emoji: '🧺', color: '#0ea5e9' },
  { value: 'MINIMARKET_ATM', label: 'Minimarket / ATM', emoji: '🏧', color: '#8b5cf6' }
];
const basemaps = {
  light: {
    name: 'Modern light',
    icon: Layers2,
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors'
  },
  satellite: {
    name: 'Satelit',
    icon: Satellite,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri'
  },
  streets: {
    name: 'OpenStreetMap DE',
    icon: MapIcon,
    url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors'
  }
};

function MapClick({ onClick }) {
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;
  useMapEvents({ click: (event) => onClickRef.current?.([event.latlng.lng, event.latlng.lat]) });
  return null;
}

function Focus({ location, selectedId, markerRefs, focusRequest }) {
  const map = useMap();
  const longitude = location?.coordinates?.[0];
  const latitude = location?.coordinates?.[1];
  useEffect(() => {
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      const target = L.latLng(latitude, longitude);
      const selectedMarker = markerRefs.current.get(selectedId);
      markerRefs.current.forEach((marker, id) => {
        if (id !== selectedId) marker.closePopup();
      });
      map.closePopup();
      const openPopup = () => selectedMarker?.openPopup();
      if (map.getZoom() !== 19 || !map.getCenter().equals(target)) {
        map.once('moveend', openPopup);
        map.flyTo(target, 19, { duration: 1.2 });
      } else {
        openPopup();
      }
    } else {
      markerRefs.current.forEach((marker) => marker.closePopup());
    }
  }, [latitude, longitude, map, markerRefs, selectedId, focusRequest]);
  return null;
}

function ZoomButtons({ detailOpen }) {
  const map = useMap();
  return (
    <div
      className="map-zoom-controls absolute top-[84px] z-[650] flex -translate-x-1/2 items-center gap-1 rounded-xl border border-white/70 bg-white/90 p-1 shadow-lg backdrop-blur-xl transition-all duration-300"
      style={{ left: detailOpen ? 'calc(50% - min(220px, 25vw))' : '50%' }}
      aria-label="Kontrol zoom peta"
    >
      <button type="button" aria-label="Perbesar peta" title="Perbesar" onClick={() => map.zoomIn()} className="grid h-8 w-8 place-items-center rounded-lg text-ink transition-all duration-300 hover:bg-mint hover:text-forest"><Plus size={17} /></button>
      <button type="button" aria-label="Perkecil peta" title="Perkecil" onClick={() => map.zoomOut()} className="grid h-8 w-8 place-items-center rounded-lg text-ink transition-all duration-300 hover:bg-mint hover:text-forest"><Minus size={17} /></button>
    </div>
  );
}

function BasemapSwitcher({ current, onChange }) {
  return (
    <div className="absolute right-3 top-[82px] z-[1000] flex items-center gap-1 rounded-2xl border border-white/60 bg-white/80 p-1.5 shadow-lg shadow-ink/10 backdrop-blur-xl md:right-5 md:top-[84px]">
      {Object.entries(basemaps).map(([key, item]) => {
        const Icon = item.icon;
        return (
          <button key={key} type="button" onClick={() => onChange(key)} title={item.name} aria-pressed={current === key}
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[10px] font-bold transition-all duration-300 ${current === key ? 'bg-forest text-white shadow-sm' : 'text-slate-500 hover:bg-mint hover:text-forest'}`}>
            <Icon size={14} /><span className="hidden sm:inline">{item.name}</span>
          </button>
        );
      })}
    </div>
  );
}

const landmarkEmojis = {
  GERBANG_KAMPUS: '🏛️',
  FAKULTAS: '🎓',
  POS_KEAMANAN: '🛡️',
  FASILITAS_UMUM: '🛒'
};

const landmarkIcon = (emoji) => L.divIcon({
  className: 'landmark-icon',
  html: `<span>${emoji}</span>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17]
});

const facilityIcon = (emoji, color) => L.divIcon({
  className: 'facility-icon',
  html: `<span style="--facility-color:${color}">${emoji}</span>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17]
});

export default function MapView({
  houses = [], zones = [], landmarks = [], facilities = [], selected, selectedId,
  route, onSelectHouse, onMapClick, className = '', height = '100%', detailOpen = false, focusRequest = 0
}) {
  const [basemap, setBasemap] = useState('light');
  const [visibleFacilityTypes, setVisibleFacilityTypes] = useState(facilityTypes.map(({ value }) => value));
  const houseMarkerRefs = useRef(new Map());
  const activeBasemap = basemaps[basemap];
  return (
    <MapContainer center={CENTER} zoom={15} maxZoom={22} scrollWheelZoom zoomControl={false} className={className} style={{ height, width: '100%' }}>
      <TileLayer key={basemap} attribution={activeBasemap.attribution} url={activeBasemap.url} maxZoom={22} maxNativeZoom={19} />
      <BasemapSwitcher current={basemap} onChange={setBasemap} />
      <ZoomButtons detailOpen={detailOpen} />
      {facilities.length > 0 && <div className="absolute right-3 top-[142px] z-[1000] rounded-xl border border-white/70 bg-white/90 p-2.5 shadow-lg backdrop-blur-xl md:right-5">
        <p className="mb-1.5 text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Layer fasilitas</p>
        <div className="flex flex-col gap-1">
          {facilityTypes.map((type) => <label key={type.value} className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold text-slate-600">
            <input type="checkbox" checked={visibleFacilityTypes.includes(type.value)} onChange={(event) => setVisibleFacilityTypes((current) => event.target.checked ? [...current, type.value] : current.filter((value) => value !== type.value))} className="accent-forest" />
            <span>{type.emoji}</span>{type.label}
          </label>)}
        </div>
      </div>}
      <LayersControl position="bottomright">
        <LayersControl.Overlay checked name="Zona keamanan">
          <>
            {zones.map((zone) => {
              const points = zone.boundary?.coordinates?.[0]?.map(([lng, lat]) => [lat, lng]) || [];
              if (!points.length) return null;
              return (
                <Polygon
                  key={zone.zone_id}
                  positions={points}
                  interactive={!onMapClick}
                  pathOptions={{
                    color: zoneColors[zone.security_level],
                    fillColor: zoneColors[zone.security_level],
                    fillOpacity: 0.19,
                    weight: 2
                  }}
                >
                  {!onMapClick && (
                    <Popup>
                      <strong>{zone.zone_name}</strong><br />
                      Keamanan: {zone.security_level}<br />
                      Penerangan: {zone.lighting_condition}<br />
                      {zone.description}
                    </Popup>
                  )}
                </Polygon>
              );
            })}
          </>
        </LayersControl.Overlay>
        <LayersControl.Overlay checked name="Lokasi kos">
          <MarkerClusterGroup chunkedLoading showCoverageOnHover={false} spiderfyOnMaxZoom>
            {houses.map((house) => {
              const coords = house.location?.coordinates;
              if (!coords) return null;
              const categoryColor = houseColors[house.category] || '#23644f';
              return (
                <Marker
                  key={house.house_id}
                  position={[coords[1], coords[0]]}
                  icon={L.divIcon({
                    className: `house-pin-wrap ${selectedId === house.house_id ? 'is-selected' : ''}`,
                    html: `<span class="house-pin" style="--marker-color:${categoryColor}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7M5.5 9v11h13V9M9.5 20v-6h5v6" /></svg><i class="house-pin-dot"></i></span>`,
                    iconSize: [38, 38],
                    iconAnchor: [19, 19]
                  })}
                  ref={(marker) => {
                    if (marker) houseMarkerRefs.current.set(house.house_id, marker);
                    else houseMarkerRefs.current.delete(house.house_id);
                  }}
                  eventHandlers={{ click: () => onSelectHouse?.(house.house_id) }}
                >
                  <Tooltip direction="top" offset={[0, -15]}>{house.house_name}</Tooltip>
                  <Popup>
                    <strong>{house.house_name}</strong><br />
                    Rp {Number(house.price_per_month || 0).toLocaleString('id-ID')} / bulan
                  </Popup>
                </Marker>
              );
            })}
          </MarkerClusterGroup>
        </LayersControl.Overlay>
        <LayersControl.Overlay checked name="Fasilitas kampus">
          <>
            {landmarks.map((landmark) => {
              const coords = landmark.location?.coordinates;
              if (!coords) return null;
              return (
                <Marker key={landmark.landmark_id} position={[coords[1], coords[0]]} icon={landmarkIcon(landmarkEmojis[landmark.landmark_type] || '📍')}>
                  <Popup><strong>{landmark.landmark_name}</strong><br />{landmark.landmark_type.replaceAll('_', ' ')}</Popup>
                </Marker>
              );
            })}
          </>
        </LayersControl.Overlay>
      </LayersControl>
      {facilities.filter((facility) => visibleFacilityTypes.includes(facility.facility_type)).map((facility) => {
        const coords = facility.location?.coordinates;
        const type = facilityTypes.find(({ value }) => value === facility.facility_type);
        if (!coords || !type) return null;
        return <Marker key={facility.facility_id} position={[coords[1], coords[0]]} icon={facilityIcon(type.emoji, type.color)}>
          <Popup><strong>{facility.facility_name}</strong><br />{type.label}</Popup>
        </Marker>;
      })}
      {route?.coordinates && <Polyline positions={route.coordinates.map(([lng, lat]) => [lat, lng])} pathOptions={{ className: 'route-dash-animated', color: '#23644f', weight: 5, dashArray: '9 10', lineCap: 'round' }}>
        <Popup><strong>{route.route_name || 'Rute ke Gerbang Utama UBB'}</strong><br />{Math.round(Number(route.distance_meters) || 0)} m · {(Number(route.distance_meters || 0) / 1000).toFixed(2)} km<br />Jalan kaki ±{route.walking_minutes ?? route.estimated_minutes ?? '—'} menit · Motor ±{route.motorcycle_minutes ?? '—'} menit<br />Kondisi jalan: {route.isEstimated ? 'rute jalan belum dipetakan' : (route.road_condition || 'belum tercatat').replaceAll('_', ' ')}</Popup>
        {route.showInfo && <Tooltip permanent direction="center" opacity={0.96} className="route-info-tooltip">
          <strong>Gerbang Utama UBB</strong><br />
          Jarak {Math.round(Number(route.distance_meters) || 0)} m · {(Number(route.distance_meters || 0) / 1000).toFixed(2)} km<br />
          Jalan kaki ±{route.walking_minutes ?? route.estimated_minutes ?? '—'} menit · Motor ±{route.motorcycle_minutes ?? '—'} menit
          {route.isEstimated && <><br />Garis estimasi langsung · rute jalan belum dipetakan</>}
        </Tooltip>}
      </Polyline>}
      {selected?.coordinates && <CircleMarker center={[selected.coordinates[1], selected.coordinates[0]]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#23644f', fillOpacity: 1 }} />}
      <Focus location={selected} selectedId={selectedId} markerRefs={houseMarkerRefs} focusRequest={focusRequest} />
      <MapClick onClick={onMapClick} />
    </MapContainer>
  );
}