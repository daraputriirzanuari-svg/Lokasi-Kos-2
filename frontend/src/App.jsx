import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, BedDouble, Bell, Building2, Check, ChevronDown, ChevronUp, Clock3,
  Eye, EyeOff, GitCompareArrows, Heart, LocateFixed, LogIn, LogOut, Mail, MapPin, MessageCircle,
  Maximize2, Minus, Plus, Search, Shield, ShieldCheck, SlidersHorizontal, Star, Trash2, X, Minimize2
} from 'lucide-react';
import api, { messageFromError } from './api.js';
import MapView from './MapView.jsx';

const money = (value) => `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
const categoryLabel = { PUTRA: 'Putra', PUTRI: 'Putri', CAMPUR: 'Campur' };
const securityLabel = { TINGGI: 'Aman', SEDANG: 'Cukup aman', RENDAH: 'Perlu perhatian' };
const defaultFilters = { search: '', category: '', min_price: '', max_price: '', security_level: '', available_only: false, max_distance_km: 8 };
const photoOrigin = new URL(import.meta.env.VITE_API_URL || 'http://localhost:5000/api', window.location.origin).origin;
const resolvePhotoUrl = (url) => !url ? '' : /^https?:\/\//i.test(url) ? url : new URL(url, `${photoOrigin}/`).toString();
const houseThumbnailUrl = (house) => house?.image_url || house?.photo_url || house?.photos?.[0]?.photo_url || house?.gallery?.[0]?.photo_url || '';
const maxPhotoSize = 5 * 1024 * 1024;
const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];
const onlyDigits = (value) => String(value ?? '').replace(/\D/g, '');
const formatRupiahInput = (value) => {
  const digits = onlyDigits(value);
  return digits ? Number(digits).toLocaleString('id-ID') : '';
};
const readFavorites = (userId) => {
  try {
    const stored = JSON.parse(localStorage.getItem(`webgis-favorites-${userId || 'guest'}`) || '[]');
    return Array.isArray(stored) ? stored.map(Number).filter(Number.isInteger) : [];
  } catch { return []; }
};

function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('webgis-user')); } catch { return null; }
  });
  const [page, setPage] = useState(() => user?.role === 'OWNER' ? 'owner' : user?.role === 'ADMIN' ? 'admin' : user?.role === 'STUDENT' ? 'map' : 'auth');
  const [houses, setHouses] = useState([]);
  const [zones, setZones] = useState([]);
  const [landmarks, setLandmarks] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedId, setSelectedId] = useState(null);
  const [mapFocusRequest, setMapFocusRequest] = useState(0);
  const [detail, setDetail] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [notice, setNotice] = useState('');
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 768);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [panelWide, setPanelWide] = useState(false);
  const [detailMinimized, setDetailMinimized] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState(() => readFavorites(user?.user_id));
  const [compareIds, setCompareIds] = useState([]);
  const [showCompare, setShowCompare] = useState(false);
  const [bookingHouse, setBookingHouse] = useState(null);
  const [myBookings, setMyBookings] = useState([]);
  const [myBookingsLoading, setMyBookingsLoading] = useState(false);
  const [unreadBookingCount, setUnreadBookingCount] = useState(0);
  const [showMyBookings, setShowMyBookings] = useState(false);

  const flash = useCallback((message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3500);
  }, []);

  const loadMapData = useCallback(async () => {
    try {
      const [houseRes, zoneRes, landmarkRes, facilityRes] = await Promise.all([api.get('/houses'), api.get('/zones'), api.get('/landmarks'), api.get('/facilities')]);
      setHouses(houseRes.data);
      setZones(zoneRes.data);
      setLandmarks(landmarkRes.data);
      setFacilities(facilityRes.data);
    } catch (error) { flash(messageFromError(error)); }
  }, [flash]);

  const loadMyBookings = useCallback(async (markRead = false) => {
    if (markRead) setMyBookingsLoading(true);
    try {
      if (markRead) await api.patch('/bookings/my/mark-read');
      const { data } = await api.get('/bookings/my');
      setMyBookings(data);
      setUnreadBookingCount(data.filter((booking) => (
        !Number(booking.is_read_by_user)
        && (booking.status !== 'MENUNGGU_ADMIN' || Boolean(booking.admin_reply))
      )).length);
    } catch (error) { flash(messageFromError(error)); }
    finally { if (markRead) setMyBookingsLoading(false); }
  }, [flash]);

  useEffect(() => { loadMapData(); }, [loadMapData]);
  useEffect(() => { setFavoriteIds(readFavorites(user?.user_id)); }, [user?.user_id]);
  useEffect(() => {
    if (user?.role !== 'STUDENT') {
      setMyBookings([]);
      setUnreadBookingCount(0);
      return undefined;
    }
    loadMyBookings();
    const interval = window.setInterval(() => loadMyBookings(), 30000);
    return () => window.clearInterval(interval);
  }, [user, loadMyBookings]);
  useEffect(() => {
    if (page !== 'map') return;
    const timer = window.setTimeout(async () => {
      const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value !== false && value !== null));
      for (const key of ['min_price', 'max_price']) {
        if (params[key] !== undefined) params[key] = onlyDigits(params[key]);
      }
      try {
        const { data } = await api.get('/houses', { params });
        setHouses(data);
      } catch (error) { flash(messageFromError(error)); }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [filters, favoritesOnly, page, flash]);
  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    setDetailMinimized(false);
    api.get(`/houses/${selectedId}`).then(({ data }) => setDetail(data)).catch((error) => flash(messageFromError(error)));
  }, [selectedId, flash]);
  useEffect(() => {
    if (!selectedId) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelectedId(null);
        setDetailMinimized(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId]);

  const onLogin = (result) => {
    localStorage.setItem('webgis-token', result.token);
    localStorage.setItem('webgis-user', JSON.stringify(result.user));
    setUser(result.user);
    setPage(result.user.role === 'OWNER' ? 'owner' : result.user.role === 'ADMIN' ? 'admin' : 'map');
    flash(`Selamat datang, ${result.user.full_name}.`);
  };
  const logout = () => {
    localStorage.removeItem('webgis-token');
    localStorage.removeItem('webgis-user');
    setUser(null);
    setPage('auth');
    setSelectedId(null);
    setShowMyBookings(false);
    setFavoritesOnly(false);
    flash('Anda telah keluar.');
  };
  const goToDashboard = () => setPage(user?.role === 'ADMIN' ? 'admin' : user?.role === 'OWNER' ? 'owner' : 'map');
  const toggleFavorite = (house) => {
    if (user?.role !== 'STUDENT') return flash('Masuk sebagai mahasiswa untuk menyimpan kos ke favorit.');
    setFavoriteIds((current) => {
      const next = current.includes(house.house_id)
        ? current.filter((id) => id !== house.house_id)
        : [...current, house.house_id];
      localStorage.setItem(`webgis-favorites-${user.user_id}`, JSON.stringify(next));
      return next;
    });
  };
  const visibleHouses = useMemo(
    () => favoritesOnly ? houses.filter((house) => favoriteIds.includes(house.house_id)) : houses,
    [houses, favoritesOnly, favoriteIds]
  );
  const compareHouses = useMemo(() => compareIds.map((id) => houses.find((house) => house.house_id === id)).filter(Boolean), [compareIds, houses]);
  const toggleCompare = (house) => setCompareIds((current) => current.includes(house.house_id)
    ? current.filter((id) => id !== house.house_id)
    : current.length >= 3 ? (flash('Anda dapat membandingkan maksimal 3 kos.'), current) : [...current, house.house_id]);

  if (page === 'auth') return <><AuthPage mode={authMode} setMode={setAuthMode} onLogin={onLogin} flash={flash} /><Toast message={notice} /></>;
  if (page === 'owner' && user?.role === 'OWNER') {
    return <><OwnerDashboard user={user} onBack={() => setPage('map')} onLogout={logout} flash={flash} /><Toast message={notice} /></>;
  }
  if (page === 'admin' && user?.role === 'ADMIN') {
    return <><AdminDashboard user={user} zones={zones} landmarks={landmarks} onBack={() => setPage('map')} onLogout={logout} flash={flash} reloadMap={loadMapData} /><Toast message={notice} /></>;
  }

  const selectedDetail = detail?.house_id === selectedId ? detail : null;
  const selectedHouse = houses.find((house) => house.house_id === selectedId) || selectedDetail;
  const selectedLocation = selectedHouse?.location || selectedDetail?.location;
  const savedRoute = selectedDetail?.routes?.[0];
  const routeCoordinates = savedRoute?.path?.coordinates || (selectedLocation?.coordinates
    ? [selectedLocation.coordinates, [106.0755, -2.0625]]
    : null);
  const selectedRoute = routeCoordinates ? {
    ...savedRoute,
    coordinates: routeCoordinates,
    distance_meters: savedRoute?.distance_meters ?? selectedHouse?.route_distance_meters ?? selectedHouse?.distance_meters,
    walking_minutes: selectedDetail?.walking_minutes ?? selectedHouse?.walking_minutes,
    motorcycle_minutes: selectedDetail?.motorcycle_minutes ?? selectedHouse?.motorcycle_minutes,
    route_name: savedRoute?.route_name || 'Arah ke Gerbang Utama UBB',
    showInfo: true,
    isEstimated: !savedRoute
  } : null;
  return (
    <div className="relative h-[100dvh] min-h-[620px] overflow-hidden bg-canvas">
      <header className="absolute inset-x-3 top-3 z-[800] flex h-[62px] items-center justify-between rounded-2xl border border-white/70 bg-white/80 px-3 shadow-card backdrop-blur-xl sm:inset-x-5 sm:px-5 md:inset-x-6">
        <button className="flex items-center gap-3 text-left" onClick={() => { setPage('map'); setSelectedId(null); }}>
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-forest text-white"><MapPin size={21} /></span>
          <span><span className="block text-[17px] font-extrabold tracking-tight text-ink">PetaKos <span className="text-forest">UBB</span></span><span className="hidden text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400 sm:block">WebGIS · Balunijuk</span></span>
        </button>
        <div className="hidden items-center gap-2 text-xs font-medium text-slate-500 lg:flex"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Universitas Bangka Belitung · Balunijuk</div>
        <div className="flex items-center gap-2">
          {user ? (
            <>
              {user.role !== 'STUDENT' && <button className="hidden rounded-xl bg-mint px-3 py-2 text-xs font-bold text-forest sm:block" onClick={goToDashboard}>Dashboard</button>}
              {user.role === 'STUDENT' && <button onClick={() => { setShowMyBookings(true); loadMyBookings(true); }} className="relative flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-2 text-[10px] font-bold text-forest transition-all duration-300 hover:bg-mint sm:px-3 sm:text-xs"><Bell size={15} /><span className="hidden sm:inline">Notifikasi &amp; Ajuan Saya</span><span className="sm:hidden">Ajuan Saya</span>{unreadBookingCount > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">{unreadBookingCount}</span>}</button>}
              <span className="hidden max-w-32 truncate text-xs font-semibold text-slate-600 sm:block">{user.full_name}</span>
              <button title="Keluar" onClick={logout} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><LogOut size={17} /></button>
            </>
          ) : <button onClick={() => { setAuthMode('login'); setPage('auth'); }} className="flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-xs font-bold text-white hover:bg-ink"><LogIn size={15} /> Masuk</button>}
        </div>
      </header>
      <main className="absolute inset-0">
        <MapView houses={visibleHouses} zones={zones} landmarks={landmarks} facilities={facilities} selected={selectedLocation} selectedId={selectedId} route={selectedRoute} focusRequest={mapFocusRequest} detailOpen={Boolean(selectedDetail && !detailMinimized)} onSelectHouse={(id) => { setSelectedId(id); setMapFocusRequest((request) => request + 1); setDetailMinimized(false); }} />
        <aside className={`house-list-scroll ${panelOpen ? 'translate-x-0 opacity-100' : '-translate-x-[110%] opacity-0 pointer-events-none'} absolute bottom-3 left-3 top-[132px] z-[700] flex ${panelWide ? 'w-[min(700px,calc(100%-24px))]' : 'w-[min(390px,calc(100%-24px))]'} flex-col overflow-x-hidden overflow-y-auto rounded-[26px] border border-white/70 bg-white/85 shadow-[0_22px_70px_rgba(24,51,45,.18)] backdrop-blur-2xl transition-all duration-300 md:bottom-4 md:left-5`}>
          <div className="shrink-0 border-b border-slate-100/80 px-5 pb-4 pt-5">
            <div className="flex items-center justify-between">
              <div><p className="mb-1 text-[10px] font-extrabold uppercase tracking-[.18em] text-forest">Temukan hunian</p><h1 className="text-xl font-extrabold tracking-tight text-ink">Kos dekat kampus</h1></div>
              <button type="button" onClick={() => setPanelWide((wide) => !wide)} aria-pressed={panelWide} className="rounded-lg border border-slate-200 px-2.5 py-2 text-[10px] font-bold text-slate-600 transition-all duration-300 hover:border-forest hover:text-forest" title={panelWide ? 'Gunakan mode ringkas' : 'Gunakan mode lebar dua kolom'}>{panelWide ? 'Mode Ringkas' : 'Mode Lebar 2 Kolom'}</button>
            </div>
            <p className="mt-1 text-xs text-slate-500">Jelajahi lokasi, keamanan, dan akses di Balunijuk.</p>
            <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)} className="mt-3 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-[10px] font-bold text-forest transition-all duration-300 hover:border-forest hover:bg-mint">
              <span>{filtersOpen ? 'Sembunyikan Filter' : 'Tampilkan Filter'}</span>{filtersOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {filtersOpen && <>
            <label className="mt-4 flex h-11 items-center gap-2.5 rounded-xl border border-slate-200 bg-[#fbfcfb] px-3.5 focus-within:border-forest">
              <Search size={16} className="text-slate-400" />
              <input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Cari nama atau alamat kos" className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400" />
              <SlidersHorizontal size={16} className="text-slate-400 md:hidden" />
            </label>
            <div className="mt-3 flex gap-2">
              <select aria-label="Kategori kos" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600 outline-none focus:border-forest">
                <option value="">Semua kategori</option><option value="PUTRA">Putra</option><option value="PUTRI">Putri</option><option value="CAMPUR">Campur</option>
              </select>
              <select aria-label="Tingkat keamanan" value={filters.security_level} onChange={(e) => setFilters({ ...filters, security_level: e.target.value })} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600 outline-none focus:border-forest">
                <option value="">Semua zona</option><option value="TINGGI">Keamanan tinggi</option><option value="SEDANG">Keamanan sedang</option><option value="RENDAH">Keamanan rendah</option>
              </select>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input type="text" inputMode="numeric" aria-label="Harga minimum dalam Rupiah" placeholder="Min. harga / bulan" value={filters.min_price} onChange={(e) => setFilters((current) => ({ ...current, min_price: formatRupiahInput(e.target.value) }))} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-forest" />
              <input type="text" inputMode="numeric" aria-label="Harga maksimum dalam Rupiah" placeholder="Maks. harga / bulan" value={filters.max_price} onChange={(e) => setFilters((current) => ({ ...current, max_price: formatRupiahInput(e.target.value) }))} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-forest" />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: 'Semua', min: '', max: '' },
                { label: '≤ Rp 500 rb', min: '', max: '500000' },
                { label: 'Rp 500 – 750 rb', min: '500000', max: '750000' },
                { label: '≤ Rp 1 Jt', min: '', max: '1000000' }
              ].map((budget) => {
                const active = onlyDigits(filters.min_price) === budget.min && onlyDigits(filters.max_price) === budget.max;
                return <button key={budget.label} type="button" aria-pressed={active} onClick={() => setFilters((current) => ({ ...current, min_price: formatRupiahInput(budget.min), max_price: formatRupiahInput(budget.max) }))} className={`rounded-full border px-2.5 py-1.5 text-[9px] font-bold transition-all duration-300 ${active ? 'border-forest bg-forest text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-forest hover:text-forest'}`}>{budget.label}</button>;
              })}
            </div>
            {user?.role === 'STUDENT' && <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((current) => !current)} className={`mt-2 flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[10px] font-bold transition-all duration-300 ${favoritesOnly ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-600'}`}><span className="flex items-center gap-1.5"><Heart size={13} fill={favoritesOnly ? 'currentColor' : 'none'} /> Kos Favorit Saya</span><span>{favoriteIds.length}</span></button>}
            <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
              <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={filters.available_only} onChange={(e) => setFilters({ ...filters, available_only: e.target.checked })} className="accent-forest" />Kamar tersedia saja</label>
              <span className="flex items-center gap-1 text-slate-400"><LocateFixed size={13} /> {filters.max_distance_km} km</span>
            </div>
            <input aria-label="Radius jarak kampus" type="range" min="1" max="15" value={filters.max_distance_km} onChange={(e) => setFilters({ ...filters, max_distance_km: Number(e.target.value) })} className="mt-2 h-1.5 w-full cursor-pointer accent-forest" />
            </>}
          </div>
          <div className="flex shrink-0 items-center justify-between px-5 py-3">
            <span className="text-[11px] font-bold text-slate-500">{visibleHouses.length} kos ditemukan</span>
            <button onClick={() => setFilters(defaultFilters)} className="text-[11px] font-semibold text-forest hover:underline">Atur ulang filter</button>
          </div>
          <div className={`shrink-0 px-4 pb-5 ${panelWide ? 'grid auto-rows-max grid-cols-1 content-start gap-3 md:grid-cols-2' : 'space-y-3'}`}>
            {visibleHouses.length ? visibleHouses.map((house) => <HouseCard key={house.house_id} house={house} selected={selectedId === house.house_id} compareSelected={compareIds.includes(house.house_id)} isFavorite={favoriteIds.includes(house.house_id)} onFavorite={() => toggleFavorite(house)} onCompare={() => toggleCompare(house)} onClick={() => { setSelectedId(house.house_id); setMapFocusRequest((request) => request + 1); setDetailMinimized(false); if (window.innerWidth < 768) setPanelOpen(false); }} />) :
              <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-12 text-center"><Search size={25} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-600">{favoritesOnly ? 'Belum ada kos favorit' : 'Belum ada kos yang cocok'}</p><p className="mt-1 text-xs text-slate-400">{favoritesOnly ? 'Simpan kos dengan ikon hati untuk melihatnya di sini.' : 'Coba sesuaikan filter pencarian Anda.'}</p></div>}
          </div>
        </aside>
        <button type="button" aria-label={panelOpen ? 'Sembunyikan Panel' : 'Tampilkan Daftar Kos'} title={panelOpen ? 'Sembunyikan Panel' : 'Tampilkan Daftar Kos'} onClick={() => setPanelOpen((open) => !open)} className="absolute left-4 top-[84px] z-[750] flex items-center gap-2 rounded-xl border border-white/70 bg-white/90 px-3 py-2.5 text-[10px] font-bold text-ink shadow-card backdrop-blur-xl transition-all duration-300 hover:bg-white"><span aria-hidden="true">{panelOpen ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}</span><span className="hidden sm:inline">{panelOpen ? 'Sembunyikan Panel' : 'Tampilkan Daftar Kos'}</span></button>
        <div className="absolute bottom-5 left-5 z-[600] hidden rounded-2xl border border-white/70 bg-white/80 p-3.5 shadow-card backdrop-blur-xl md:block">
          <p className="mb-2 text-[9px] font-extrabold uppercase tracking-widest text-slate-400">Kategori kos</p>
          <Legend color="#3b82f6" label="Putra" /><Legend color="#ec4899" label="Putri" /><Legend color="#8b5cf6" label="Campur" />
        </div>
        {compareIds.length >= 2 && <div className="absolute bottom-5 left-1/2 z-[700] flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/70 bg-forest px-3 py-3 text-white shadow-[0_12px_35px_rgba(24,51,45,.35)] backdrop-blur-xl sm:gap-3 sm:px-4">
          <GitCompareArrows size={18} className="shrink-0" />
          <button onClick={() => setShowCompare(true)} className="whitespace-nowrap rounded-xl bg-amber-300 px-3 py-2.5 text-[10px] font-extrabold text-ink shadow-sm transition-all duration-300 hover:bg-amber-200 sm:px-4 sm:text-xs">Bandingkan Sekarang ({compareIds.length} Kos)</button>
          <button aria-label="Kosongkan pilihan banding" onClick={() => setCompareIds([])} className="text-white/70 hover:text-white"><X size={15} /></button>
        </div>}
        {detail && <HouseDetail house={detail} user={user} minimized={detailMinimized} onToggleMinimize={() => setDetailMinimized((minimized) => !minimized)} isFavorite={favoriteIds.includes(detail.house_id)} onToggleFavorite={() => toggleFavorite(detail)} compareSelected={compareIds.includes(detail.house_id)} onToggleCompare={() => toggleCompare(detail)} onClose={() => { setSelectedId(null); setDetailMinimized(false); }} onBook={() => setBookingHouse(detail)} flash={flash} />}
      </main>
      {bookingHouse && <BookingModal house={bookingHouse} user={user} onClose={() => setBookingHouse(null)} flash={flash} onCreated={() => loadMyBookings()} />}
      {showCompare && <CompareModal houses={compareHouses} onClose={() => setShowCompare(false)} />}
      {showMyBookings && <MyBookingsModal bookings={myBookings} loading={myBookingsLoading} onClose={() => setShowMyBookings(false)} onRefresh={() => loadMyBookings(true)} />}
      <Toast message={notice} />
    </div>
  );
}

function HouseCard({ house, selected, compareSelected, isFavorite, onFavorite, onCompare, onClick }) {
  return (
    <article className={`group flex w-full items-center gap-3 rounded-2xl border bg-white p-2 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card ${selected ? 'border-forest ring-1 ring-forest' : 'border-white/80'}`}>
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className="house-list-thumbnail relative overflow-hidden rounded-xl bg-gradient-to-br from-mint to-[#d6e7dc]">
          {houseThumbnailUrl(house) && <img src={resolvePhotoUrl(houseThumbnailUrl(house))} alt="" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="truncate text-xs font-extrabold leading-snug text-ink">{house.house_name}</h3>
            <ArrowRight size={13} className="shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-forest" />
          </div>
          <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-white ${house.category === 'PUTRA' ? 'bg-blue-500' : house.category === 'PUTRI' ? 'bg-pink-500' : 'bg-purple-500'}`}>{categoryLabel[house.category]}</span>
            <span className="truncate rounded-full bg-slate-100 px-2 py-0.5 text-[8px] font-bold text-slate-500">{(Number(house.distance_meters) / 1000).toFixed(1)} km ke kampus</span>
          </div>
          <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2">
            <p className="truncate text-[11px] font-extrabold text-forest">{money(house.price_per_month)}<span className="ml-1 text-[8px] font-medium text-slate-400">/ bln</span></p>
            <p className="shrink-0 text-[9px] font-semibold text-slate-500">{house.available_rooms} kamar</p>
          </div>
        </div>
      </button>
      <div className="flex shrink-0 flex-col gap-1">
        <button type="button" onClick={onFavorite} aria-label={`${isFavorite ? 'Hapus dari' : 'Simpan ke'} favorit ${house.house_name}`} title={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'} className={`grid h-7 w-7 place-items-center rounded-lg border transition-all duration-300 ${isFavorite ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-slate-100 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600'}`}><Heart size={13} fill={isFavorite ? 'currentColor' : 'none'} /></button>
        <button type="button" onClick={onCompare} aria-pressed={compareSelected} aria-label={`${compareSelected ? 'Hapus dari' : 'Tambah ke'} perbandingan ${house.house_name}`} title={compareSelected ? 'Hapus dari perbandingan' : 'Bandingkan kos'} className={`flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-2 text-[8px] font-extrabold transition-all duration-300 ${compareSelected ? 'border-forest bg-forest text-white' : 'border-slate-200 bg-white text-forest hover:bg-mint'}`}><GitCompareArrows size={11} />{compareSelected ? 'Bandingkan ✓' : '+ Bandingkan'}</button>
      </div>
    </article>
  );
}

function Legend({ color, label }) {
  return <div className="mt-1.5 flex items-center gap-2 text-[10px] font-semibold text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />{label}</div>;
}

function HouseDetail({ house, user, isFavorite, onToggleFavorite, compareSelected, onToggleCompare, minimized, onToggleMinimize, onClose, onBook, flash }) {
  const [rating, setRating] = useState(5);
  const [lighting, setLighting] = useState(4);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [securityReportOpen, setSecurityReportOpen] = useState(false);
  const [securityReport, setSecurityReport] = useState({ title: '', description: '', urgency: 'SEDANG' });
  const [sendingSecurityReport, setSendingSecurityReport] = useState(false);
  const route = house.routes?.[0];
  const [reports, setReports] = useState(house.reports || []);
  useEffect(() => setReports(house.reports || []), [house.house_id, house.reports]);
  const submitReport = async (event) => {
    event.preventDefault();
    setSending(true);
    try {
      await api.post('/reports', { house_id: house.house_id, rating_security: rating, lighting_score: lighting, comment });
      setComment('');
      flash('Terima kasih, laporan keamanan Anda berhasil dikirim.');
      const { data } = await api.get(`/houses/${house.house_id}`);
      setReports(data.reports);
    } catch (error) { flash(messageFromError(error)); }
    finally { setSending(false); }
  };
  const submitSecurityReport = async (event) => {
    event.preventDefault();
    if (user?.role !== 'STUDENT') return flash('Masuk sebagai mahasiswa untuk mengirim laporan keamanan.');
    setSendingSecurityReport(true);
    try {
      const { data } = await api.post('/security-reports', { house_id: house.house_id, ...securityReport });
      flash(data.message);
      setSecurityReport({ title: '', description: '', urgency: 'SEDANG' });
      setSecurityReportOpen(false);
    } catch (error) { flash(messageFromError(error)); }
    finally { setSendingSecurityReport(false); }
  };
  const ownerNumber = String(house.owner_phone_number || '').replace(/\D/g, '');
  const whatsappNumber = ownerNumber.startsWith('0') ? `62${ownerNumber.slice(1)}` : ownerNumber.startsWith('8') ? `62${ownerNumber}` : ownerNumber;
  const whatsappMessage = encodeURIComponent(`Halo, saya tertarik dengan ${house.house_name}. Apakah kamar masih tersedia?`);
  const coverPhoto = houseThumbnailUrl(house);
  if (minimized) {
    return (
      <section className="house-detail-panel absolute right-3 top-[84px] z-[650] flex w-[min(360px,calc(100%-24px))] items-center gap-3 rounded-2xl border border-white bg-white/95 p-3 shadow-[0_12px_42px_rgba(24,51,45,.2)] backdrop-blur-xl transition-all duration-300 sm:right-5">
        <div className="min-w-0 flex-1"><p className="text-[9px] font-extrabold uppercase tracking-wider text-forest">Detail dilipat</p><p className="truncate text-xs font-extrabold text-ink">{house.house_name}</p></div>
        <button type="button" onClick={onToggleCompare} aria-pressed={compareSelected} className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-[9px] font-extrabold ${compareSelected ? 'bg-forest text-white' : 'bg-mint text-forest'}`}>{compareSelected ? 'Bandingkan ✓' : '+ Bandingkan'}</button>
        <button type="button" onClick={onToggleMinimize} aria-label="Buka kembali panel detail" title="Buka kembali panel detail" className="rounded-xl bg-mint p-2 text-forest transition-all duration-300 hover:bg-forest hover:text-white"><Maximize2 size={16} /></button>
        <button type="button" onClick={onClose} aria-label="Tutup detail kos" title="Tutup detail kos" className="rounded-xl bg-rose-50 p-2 text-rose-600 transition-all duration-300 hover:bg-rose-600 hover:text-white"><X size={16} /></button>
      </section>
    );
  }
  return (
    <section className="house-detail-panel absolute bottom-3 right-3 top-[150px] z-[600] flex w-[min(430px,calc(100%-24px))] flex-col overflow-hidden rounded-2xl border border-white bg-white shadow-[0_20px_70px_rgba(24,51,45,.24)] transition-all duration-300 sm:bottom-4 sm:right-5">
      <div className="relative h-44 shrink-0 bg-mint">
        {coverPhoto && <img src={resolvePhotoUrl(coverPhoto)} alt={house.house_name} className="h-full w-full object-cover" />}
        <button type="button" onClick={onToggleFavorite} aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'} title={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'} className={`absolute right-[88px] top-3 rounded-full p-2 transition-all duration-300 ${isFavorite ? 'bg-rose-50 text-rose-600' : 'bg-white/90 text-ink hover:bg-white hover:text-rose-600'}`}><Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} /></button>
        <button type="button" onClick={onToggleMinimize} aria-label="Lipat panel detail" title="Lipat panel detail" className="absolute right-12 top-3 rounded-full bg-white/90 p-2 text-ink transition-all duration-300 hover:bg-mint hover:text-forest"><Minimize2 size={16} /></button>
        <button type="button" onClick={onClose} aria-label="Tutup detail kos" title="Tutup detail kos" className="absolute right-3 top-3 rounded-full bg-rose-600 p-2 text-white shadow transition-all duration-300 hover:bg-rose-700"><X size={16} /></button>
        <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-extrabold text-forest">{categoryLabel[house.category]} · {house.security_level || 'Zona belum dipetakan'}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <h2 className="text-xl font-extrabold tracking-tight text-ink">{house.house_name}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><MapPin size={13} />{house.address}</p>
        <button type="button" onClick={onToggleCompare} aria-pressed={compareSelected} className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[11px] font-extrabold transition-all duration-300 ${compareSelected ? 'border-forest bg-forest text-white' : 'border-forest/20 bg-mint text-forest hover:bg-forest hover:text-white'}`}><GitCompareArrows size={14} />{compareSelected ? 'Bandingkan ✓' : '+ Bandingkan kos ini'}</button>
        <PhotoGallery photos={house.photos || house.gallery || []} fallbackPhoto={houseThumbnailUrl(house)} title={house.house_name} />
        <p className="mt-4 text-2xl font-extrabold text-forest">{money(house.price_per_month)} <span className="text-xs font-medium text-slate-400">/ bulan</span></p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <DetailFact icon={<BedDouble size={15} />} label="Kamar tersedia" value={`${house.available_rooms} / ${house.total_rooms}`} />
          <DetailFact icon={<LocateFixed size={15} />} label="Jarak kampus" value={`${(Number(house.route_distance_meters ?? house.distance_meters) / 1000).toFixed(2)} km`} />
          <DetailFact icon={<Clock3 size={15} />} label="Jalan kaki" value={`±${house.walking_minutes} menit`} />
          <DetailFact icon={<Clock3 size={15} />} label="Motor" value={`±${house.motorcycle_minutes} menit`} />
          <DetailFact icon={<ShieldCheck size={15} />} label="Penerangan" value={house.lighting_condition || '—'} />
        </div>
        {house.facilities && <div className="mt-4"><h3 className="text-xs font-extrabold text-ink">Fasilitas</h3><p className="mt-1.5 text-xs leading-5 text-slate-500">{house.facilities}</p></div>}
        {route && <div className="mt-4 flex items-center gap-3 rounded-xl bg-mint px-3.5 py-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-forest"><ArrowDownRight size={17} /></span><div><p className="text-[11px] font-extrabold text-ink">{route.route_name}</p><p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500"><Clock3 size={11} /> {Math.round(route.distance_meters)} m · ±{route.estimated_minutes} menit {route.route_type === 'KENDARAAN' ? 'berkendara' : 'berjalan kaki'} · Jalan {({ BAIK: 'baik', SEDANG: 'sedang', PERLU_PERHATIAN: 'perlu perhatian' })[route.road_condition] || 'belum diketahui'}</p></div></div>}
        <div className="mt-4 space-y-2">
          <button onClick={onBook} className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-3 text-xs font-extrabold text-white shadow-sm transition-all duration-300 hover:bg-ink hover:shadow-lg"><MessageCircle size={15} /> Ajukan Survey / Booking Kamar</button>
          {whatsappNumber && <a href={`https://wa.me/${whatsappNumber}?text=${whatsappMessage}`} target="_blank" rel="noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-extrabold text-white transition-all duration-300 hover:bg-emerald-700"><MessageCircle size={15} /> Tanya Pemilik via WhatsApp</a>}
          <a href={`mailto:${import.meta.env.VITE_ADMIN_SUPPORT_EMAIL || 'admin@ubb.test'}?subject=${encodeURIComponent(`Bantuan WebGIS - ${house.house_name}`)}&body=${encodeURIComponent(`Halo Admin, saya ingin berkonsultasi tentang ${house.house_name}.`)}`} className="flex w-full items-center justify-center gap-2 rounded-xl border border-forest/15 bg-white py-2.5 text-[11px] font-bold text-forest transition-all duration-300 hover:bg-mint"><Mail size={14} /> Hubungi Pusat Bantuan Admin</a>
        </div>
        <div className="mt-4">
          <button type="button" onClick={() => user?.role === 'STUDENT' ? setSecurityReportOpen((open) => !open) : flash('Masuk sebagai mahasiswa untuk melaporkan kondisi keamanan.')} aria-expanded={securityReportOpen} className="w-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left text-[10px] font-extrabold text-amber-800 hover:bg-amber-100">Laporkan Kondisi Keamanan / Penerangan Jalan</button>
          {securityReportOpen && <form onSubmit={submitSecurityReport} className="mt-2 space-y-2 rounded-xl border border-amber-100 bg-white p-3">
            <label className="block text-[10px] font-bold text-slate-600">Judul laporan<input required maxLength="150" value={securityReport.title} onChange={(event) => setSecurityReport((current) => ({ ...current, title: event.target.value }))} placeholder="Contoh: Lampu jalan mati" className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-forest" /></label>
            <label className="block text-[10px] font-bold text-slate-600">Kondisi lingkungan sekitar<textarea required maxLength="2000" rows="3" value={securityReport.description} onChange={(event) => setSecurityReport((current) => ({ ...current, description: event.target.value }))} placeholder="Jelaskan lokasi dan kondisi yang terlihat..." className="mt-1 w-full resize-y rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-forest" /></label>
            <label className="block text-[10px] font-bold text-slate-600">Tingkat urgensi<select value={securityReport.urgency} onChange={(event) => setSecurityReport((current) => ({ ...current, urgency: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"><option value="RENDAH">Rendah</option><option value="SEDANG">Sedang</option><option value="TINGGI">Tinggi</option></select></label>
            <button disabled={sendingSecurityReport} className="w-full rounded-lg bg-forest py-2.5 text-[11px] font-bold text-white disabled:opacity-50">{sendingSecurityReport ? 'Mengirim...' : 'Kirim laporan keamanan'}</button>
          </form>}
        </div>
        <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
          <div className="flex items-center justify-between"><h3 className="text-xs font-extrabold text-ink">Fasilitas terdekat</h3><span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">Radius langsung</span></div>
          <div className="mt-2.5 space-y-2">
            {(house.nearest_landmarks || []).map((landmark, index) => <div key={landmark.landmark_id} className="flex items-center justify-between gap-3 text-[10px]">
              <span className="flex min-w-0 items-center gap-2 font-semibold text-slate-600"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-white text-[10px] text-forest">{index + 1}</span><span className="truncate">{landmark.landmark_name}</span></span>
              <span className="shrink-0 font-extrabold text-forest">{Math.round(landmark.distance_meters)} m</span>
            </div>)}
            {!house.nearest_landmarks?.length && <p className="text-[10px] text-slate-400">Belum ada data fasilitas terdekat.</p>}
          </div>
        </div>
        <div className="mt-6 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between"><h3 className="text-sm font-extrabold text-ink">Ulasan keamanan</h3><span className="rounded-full bg-mint px-2 py-1 text-[9px] font-bold text-forest">{reports.length} laporan</span></div>
          {reports.length ? <div className="mt-3 space-y-2">{reports.map((report) => <div key={report.report_id} className="rounded-xl bg-slate-50 p-3"><div className="flex items-center justify-between text-[10px]"><b className="text-ink">{report.full_name}</b><span className="flex items-center gap-1 text-amber-500"><Star size={11} fill="currentColor" />{report.rating_security}/5</span></div><p className="mt-1 text-[10px] text-slate-500">{report.comment || 'Tanpa komentar'}</p><p className="mt-1 text-[9px] text-slate-400">Penerangan {report.lighting_score}/5 · {new Date(report.report_date).toLocaleDateString('id-ID')}</p></div>)}</div> : <p className="mt-2 text-xs text-slate-400">Belum ada ulasan. Jadilah yang pertama berbagi kondisi keamanan.</p>}
        </div>
        {user ? <form onSubmit={submitReport} className="mt-4 space-y-2.5 rounded-xl border border-slate-100 p-3.5">
          <p className="text-[11px] font-extrabold text-ink">Bagikan kondisi lingkungan</p>
          <div className="grid grid-cols-2 gap-2"><label className="text-[10px] text-slate-500">Keamanan <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2 text-xs">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></label><label className="text-[10px] text-slate-500">Penerangan <select value={lighting} onChange={(e) => setLighting(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2 text-xs">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></label></div>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows="2" placeholder="Ceritakan kondisi lingkungan..." className="w-full resize-none rounded-lg border border-slate-200 p-2.5 text-xs outline-none focus:border-forest" />
          <button disabled={sending} className="w-full rounded-lg bg-forest py-2.5 text-[11px] font-bold text-white disabled:opacity-50">{sending ? 'Mengirim...' : 'Kirim laporan keamanan'}</button>
        </form> : <button onClick={() => flash('Silakan masuk untuk menambahkan ulasan.')} className="mt-4 w-full rounded-xl border border-forest py-3 text-xs font-bold text-forest">Masuk untuk memberi ulasan</button>}
      </div>
    </section>
  );
}

function BookingModal({ house, user, onClose, flash, onCreated }) {
  const [surveyDate, setSurveyDate] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const minimumDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const submit = async (event) => {
    event.preventDefault();
    if (!user || user.role !== 'STUDENT') {
      onClose();
      flash(user ? 'Pengajuan survey hanya tersedia untuk akun mahasiswa.' : 'Masuk sebagai mahasiswa untuk mengajukan survey.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post('/bookings', { house_id: house.house_id, survey_date: surveyDate, notes });
      flash(data.message);
      onCreated();
      onClose();
    } catch (error) { flash(messageFromError(error)); }
    finally { setBusy(false); }
  };
  return (
    <div className="modal-backdrop fixed inset-0 z-[1200] flex items-center justify-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="booking-title" className="w-full max-w-md overflow-hidden rounded-[26px] border border-white/60 bg-white shadow-2xl">
        <div className="flex items-start justify-between bg-mint/80 p-5"><div><p className="text-[9px] font-extrabold uppercase tracking-[.15em] text-forest">Booking terpusat</p><h2 id="booking-title" className="mt-1 text-lg font-extrabold text-ink">Ajukan jadwal survey</h2><p className="mt-1 text-xs text-slate-500">{house.house_name}</p></div><button onClick={onClose} className="rounded-full bg-white p-2 text-slate-500 hover:text-ink"><X size={16} /></button></div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <label className="block text-[11px] font-bold text-slate-600">Tanggal survey<input required type="date" min={minimumDate} value={surveyDate} onChange={(event) => setSurveyDate(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-xs outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/10" /></label>
          <label className="block text-[11px] font-bold text-slate-600">Catatan untuk Admin<textarea rows="3" maxLength="1000" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Jam yang diinginkan atau pertanyaan Anda..." className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-normal outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/10" /></label>
          <p className="rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-500">Permintaan akan masuk ke Admin untuk dijadwalkan. Status pengajuan dapat dilihat setelah Admin memprosesnya.</p>
          <div className="flex gap-2"><button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-200 py-3 text-xs font-bold text-slate-600">Batal</button><button disabled={busy || !surveyDate} className="flex-1 rounded-xl bg-forest py-3 text-xs font-extrabold text-white transition-all duration-300 hover:bg-ink disabled:opacity-50">{busy ? 'Mengirim...' : 'Kirim pengajuan'}</button></div>
        </form>
      </section>
    </div>
  );
}

function PhotoGallery({ photos = [], fallbackPhoto, title, compact = false }) {
  const [activePhoto, setActivePhoto] = useState(null);
  const images = photos.length ? photos : fallbackPhoto ? [{ photo_url: fallbackPhoto, caption: 'Foto utama' }] : [];
  return (
    <div className="mt-4">
      <h3 className="text-xs font-extrabold text-ink">Galeri foto detail kos</h3>
      {images.length ? <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {images.map((photo, index) => <button key={photo.photo_id || `${photo.photo_url}-${index}`} type="button" onClick={() => setActivePhoto(photo)} aria-label={`Lihat foto ${photo.caption || `ke-${index + 1}`} ${title}`} className="group min-w-0 shrink-0 text-left">
          <img src={resolvePhotoUrl(photo.photo_url)} alt={`${photo.caption || 'Foto kos'} - ${title}`} className={`${compact ? 'h-12 w-12' : 'h-16 w-16'} rounded-lg border border-slate-200 object-cover transition group-hover:ring-2 group-hover:ring-forest`} />
          {!compact && <span className="mt-1 block max-w-20 truncate text-[9px] font-semibold text-slate-500">{photo.caption || `Foto ${index + 1}`}</span>}
        </button>)}
      </div> : <p className="mt-1 text-[10px] text-slate-400">Belum ada foto detail.</p>}
      {activePhoto && <div className="fixed inset-0 z-[1400] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Foto ${title}`} onMouseDown={(event) => { if (event.target === event.currentTarget) setActivePhoto(null); }}>
        <div className="max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
          <img src={resolvePhotoUrl(activePhoto.photo_url)} alt={`${activePhoto.caption || 'Foto kos'} - ${title}`} className="max-h-[78vh] max-w-full object-contain" />
          <div className="flex items-center justify-between gap-4 px-4 py-3"><p className="truncate text-xs font-bold text-ink">{activePhoto.caption || title}</p><button type="button" onClick={() => setActivePhoto(null)} className="rounded-lg bg-slate-100 px-3 py-2 text-[10px] font-bold text-slate-600 hover:bg-slate-200">Tutup</button></div>
        </div>
      </div>}
    </div>
  );
}

function CompareModal({ houses, onClose }) {
  const [photosByHouse, setPhotosByHouse] = useState({});
  const [photosLoading, setPhotosLoading] = useState(true);
  const [photosError, setPhotosError] = useState('');
  useEffect(() => {
    let active = true;
    setPhotosLoading(true);
    setPhotosError('');
    Promise.all(houses.map(async (house) => {
      const { data } = await api.get(`/houses/${house.house_id}`);
      return [house.house_id, data.photos || []];
    })).then((entries) => {
      if (active) setPhotosByHouse(Object.fromEntries(entries));
    }).catch((error) => {
      if (active) setPhotosError(messageFromError(error));
    }).finally(() => {
      if (active) setPhotosLoading(false);
    });
    return () => { active = false; };
  }, [houses]);
  const fields = [
    ['Harga per bulan', (house) => money(house.price_per_month)],
    ['Kategori', (house) => categoryLabel[house.category]],
    ['Zona keamanan', (house) => house.zone_name || 'Belum dipetakan'],
    ['Tingkat keamanan', (house) => securityLabel[house.security_level] || 'Belum dipetakan'],
    ['Jarak ke UBB', (house) => `${(Number(house.route_distance_meters ?? house.distance_meters) / 1000).toFixed(2)} km`],
    ['Kamar tersedia', (house) => `${house.available_rooms} dari ${house.total_rooms}`],
    ['Fasilitas', (house) => house.facilities || '—']
  ];
  return (
    <div className="modal-backdrop fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="compare-title" className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[26px] border border-white/60 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-7"><div><p className="text-[9px] font-extrabold uppercase tracking-[.15em] text-forest">Bandingkan properti</p><h2 id="compare-title" className="mt-1 text-lg font-extrabold text-ink">Pilih kos yang paling cocok</h2></div><button onClick={onClose} aria-label="Tutup perbandingan" className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-mint hover:text-forest"><X size={17} /></button></div>
        <div className="min-h-0 flex-1 overflow-auto p-4 pb-8 sm:p-6 sm:pb-8">
          <div className="grid min-w-[620px] gap-3" style={{ gridTemplateColumns: `140px repeat(${houses.length}, minmax(160px, 1fr))` }}>
            <div />
            {houses.map((house) => <div key={house.house_id} className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50"><img src={resolvePhotoUrl(photosByHouse[house.house_id]?.[0]?.photo_url || houseThumbnailUrl(house))} alt={house.house_name} className="h-28 w-full object-cover" /><div className="p-3"><p className="text-xs font-extrabold leading-snug text-ink">{house.house_name}</p><p className="mt-1 text-[9px] text-slate-400">{house.address}</p><PhotoGallery photos={photosByHouse[house.house_id] || house.photos || house.gallery || []} fallbackPhoto={houseThumbnailUrl(house)} title={house.house_name} compact /></div></div>)}
            <div className="col-span-full">{photosLoading && <p className="text-center text-[10px] text-slate-400">Memuat foto detail kos...</p>}{photosError && <p role="alert" className="text-center text-[10px] text-rose-600">Foto tambahan gagal dimuat: {photosError}</p>}</div>
            {fields.flatMap(([label, getter]) => [
              <div key={`${label}-label`} className="flex items-center py-3 text-[10px] font-extrabold text-slate-500">{label}</div>,
              ...houses.map((house) => <div key={`${label}-${house.house_id}`} className="flex items-center border-b border-slate-100 py-3 text-[11px] font-semibold leading-5 text-ink">{getter(house)}</div>)
            ])}
          </div>
        </div>
      </section>
    </div>
  );
}

function DetailFact({ icon, label, value }) {
  return <div className="rounded-xl bg-slate-50 p-2.5"><div className="flex items-center gap-1.5 text-forest">{icon}<span className="text-[9px] font-semibold text-slate-400">{label}</span></div><p className="mt-1.5 text-[10px] font-extrabold text-ink">{value}</p></div>;
}

function AuthPage({ mode, setMode, onLogin, flash }) {
  const [form, setForm] = useState({ full_name: '', email: '', password: '', phone_number: '', role: 'STUDENT' });
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const demoAccounts = [
    { label: 'Admin', email: 'admin@ubb.test', password: 'AdminUBB#2026' },
    { label: 'Owner 1', email: 'owner@ubb.test', password: 'OwnerSatu#2026' },
    { label: 'Owner 2', email: 'ratna.owner@ubb.test', password: 'OwnerDua#2026' },
    { label: 'Owner 3', email: 'hendra.owner@ubb.test', password: 'OwnerTiga#2026' },
    { label: 'Owner 4', email: 'sumiati.owner@ubb.test', password: 'OwnerEmpat#2026' },
    { label: 'Owner 5', email: 'rusli.owner@ubb.test', password: 'OwnerLima#2026' },
    { label: 'Mahasiswa', email: 'student@ubb.test', password: 'Mahasiswa#2026' }
  ];
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(mode === 'login' ? '/login' : '/auth/register', mode === 'login' ? { email: form.email, password: form.password } : form);
      onLogin(data);
    } catch (error) { flash(messageFromError(error)); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#edf3ef] p-4">
      <div className="grid w-full max-w-[920px] overflow-hidden rounded-[26px] bg-white shadow-card md:grid-cols-[.9fr_1.1fr]">
        <div className="relative hidden min-h-[600px] flex-col justify-between overflow-hidden bg-forest p-9 text-white md:flex">
          <div className="absolute -right-28 -top-20 h-80 w-80 rounded-full border border-white/10" /><div className="absolute -right-6 top-8 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/15"><MapPin size={20} /></span><b>PetaKos UBB</b></div></div>
          <div className="relative"><p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-emerald-200">Hidup nyaman dimulai dari sini</p><h1 className="max-w-sm text-4xl font-extrabold leading-tight tracking-tight">Temukan kos yang pas di sekitar kampus.</h1><p className="mt-4 max-w-sm text-sm leading-6 text-white/70">Informasi lokasi, zonasi keamanan, dan akses menuju Universitas Bangka Belitung dalam satu peta.</p></div>
          <p className="relative text-[10px] text-white/50">Universitas Bangka Belitung · Desa Balunijuk</p>
        </div>
        <div className="p-6 sm:p-10">
          <div className="mb-7 flex items-center gap-2 text-xs font-semibold text-slate-400"><MapPin size={14} /> PetaKos UBB · Balunijuk</div>
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Autentikasi">
            {[['login', 'Masuk'], ['register', 'Daftar Akun']].map(([tab, label]) => (
              <button key={tab} type="button" role="tab" aria-selected={mode === tab} onClick={() => setMode(tab)} className={`rounded-lg py-2.5 text-xs font-extrabold transition ${mode === tab ? 'bg-white text-forest shadow-sm' : 'text-slate-500 hover:text-ink'}`}>{label}</button>
            ))}
          </div>
          <p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-forest">{mode === 'login' ? 'Selamat datang kembali' : 'Bergabung bersama kami'}</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{mode === 'login' ? 'Masuk ke akun Anda' : 'Buat akun baru'}</h2>
          <form onSubmit={submit} className="mt-6 space-y-3">
            {mode === 'register' && <>
              <Field label="Nama lengkap" value={form.full_name} onChange={(v) => setForm({ ...form, full_name: v })} required placeholder="Nama Anda" />
              <Field label="Nomor WhatsApp" value={form.phone_number} onChange={(v) => setForm({ ...form, phone_number: v })} placeholder="08xxxxxxxxxx" />
              <label className="block text-[11px] font-bold text-slate-600">Daftar sebagai<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-normal outline-none focus:border-forest"><option value="STUDENT">Mahasiswa</option><option value="OWNER">Pemilik kos</option></select></label>
            </>}
            <Field label="Email" type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} required placeholder="nama@email.com" />
            <label className="block text-[11px] font-bold text-slate-600">Kata sandi
              <span className="relative mt-1.5 block">
                <input type={showPassword ? 'text' : 'password'} required minLength={mode === 'register' ? 8 : undefined} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={mode === 'register' ? 'Minimal 8 karakter' : 'Kata sandi Anda'} className="w-full rounded-xl border border-slate-200 px-3.5 py-3 pr-11 text-xs font-normal outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/10" />
                <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-forest">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </span>
            </label>
            <button disabled={busy} className="mt-2 w-full rounded-xl bg-forest py-3.5 text-xs font-extrabold text-white hover:bg-ink disabled:opacity-50">{busy ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Buat akun'}</button>
          </form>
          {mode === 'login' && <div className="mt-6 border-t border-slate-100 pt-4">
            <button type="button" aria-expanded={showDemoAccounts} onClick={() => setShowDemoAccounts((visible) => !visible)} className="flex w-full items-center justify-between rounded-xl px-1 py-2 text-left text-xs font-extrabold text-slate-600 hover:text-forest">
              <span>Akun demo untuk penguji</span>{showDemoAccounts ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showDemoAccounts && <div className="mt-2 space-y-2">
              {demoAccounts.map(({ label, email, password }) => <div key={email} className="grid grid-cols-[68px_1fr] gap-x-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px]">
                <span className="row-span-2 self-center font-extrabold text-forest">{label}</span>
                <span className="break-all font-medium text-slate-600">{email}</span>
                <span className="font-mono text-slate-500">{password}</span>
              </div>)}
            </div>}
          </div>}
        </div>
      </div>
    </div>
  );
}

function Field({ label, type = 'text', value, onChange, required, placeholder }) {
  return <label className="block text-[11px] font-bold text-slate-600">{label}<input type={type} required={required} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-normal outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/10" /></label>;
}

function ShellHeader({ user, title, back, onLogout }) {
  return <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-7"><div className="flex items-center gap-3"><button onClick={back} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:text-forest"><ArrowLeft size={17} /></button><div><p className="text-[9px] font-bold uppercase tracking-[.16em] text-forest">PetaKos UBB</p><h1 className="text-sm font-extrabold text-ink">{title}</h1></div></div><div className="flex items-center gap-3"><span className="hidden text-xs font-semibold text-slate-500 sm:block">{user.full_name}</span><button onClick={onLogout} title="Keluar" className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><LogOut size={17} /></button></div></header>;
}

function OwnerDashboard({ user, onBack, onLogout, flash }) {
  const [houses, setHouses] = useState([]);
  const [zones, setZones] = useState([]);
  const [landmarks, setLandmarks] = useState([]);
  const [securityNotices, setSecurityNotices] = useState([]);
  const [noticeReadBusy, setNoticeReadBusy] = useState({});
  const [editing, setEditing] = useState(null);
  const [availabilityBusy, setAvailabilityBusy] = useState({});
  const refresh = useCallback(async () => {
    try {
      const [houseRes, zoneRes, landmarkRes, noticeRes] = await Promise.all([api.get('/owner/houses'), api.get('/zones'), api.get('/landmarks'), api.get('/owner/security-reports')]);
      setHouses(houseRes.data); setZones(zoneRes.data); setLandmarks(landmarkRes.data); setSecurityNotices(noticeRes.data);
    } catch (error) { flash(messageFromError(error)); }
  }, [flash]);
  const loadSecurityNotices = useCallback(async () => {
    try {
      const { data } = await api.get('/owner/security-reports');
      setSecurityNotices(data);
    } catch (error) { flash(messageFromError(error)); }
  }, [flash]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const interval = window.setInterval(loadSecurityNotices, 30000);
    return () => window.clearInterval(interval);
  }, [loadSecurityNotices]);
  const remove = async (id) => {
    if (!window.confirm('Hapus data kos ini?')) return;
    try { await api.delete(`/owner/houses/${id}`); flash('Data kos dihapus.'); refresh(); }
    catch (error) { flash(messageFromError(error)); }
  };
  const updateAvailability = async (house, change) => {
    const availableRooms = Number(house.available_rooms) + change;
    if (availableRooms < 0 || availableRooms > Number(house.total_rooms)) return;
    setAvailabilityBusy((current) => ({ ...current, [house.house_id]: true }));
    try {
      await api.patch(`/owner/houses/${house.house_id}/availability`, { available_rooms: availableRooms });
      setHouses((current) => current.map((item) => item.house_id === house.house_id ? { ...item, available_rooms: availableRooms } : item));
    } catch (error) { flash(messageFromError(error)); }
    finally { setAvailabilityBusy((current) => ({ ...current, [house.house_id]: false })); }
  };
  const markNoticeRead = async (reportId) => {
    setNoticeReadBusy((current) => ({ ...current, [reportId]: true }));
    try {
      const { data } = await api.patch(`/owner/security-reports/${reportId}/read`);
      flash(data.message);
      await refresh();
    } catch (error) { flash(messageFromError(error)); }
    finally { setNoticeReadBusy((current) => ({ ...current, [reportId]: false })); }
  };
  if (editing) return <><OwnerForm initial={editing === 'new' ? null : editing} zones={zones} landmarks={landmarks} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); flash('Data kos tersimpan.'); }} flash={flash} /></>;
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      <ShellHeader user={user} title="Dashboard pemilik kos" back={onBack} onLogout={onLogout} />
      <main className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 py-6 sm:px-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-forest">Kelola properti</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">Daftar kos Anda</h2><p className="mt-1 text-xs text-slate-500">Perbarui informasi dan pantau status moderasi kos.</p></div><button onClick={() => setEditing('new')} className="flex items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-xs font-bold text-white hover:bg-ink"><Plus size={16} /> Tambah kos baru</button></div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3"><StatCard icon={<Building2 size={17} />} label="Total properti" value={houses.length} /><StatCard icon={<Shield size={17} />} label="Menunggu moderasi" value={houses.filter((h) => h.verification_status === 'PENDING').length} /><StatCard icon={<BedDouble size={17} />} label="Kamar tersedia" value={houses.reduce((sum, h) => sum + Number(h.available_rooms || 0), 0)} /></div>
        <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-extrabold text-ink">Pemberitahuan keamanan</h3><p className="mt-1 text-[10px] text-slate-500">Pesan dari Admin terkait laporan keamanan di kos Anda.</p></div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-700">{securityNotices.filter((notice) => !Number(notice.owner_notice_read)).length} belum dibaca</span></div>
          {securityNotices.length ? <div className="mt-3 space-y-3">{securityNotices.map((notice) => {
            const isRead = Boolean(Number(notice.owner_notice_read));
            return <article key={notice.report_id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h4 className="text-xs font-extrabold text-ink">{notice.house_name} · {notice.report_title}</h4><p className="mt-1 text-[10px] text-slate-500">{notice.address} · Urgensi {notice.urgency}</p></div><span className={`rounded-full px-2 py-1 text-[9px] font-bold ${isRead ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-800'}`}>{isRead ? 'Sudah dibaca' : 'Baru'}</span></div>
              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-white p-3 text-xs leading-5 text-slate-700">{notice.owner_notice}</p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[9px] text-slate-400">{notice.owner_notified_at ? new Date(notice.owner_notified_at).toLocaleString('id-ID') : ''}</span>{!isRead && <button type="button" disabled={noticeReadBusy[notice.report_id]} onClick={() => markNoticeRead(notice.report_id)} className="rounded-lg bg-forest px-3 py-2 text-[10px] font-bold text-white hover:bg-ink disabled:opacity-50">{noticeReadBusy[notice.report_id] ? 'Memproses...' : 'Tandai sudah dibaca'}</button>}</div>
            </article>;
          })}</div> : <p className="mt-3 rounded-xl bg-slate-50 px-4 py-5 text-center text-xs text-slate-400">Belum ada pemberitahuan dari Admin.</p>}
        </section>
        <div className="mt-6 space-y-3">{houses.length ? houses.map((house) => <div key={house.house_id} className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-mint text-forest">{(house.photo_url || house.photos?.[0]?.photo_url) ? <img src={resolvePhotoUrl(house.photo_url || house.photos[0].photo_url)} alt="" className="h-full w-full object-cover" /> : <Building2 size={23} />}</div>
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-extrabold text-ink">{house.house_name}</h3><StatusBadge status={house.verification_status} /></div><p className="mt-1 truncate text-xs text-slate-400">{house.address}</p><p className="mt-2 text-xs font-bold text-forest">{money(house.price_per_month)}</p>
            <div className="mt-2 flex items-center gap-2 text-[10px] font-semibold text-slate-500"><span>Kamar tersedia</span><button type="button" disabled={availabilityBusy[house.house_id] || house.available_rooms <= 0} onClick={() => updateAvailability(house, -1)} aria-label={`Kurangi kamar tersedia ${house.house_name}`} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-forest hover:text-forest disabled:cursor-not-allowed disabled:opacity-40"><Minus size={13} /></button><b className="min-w-10 text-center text-ink">{house.available_rooms}/{house.total_rooms}</b><button type="button" disabled={availabilityBusy[house.house_id] || house.available_rooms >= house.total_rooms} onClick={() => updateAvailability(house, 1)} aria-label={`Tambah kamar tersedia ${house.house_name}`} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-forest hover:text-forest disabled:cursor-not-allowed disabled:opacity-40"><Plus size={13} /></button></div>
          </div>
          <div className="flex gap-2"><button onClick={() => setEditing(house)} className="rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-bold text-slate-600 hover:border-forest hover:text-forest">Edit</button><button onClick={() => remove(house.house_id)} className="rounded-lg border border-rose-100 px-3 py-2 text-[10px] font-bold text-rose-500 hover:bg-rose-50"><Trash2 size={14} /></button></div>
        </div>) : <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center"><Building2 size={26} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-600">Belum ada properti kos</p><button onClick={() => setEditing('new')} className="mt-3 text-xs font-bold text-forest">Tambahkan kos pertama Anda</button></div>}</div>
      </main>
    </div>
  );
}

function OwnerForm({ initial, zones, landmarks, onCancel, onSaved, flash }) {
  const initialLocation = initial?.location?.coordinates || null;
  const [savedHouseId, setSavedHouseId] = useState(initial?.house_id || null);
  const [existingPhotos, setExistingPhotos] = useState(initial?.photos || []);
  const [pendingPhotos, setPendingPhotos] = useState([]);
  const pendingPhotosRef = useRef(pendingPhotos);
  pendingPhotosRef.current = pendingPhotos;
  const [deletingPhotoId, setDeletingPhotoId] = useState(null);
  const [form, setForm] = useState({
    house_name: initial?.house_name || '', address: initial?.address || '', category: initial?.category || 'PUTRA',
    price_per_month: initial?.price_per_month || '', total_rooms: initial?.total_rooms || '',
    available_rooms: initial?.available_rooms ?? '', facilities: initial?.facilities || '', photo_url: initial?.photo_url || ''
  });
  const [location, setLocation] = useState(initialLocation);
  const [routeMode, setRouteMode] = useState(false);
  const [route, setRoute] = useState(initial?.routes?.[0]?.path?.coordinates || []);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => pendingPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), []);
  const mapClick = (point) => {
    if (routeMode) setRoute((current) => [...current, point]);
    else setLocation(point);
  };
  const selectPhotos = (event) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selected.length) return;
    const valid = selected.filter((file) => photoTypes.includes(file.type) && file.size <= maxPhotoSize);
    if (valid.length !== selected.length) flash('Pilih file JPG, PNG, atau WEBP dengan ukuran maksimal 5 MB per foto.');
    if (pendingPhotos.length + valid.length > 10) return flash('Maksimal 10 foto dapat diunggah sekaligus.');
    setPendingPhotos((current) => [...current, ...valid.map((file, index) => ({
      id: `${Date.now()}-${index}-${file.name}`,
      file,
      caption: '',
      previewUrl: URL.createObjectURL(file)
    }))]);
  };
  const removePendingPhoto = (photoId) => {
    const photo = pendingPhotos.find((item) => item.id === photoId);
    if (photo) URL.revokeObjectURL(photo.previewUrl);
    setPendingPhotos((current) => current.filter((item) => item.id !== photoId));
  };
  const removeExistingPhoto = async (photo) => {
    setDeletingPhotoId(photo.photo_id);
    try {
      await api.delete(`/owner/houses/${initial.house_id}/photos/${photo.photo_id}`);
      setExistingPhotos((current) => current.filter((item) => item.photo_id !== photo.photo_id));
      flash('Foto detail dihapus.');
    } catch (error) { flash(messageFromError(error)); }
    finally { setDeletingPhotoId(null); }
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!location) return flash('Klik peta untuk memilih titik lokasi kos.');
    setBusy(true);
    const body = {
      ...form, price_per_month: Number(form.price_per_month), total_rooms: Number(form.total_rooms),
      available_rooms: Number(form.available_rooms), location,
      routes: route.length >= 2 ? [{ route_name: `Rute ${form.house_name || 'kos'} ke kampus`, route_type: 'JALAN_KAKI', path: route }] : []
    };
    try {
      let houseId = savedHouseId;
      if (houseId) await api.put(`/owner/houses/${houseId}`, body);
      else {
        const { data } = await api.post('/owner/houses', body);
        houseId = data.house_id;
        setSavedHouseId(houseId);
      }
      if (pendingPhotos.length) {
        const upload = new FormData();
        pendingPhotos.forEach((photo) => upload.append('photos', photo.file));
        upload.append('captions', JSON.stringify(pendingPhotos.map((photo) => photo.caption.trim())));
        const { data } = await api.post(`/owner/houses/${houseId}/photos`, upload);
        setExistingPhotos((current) => [...current, ...data.photos]);
        pendingPhotos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
        setPendingPhotos([]);
      }
      onSaved();
    } catch (error) { flash(messageFromError(error)); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      <ShellHeader user={{ full_name: 'Kelola kos' }} title={initial ? 'Edit informasi kos' : 'Tambah properti kos'} back={onCancel} onLogout={onCancel} />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(350px,440px)_1fr]">
        <form onSubmit={submit} className="min-h-0 space-y-3 overflow-y-auto p-4 sm:p-6">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-forest">Detail properti</p><h2 className="mt-1 text-lg font-extrabold text-ink">Informasi kos</h2></div>
          <Field label="Nama kos" value={form.house_name} onChange={(v) => setForm({ ...form, house_name: v })} required placeholder="Contoh: Kos Melati" />
          <Field label="Alamat" value={form.address} onChange={(v) => setForm({ ...form, address: v })} required placeholder="Alamat lengkap di Balunijuk" />
          <div className="grid grid-cols-2 gap-3"><label className="text-[11px] font-bold text-slate-600">Kategori<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs font-normal"><option value="PUTRA">Putra</option><option value="PUTRI">Putri</option><option value="CAMPUR">Campur</option></select></label><Field label="Harga / bulan" type="number" value={form.price_per_month} onChange={(v) => setForm({ ...form, price_per_month: v })} required placeholder="600000" /></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Jumlah kamar" type="number" value={form.total_rooms} onChange={(v) => setForm({ ...form, total_rooms: v })} required placeholder="10" /><Field label="Kamar tersedia" type="number" value={form.available_rooms} onChange={(v) => setForm({ ...form, available_rooms: v })} required placeholder="3" /></div>
          <Field label="URL foto (opsional)" value={form.photo_url} onChange={(v) => setForm({ ...form, photo_url: v })} placeholder="https://..." />
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <div><h3 className="text-[11px] font-extrabold text-ink">Galeri Foto Detail Kos</h3><p className="mt-1 text-[9px] leading-4 text-slate-500">Unggah maksimal 10 foto sekaligus, JPG/PNG/WEBP hingga 5 MB per foto.</p></div>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-forest/40 bg-mint/50 px-3 py-3 text-[10px] font-bold text-forest hover:bg-mint"><Plus size={14} /> Pilih banyak foto
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={selectPhotos} className="sr-only" />
            </label>
            {!!existingPhotos.length && <div className="space-y-2"><p className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Foto tersimpan</p>{existingPhotos.map((photo) => <div key={photo.photo_id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2">
              <img src={resolvePhotoUrl(photo.photo_url)} alt={photo.caption} className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-slate-600">{photo.caption}</span>
              <button type="button" disabled={deletingPhotoId === photo.photo_id} onClick={() => removeExistingPhoto(photo)} aria-label={`Hapus foto ${photo.caption}`} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 disabled:opacity-50"><Trash2 size={14} /></button>
            </div>)}</div>}
            {!!pendingPhotos.length && <div className="space-y-2"><p className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Foto siap diunggah</p>{pendingPhotos.map((photo) => <div key={photo.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2">
              <img src={photo.previewUrl} alt="Pratinjau foto yang dipilih" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1"><p className="truncate text-[9px] text-slate-400">{photo.file.name}</p><input required maxLength="120" value={photo.caption} onChange={(event) => setPendingPhotos((current) => current.map((item) => item.id === photo.id ? { ...item, caption: event.target.value } : item))} placeholder="Keterangan foto (mis. Kamar Tidur)" list="photo-caption-suggestions" className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-[10px] outline-none focus:border-forest" /></div>
              <button type="button" onClick={() => removePendingPhoto(photo.id)} aria-label={`Hapus foto terpilih ${photo.file.name}`} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={14} /></button>
            </div>)}
              <datalist id="photo-caption-suggestions"><option value="Tampak Depan" /><option value="Kamar Tidur" /><option value="Kamar Mandi" /><option value="Parkiran" /></datalist>
            </div>}
            {!existingPhotos.length && !pendingPhotos.length && <p className="text-[10px] text-slate-400">Belum ada foto detail tersimpan.</p>}
          </section>
          <label className="block text-[11px] font-bold text-slate-600">Fasilitas<textarea rows="2" value={form.facilities} onChange={(e) => setForm({ ...form, facilities: e.target.value })} placeholder="WiFi, parkir, dapur..." className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-normal outline-none focus:border-forest" /></label>
          <div className="rounded-xl bg-mint p-3 text-[10px] leading-5 text-forest"><b>Lokasi dipilih di peta.</b> Klik peta untuk titik kos, lalu aktifkan mode rute dan klik titik-titik jalan menuju kampus. Zona keamanan terdeteksi otomatis.</div>
          <p className="text-[10px] font-semibold text-slate-500">Koordinat: {location ? `${location[1].toFixed(5)}, ${location[0].toFixed(5)}` : 'Belum dipilih'}</p>
          <p className="text-[10px] font-semibold text-slate-500">Titik rute: {route.length}</p>
          <div className="flex gap-2 pt-2"><button type="button" onClick={() => { setRouteMode(!routeMode); }} className={`flex-1 rounded-xl border py-3 text-[11px] font-bold ${routeMode ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-slate-200 bg-white text-slate-600'}`}>{routeMode ? 'Mode rute aktif · klik peta' : 'Gambar rute akses'}</button><button type="button" onClick={() => setRoute([])} className="rounded-xl border border-slate-200 px-3 text-[10px] font-bold text-slate-500">Hapus rute</button></div>
          <div className="flex gap-2 pb-3 pt-1"><button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-600">Batal</button><button disabled={busy} className="flex-1 rounded-xl bg-forest py-3 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan...' : 'Simpan & ajukan'}</button></div>
        </form>
        <div className="relative min-h-[340px] border-t border-slate-200 lg:border-l lg:border-t-0">
          <MapView zones={zones} landmarks={landmarks} selected={location ? { coordinates: location } : null} route={route.length > 1 ? { coordinates: route } : null} onMapClick={mapClick} />
          <div className="absolute bottom-3 left-3 z-[400] rounded-lg bg-white/95 px-3 py-2 text-[10px] font-bold text-ink shadow">Klik untuk {routeMode ? 'menambah titik rute' : 'memilih lokasi kos'}</div>
        </div>
      </div>
    </div>
  );
}

function AdminDashboard({ user, zones, landmarks, onBack, onLogout, flash, reloadMap }) {
  const [stats, setStats] = useState(null);
  const [houses, setHouses] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [securityReports, setSecurityReports] = useState([]);
  const [bookingReplies, setBookingReplies] = useState({});
  const [ownerNoticeDrafts, setOwnerNoticeDrafts] = useState({});
  const [ownerNoticeBusy, setOwnerNoticeBusy] = useState({});
  const [tab, setTab] = useState('verification');
  const [drawing, setDrawing] = useState('');
  const [points, setPoints] = useState([]);
  const [editingZone, setEditingZone] = useState(null);
  const [zoneForm, setZoneForm] = useState({ zone_name: '', security_level: 'TINGGI', lighting_condition: 'BAIK', description: '' });
  const [landmarkForm, setLandmarkForm] = useState({ landmark_name: '', landmark_type: 'POS_KEAMANAN' });
  const refresh = useCallback(async () => {
    try {
      const [statsRes, houseRes, bookingRes, securityReportRes] = await Promise.all([api.get('/admin/stats'), api.get('/admin/houses'), api.get('/admin/bookings'), api.get('/admin/security-reports')]);
      setStats(statsRes.data); setHouses(houseRes.data); setBookings(bookingRes.data); setSecurityReports(securityReportRes.data);
    } catch (error) { flash(messageFromError(error)); }
  }, [flash]);
  useEffect(() => { refresh(); }, [refresh]);
  const verify = async (id, status) => {
    try { await api.patch(`/admin/houses/${id}/verify`, { verification_status: status }); flash(status === 'APPROVED' ? 'Kos disetujui.' : 'Kos ditolak.'); refresh(); reloadMap(); }
    catch (error) { flash(messageFromError(error)); }
  };
  const processBooking = async (id, status) => {
    const adminReply = String(bookingReplies[id] || '').trim();
    if (!adminReply) return flash('Tulis pesan balasan untuk mahasiswa terlebih dahulu.');
    try {
      const payload = { admin_reply: adminReply };
      if (status) payload.status = status;
      await api.patch(`/admin/bookings/${id}`, payload);
      setBookingReplies((current) => ({ ...current, [id]: '' }));
      flash(status === 'DISETUJUI' ? 'Jadwal disetujui dan balasan dikirim.' : status === 'DITOLAK' ? 'Pengajuan ditolak dan alasan dikirim.' : 'Balasan berhasil dikirim kepada mahasiswa.');
      await refresh();
    } catch (error) { flash(messageFromError(error)); }
  };
  const updateSecurityReport = async (id, status) => {
    try {
      const { data } = await api.patch(`/admin/security-reports/${id}`, { status });
      flash(data.message);
      await refresh();
    } catch (error) { flash(messageFromError(error)); }
  };
  const sendOwnerNotice = async (id) => {
    const ownerNotice = String(ownerNoticeDrafts[id] || '').trim();
    if (!ownerNotice) return flash('Tulis pesan pemberitahuan untuk pemilik kos terlebih dahulu.');
    setOwnerNoticeBusy((current) => ({ ...current, [id]: true }));
    try {
      const { data } = await api.patch(`/admin/security-reports/${id}`, { owner_notice: ownerNotice });
      setOwnerNoticeDrafts((current) => ({ ...current, [id]: '' }));
      flash(data.message);
      await refresh();
    } catch (error) { flash(messageFromError(error)); }
    finally { setOwnerNoticeBusy((current) => ({ ...current, [id]: false })); }
  };
  const mapClick = (point) => {
    if (drawing === 'zone') setPoints((old) => [...old, point]);
    if (drawing === 'landmark') addLandmark(point);
  };
  const addZone = async () => {
    if (!zoneForm.zone_name || points.length < 3) return flash('Isi nama zona dan pilih minimal tiga titik pada peta.');
    try {
      if (editingZone) await api.put(`/admin/zones/${editingZone}`, { ...zoneForm, boundary: points });
      else await api.post('/admin/zones', { ...zoneForm, boundary: points });
      setEditingZone(null);
      setPoints([]); setDrawing(''); setZoneForm({ zone_name: '', security_level: 'TINGGI', lighting_condition: 'BAIK', description: '' });
      flash(editingZone ? 'Zona keamanan diperbarui.' : 'Zona keamanan berhasil ditambahkan.'); reloadMap();
    } catch (error) { flash(messageFromError(error)); }
  };
  const addLandmark = async (point) => {
    if (!landmarkForm.landmark_name) return flash('Isi nama fasilitas terlebih dahulu.');
    try {
      await api.post('/admin/landmarks', { ...landmarkForm, location: point });
      setDrawing(''); flash('Landmark ditambahkan.'); reloadMap();
    } catch (error) { flash(messageFromError(error)); }
  };
  const deleteZone = async (id) => {
    if (!window.confirm('Hapus zona ini?')) return;
    try { await api.delete(`/admin/zones/${id}`); flash('Zona dihapus.'); reloadMap(); refresh(); }
    catch (error) { flash(messageFromError(error)); }
  };
  const deleteLandmark = async (id) => {
    try { await api.delete(`/admin/landmarks/${id}`); flash('Landmark dihapus.'); reloadMap(); }
    catch (error) { flash(messageFromError(error)); }
  };
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      <ShellHeader user={user} title="Dashboard administrator" back={onBack} onLogout={onLogout} />
      <main className="mx-auto w-full max-w-7xl flex-1 overflow-y-auto px-4 py-5 sm:px-7">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-forest">Pusat pengelolaan</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">Ringkasan WebGIS</h2></div>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5"><StatCard icon={<Building2 size={17} />} label="Jumlah kos disetujui" value={stats?.approved_houses ?? '—'} /><StatCard icon={<BedDouble size={17} />} label="Kamar tersedia" value={stats?.available_rooms ?? '—'} /><StatCard icon={<Shield size={17} />} label="Zona keamanan" value={zones.length} /><StatCard icon={<MessageCircle size={17} />} label="Laporan keamanan" value={stats?.report_count ?? '—'} /><StatCard icon={<Mail size={17} />} label="Pengajuan survey masuk" value={stats?.pending_bookings ?? '—'} /></div>
        {stats && <div className="mt-3 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border border-slate-100 bg-white p-4"><p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">Sebaran kos per zona</p>{stats.zones.map((zone) => <div key={zone.zone_id} className="flex items-center justify-between border-t border-slate-100 py-2 text-[10px]"><span className="truncate pr-3 text-slate-600">{zone.zone_name} <b className="text-forest">{zone.security_level}</b></span><b className="text-ink">{zone.house_count}</b></div>)}</div><div className="rounded-2xl border border-slate-100 bg-white p-4"><p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">Rasio kategori kos</p>{['PUTRA', 'PUTRI', 'CAMPUR'].map((category) => { const count = Number(stats.categories.find((entry) => entry.category === category)?.house_count || 0); const total = Number(stats.approved_houses || 0); return <div key={category} className="border-t border-slate-100 py-2"><div className="flex justify-between text-[10px]"><span className="text-slate-600">{categoryLabel[category]}</span><b className="text-ink">{count} <span className="font-normal text-slate-400">{total ? `${Math.round(count / total * 100)}%` : '0%'}</span></b></div><div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-forest" style={{ width: `${total ? count / total * 100 : 0}%` }} /></div></div>; })}</div></div>}
        <div className="mt-5 flex gap-2 overflow-x-auto border-b border-slate-200"><TabButton selected={tab === 'verification'} onClick={() => setTab('verification')}>Verifikasi kos baru <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-700">{houses.filter((h) => h.verification_status === 'PENDING').length}</span></TabButton><TabButton selected={tab === 'bookings'} onClick={() => setTab('bookings')}>Survey / booking <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-700">{bookings.filter((booking) => booking.status === 'MENUNGGU_ADMIN').length}</span></TabButton><TabButton selected={tab === 'security-reports'} onClick={() => setTab('security-reports')}>Laporan Keamanan <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-700">{securityReports.filter((report) => report.status === 'DIPROSES').length}</span></TabButton><TabButton selected={tab === 'zones'} onClick={() => setTab('zones')}>Zona keamanan</TabButton><TabButton selected={tab === 'landmarks'} onClick={() => setTab('landmarks')}>Landmark</TabButton></div>
        {tab === 'verification' && <div className="mt-4 space-y-3">{houses.length ? houses.map((house) => <div key={house.house_id} className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-extrabold text-ink">{house.house_name}</h3><StatusBadge status={house.verification_status} /></div><p className="mt-1 text-xs text-slate-500">{house.owner_name} · {house.address}</p><p className="mt-1 text-[10px] text-slate-400">{categoryLabel[house.category]} · {money(house.price_per_month)} · Zona {house.security_level || 'belum terpetakan'}</p></div>{house.verification_status === 'PENDING' && <div className="flex gap-2"><button onClick={() => verify(house.house_id, 'REJECTED')} className="rounded-lg border border-rose-200 px-3 py-2 text-[10px] font-bold text-rose-600 hover:bg-rose-50">Tolak</button><button onClick={() => verify(house.house_id, 'APPROVED')} className="flex items-center gap-1.5 rounded-lg bg-forest px-3 py-2 text-[10px] font-bold text-white"><Check size={13} /> Setujui</button></div>}</div>) : <EmptyState text="Belum ada pengajuan kos." />}</div>}
        {tab === 'bookings' && <div className="mt-4 space-y-3">{bookings.length ? bookings.map((booking) => <article key={booking.booking_id} className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-extrabold text-ink">{booking.house_name}</h3><BookingStatus status={booking.status} /></div><p className="mt-1 text-xs text-slate-500">{booking.student_name} · {booking.student_email}{booking.student_phone ? ` · ${booking.student_phone}` : ''}</p><p className="mt-1 text-[10px] font-semibold text-forest">Jadwal survey: {new Date(`${booking.survey_date}T00:00:00`).toLocaleDateString('id-ID', { dateStyle: 'long' })}</p>{booking.notes && <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-[10px] leading-5 text-slate-500">{booking.notes}</p>}{booking.admin_reply && <p className="mt-2 rounded-lg border border-forest/10 bg-mint/60 p-2.5 text-[10px] leading-5 text-forest"><b>Balasan terakhir:</b> {booking.admin_reply}</p>}</div><div className="space-y-2 border-t border-slate-100 pt-3"><label className="block text-[10px] font-bold text-slate-600">Pesan Balasan untuk Mahasiswa<textarea value={bookingReplies[booking.booking_id] ?? ''} onChange={(event) => setBookingReplies((current) => ({ ...current, [booking.booking_id]: event.target.value }))} maxLength={2000} rows="2" placeholder="Jadwal survey disetujui, silakan datang pukul 15.00 WIB dan temui penjaga kos di lokasi" className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-normal outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/10" /></label><div className="flex flex-wrap gap-2">{booking.status === 'MENUNGGU_ADMIN' ? <><button onClick={() => processBooking(booking.booking_id, 'DITOLAK')} className="rounded-lg border border-rose-200 px-3 py-2 text-[10px] font-bold text-rose-600 transition hover:bg-rose-50">Tolak &amp; Kirim Alasan</button><button onClick={() => processBooking(booking.booking_id, 'DISETUJUI')} className="flex items-center gap-1.5 rounded-lg bg-forest px-3 py-2 text-[10px] font-bold text-white transition hover:bg-ink"><Check size={13} /> Setujui &amp; Kirim Balasan</button></> : <button onClick={() => processBooking(booking.booking_id)} className="flex items-center gap-1.5 rounded-lg bg-forest px-3 py-2 text-[10px] font-bold text-white transition hover:bg-ink"><MessageCircle size={13} /> Kirim balasan terbaru</button>}</div></div></article>) : <EmptyState text="Belum ada pengajuan survey / booking." />}</div>}
        {tab === 'security-reports' && <div className="mt-4 space-y-3">{securityReports.length ? securityReports.map((report) => <article key={report.report_id} className="rounded-2xl border border-slate-100 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-extrabold text-ink">{report.report_title}</h3><span className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${report.urgency === 'TINGGI' ? 'bg-rose-50 text-rose-700' : report.urgency === 'SEDANG' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>Urgensi {report.urgency}</span><BookingStatus status={report.status} /></div>
             <p className="mt-1 text-xs text-slate-500">{report.house_name} · Pemilik: {report.owner_name} ({report.owner_email}) · {report.student_name} ({report.student_email})</p><p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">{report.report_description}</p><p className="mt-2 text-[10px] text-slate-400">{new Date(report.report_date).toLocaleString('id-ID')}</p>
            </div>
            <div className="flex shrink-0 gap-2"><button disabled={report.status === 'DIPROSES'} onClick={() => updateSecurityReport(report.report_id, 'DIPROSES')} className="rounded-lg border border-amber-200 px-3 py-2 text-[10px] font-bold text-amber-700 disabled:opacity-40">Diproses</button><button disabled={report.status === 'SELESAI'} onClick={() => updateSecurityReport(report.report_id, 'SELESAI')} className="rounded-lg bg-forest px-3 py-2 text-[10px] font-bold text-white disabled:opacity-40">Selesai</button></div>
          </div>
          {report.owner_notice && <div className="mt-3 rounded-xl border border-forest/10 bg-mint/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-extrabold text-forest">Pemberitahuan terakhir untuk pemilik</p><span className="text-[9px] font-semibold text-slate-500">{Number(report.owner_notice_read) ? 'Sudah dibaca pemilik' : 'Belum dibaca pemilik'}</span></div>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-700">{report.owner_notice}</p>
            {report.owner_notified_at && <p className="mt-1 text-[9px] text-slate-400">Dikirim {new Date(report.owner_notified_at).toLocaleString('id-ID')}</p>}
          </div>}
          <div className="mt-3 border-t border-slate-100 pt-3">
            <label className="block text-[10px] font-bold text-slate-600">Pesan pemberitahuan ke Pemilik Kos<textarea value={ownerNoticeDrafts[report.report_id] ?? ''} onChange={(event) => setOwnerNoticeDrafts((current) => ({ ...current, [report.report_id]: event.target.value }))} maxLength={2000} rows="3" placeholder={`Tulis tindak lanjut untuk ${report.owner_name}...`} className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-normal outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/10" /></label>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[9px] text-slate-400">Maksimal 2000 karakter. Status laporan otomatis menjadi Diproses bila belum dipilih.</span><button type="button" disabled={ownerNoticeBusy[report.report_id] || !String(ownerNoticeDrafts[report.report_id] || '').trim()} onClick={() => sendOwnerNotice(report.report_id)} className="rounded-lg bg-forest px-3.5 py-2.5 text-[10px] font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50">{ownerNoticeBusy[report.report_id] ? 'Mengirim...' : 'Kirim ke Pemilik Kos'}</button></div>
          </div>
        </article>) : <EmptyState text="Belum ada laporan keamanan dari mahasiswa." />}</div>}
        {tab === 'zones' && <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(310px,.7fr)_1.3fr]">
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="text-sm font-extrabold text-ink">Tambah zona keamanan</h3><p className="mt-1 text-[10px] text-slate-400">Klik minimal tiga titik pada peta untuk menggambar batas polygon.</p>
              <Field label="Nama zona" value={zoneForm.zone_name} onChange={(v) => setZoneForm({ ...zoneForm, zone_name: v })} placeholder="Zona permukiman..." />
              <div className="mt-3 grid grid-cols-2 gap-2"><SelectField label="Keamanan" value={zoneForm.security_level} onChange={(v) => setZoneForm({ ...zoneForm, security_level: v })} options={['TINGGI', 'SEDANG', 'RENDAH']} /><SelectField label="Penerangan" value={zoneForm.lighting_condition} onChange={(v) => setZoneForm({ ...zoneForm, lighting_condition: v })} options={['BAIK', 'MINIM', 'GELAP']} /></div>
              <textarea rows="2" value={zoneForm.description} onChange={(e) => setZoneForm({ ...zoneForm, description: e.target.value })} placeholder="Deskripsi zona" className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-forest" />
              <div className="mt-3 flex gap-2"><button onClick={() => { setDrawing(drawing === 'zone' ? '' : 'zone'); if (!editingZone) setPoints([]); }} className={`flex-1 rounded-xl py-2.5 text-[10px] font-bold ${drawing === 'zone' ? 'bg-amber-100 text-amber-800' : 'bg-mint text-forest'}`}>{drawing === 'zone' ? `Menggambar · ${points.length} titik` : 'Gambar polygon di peta'}</button><button onClick={addZone} className="rounded-xl bg-forest px-4 text-[10px] font-bold text-white">{editingZone ? 'Perbarui' : 'Simpan'}</button></div>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="mb-2 text-xs font-extrabold text-ink">Zona terdaftar</h3>{zones.map((zone) => <div key={zone.zone_id} className="flex items-center justify-between border-t border-slate-100 py-2.5"><span className="min-w-0 truncate pr-2 text-[10px] font-semibold text-slate-600">{zone.zone_name} <b className="text-forest">{zone.security_level}</b></span><div className="flex shrink-0 gap-2"><button onClick={() => { setZoneForm({ zone_name: zone.zone_name, security_level: zone.security_level, lighting_condition: zone.lighting_condition, description: zone.description || '' }); setPoints(zone.boundary?.coordinates?.[0]?.slice(0, -1) || []); setEditingZone(zone.zone_id); setDrawing('zone'); }} className="text-[9px] font-bold text-forest">Edit</button><button onClick={() => deleteZone(zone.zone_id)} className="text-rose-400 hover:text-rose-600"><Trash2 size={14} /></button></div></div>)}</div>
          </div>
          <div className="relative h-[430px] overflow-hidden rounded-2xl border border-slate-200"><MapView zones={zones} landmarks={landmarks} route={points.length > 1 ? { coordinates: editingZone ? [...points, points[0]] : points } : null} onMapClick={drawing === 'zone' ? mapClick : undefined} /><div className="absolute bottom-3 left-3 z-[400] rounded-lg bg-white px-3 py-2 text-[10px] font-bold text-ink shadow">{drawing === 'zone' ? `${points.length} titik batas terpilih · klik peta untuk menambah` : 'Tampilkan zona keamanan'}</div></div>
        </div>}
        {tab === 'landmarks' && <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(310px,.7fr)_1.3fr]">
          <div className="space-y-3"><div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="text-sm font-extrabold text-ink">Tambah landmark</h3><p className="mt-1 text-[10px] text-slate-400">Isi nama lalu klik lokasi fasilitas pada peta.</p><Field label="Nama fasilitas" value={landmarkForm.landmark_name} onChange={(v) => setLandmarkForm({ ...landmarkForm, landmark_name: v })} placeholder="Nama landmark" /><div className="mt-3"><SelectField label="Jenis" value={landmarkForm.landmark_type} onChange={(v) => setLandmarkForm({ ...landmarkForm, landmark_type: v })} options={['GERBANG_KAMPUS', 'FAKULTAS', 'POS_KEAMANAN', 'FASILITAS_UMUM']} /></div><button onClick={() => setDrawing(drawing === 'landmark' ? '' : 'landmark')} className={`mt-3 w-full rounded-xl py-2.5 text-[10px] font-bold ${drawing === 'landmark' ? 'bg-amber-100 text-amber-800' : 'bg-mint text-forest'}`}>{drawing === 'landmark' ? 'Mode landmark · klik peta' : 'Pilih titik di peta'}</button></div>
            <div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="mb-2 text-xs font-extrabold text-ink">Landmark terdaftar</h3>{landmarks.map((landmark) => <div key={landmark.landmark_id} className="flex items-center justify-between border-t border-slate-100 py-2.5"><span className="min-w-0 truncate pr-2 text-[10px] font-semibold text-slate-600">{landmark.landmark_name}</span><button onClick={() => deleteLandmark(landmark.landmark_id)} className="text-rose-400 hover:text-rose-600"><Trash2 size={14} /></button></div>)}</div>
          </div>
          <div className="relative h-[430px] overflow-hidden rounded-2xl border border-slate-200"><MapView zones={zones} landmarks={landmarks} onMapClick={drawing === 'landmark' ? mapClick : undefined} /><div className="absolute bottom-3 left-3 z-[400] rounded-lg bg-white px-3 py-2 text-[10px] font-bold text-ink shadow">{drawing === 'landmark' ? 'Klik peta untuk meletakkan landmark' : 'Fasilitas kampus'}</div></div>
        </div>}
      </main>
    </div>
  );
}

function SelectField({ label, value, onChange, options }) {
  return <label className="block text-[10px] font-bold text-slate-500">{label}<select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[10px] font-semibold text-slate-600">{options.map((option) => <option key={option} value={option}>{option.replaceAll('_', ' ')}</option>)}</select></label>;
}
function TabButton({ selected, onClick, children }) {
  return <button onClick={onClick} className={`whitespace-nowrap border-b-2 px-2 pb-3 text-[11px] font-bold ${selected ? 'border-forest text-forest' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>{children}</button>;
}
function StatCard({ icon, label, value }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4"><span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-forest">{icon}</span><div><p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-0.5 text-lg font-extrabold text-ink">{value}</p></div></div>;
}
function StatusBadge({ status }) {
  const classes = status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' : status === 'REJECTED' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700';
  return <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${classes}`}>{status}</span>;
}
function MyBookingsModal({ bookings, loading, onClose, onRefresh }) {
  return (
    <div className="fixed inset-0 z-[950] flex items-center justify-center bg-ink/35 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="my-bookings-title" className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[26px] border border-white/70 bg-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-slate-100 bg-mint/60 px-5 py-4 sm:px-6">
          <div><p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-forest">Pembaruan pengajuan</p><h2 id="my-bookings-title" className="mt-1 text-lg font-extrabold text-ink">Notifikasi &amp; Ajuan Saya</h2><p className="mt-1 text-[10px] text-slate-500">Pantau jadwal survey dan balasan langsung dari Admin.</p></div>
          <button onClick={onClose} aria-label="Tutup notifikasi" className="rounded-full bg-white p-2 text-slate-500 transition hover:text-ink"><X size={16} /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {loading ? <div className="py-12 text-center text-xs font-semibold text-slate-400">Memuat riwayat pengajuan...</div>
            : bookings.length ? bookings.map((booking) => <article key={booking.booking_id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-extrabold text-ink">{booking.house_name}</h3><p className="mt-1 text-[10px] text-slate-500">Tanggal survey: {new Date(`${booking.survey_date}T00:00:00`).toLocaleDateString('id-ID', { dateStyle: 'long' })}</p></div><BookingStatus status={booking.status} /></div>
              {booking.notes && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-600"><b>Catatan Anda:</b> {booking.notes}</p>}
              {booking.admin_reply
                ? <div className="mt-3 rounded-xl border border-forest/15 bg-mint/60 p-3.5"><p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-forest"><MessageCircle size={13} /> Balasan Langsung dari Admin</p><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-ink">{booking.admin_reply}</p></div>
                : booking.status === 'MENUNGGU_ADMIN' && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[10px] leading-5 text-amber-800">Pengajuan sedang menunggu konfirmasi Admin.</p>}
            </article>)
              : <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-12 text-center"><Bell size={24} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-600">Belum ada pengajuan survey</p><p className="mt-1 text-xs text-slate-400">Pengajuan yang Anda kirim akan tampil di sini.</p></div>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
          <button onClick={onRefresh} disabled={loading} className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-[10px] font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">Perbarui status</button>
          <button onClick={onClose} className="rounded-xl bg-forest px-4 py-2.5 text-[10px] font-bold text-white transition hover:bg-ink">Tutup</button>
        </footer>
      </section>
    </div>
  );
}
function BookingStatus({ status }) {
  const classes = ['DISETUJUI', 'SELESAI'].includes(status) ? 'bg-emerald-50 text-emerald-700' : status === 'DITOLAK' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700';
  const label = ({ MENUNGGU_ADMIN: 'MENUNGGU ADMIN', DIPROSES: 'DIPROSES', SELESAI: 'SELESAI' })[status] || status;
  return <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${classes}`}>{label}</span>;
}
function EmptyState({ text }) {
  return <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-xs font-semibold text-slate-400">{text}</div>;
}
function Toast({ message }) {
  if (!message) return null;
  return <div className="fixed bottom-4 left-1/2 z-[1000] -translate-x-1/2 rounded-xl bg-ink px-4 py-3 text-xs font-semibold text-white shadow-card">{message}</div>;
}

export default App;