import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AcademicPortal, PortalAuthGate, type AdminSubTab } from './components/AcademicPortal.tsx';
import {
  EkstrakurikulerView,
  HomeView,
  MonitoringView,
  NewsView,
  PpdbView,
  ProfilView,
  TestimonialsView,
  type PortalTab,
  type PublicSection,
} from './components/PublicPages.tsx';
import { apiRequest } from './lib/api.ts';
import {
  DEFAULT_APPEARANCE,
  SCHOOL_ADDRESS,
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  getThemeTokens,
  isSafeAssetOrHttpUrl,
} from './lib/theme.ts';
import type {
  AuthUser,
  NewsItem,
  RealtimeNotification,
  SiteAppearanceSettings,
} from './types/school.ts';

type ActiveRoute = { kind: 'public'; section: PublicSection } | { kind: 'portal'; tab: PortalTab };

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>({ kind: 'public', section: 'home' });
  const [initialAdminSubTab, setInitialAdminSubTab] = useState<AdminSubTab | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Google Maps API key, geocoded campus coords & Demo Quota Defense state
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [schoolCoords, setSchoolCoords] = useState<{
    lat: number;
    lng: number;
    formattedAddress?: string;
  } | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Site appearance (theme, color mode, wallpaper, running text)
  const [appearance, setAppearance] = useState<SiteAppearanceSettings>(DEFAULT_APPEARANCE);

  // Auth state stored strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  // Shared live data
  const [news, setNews] = useState<NewsItem[]>([]);
  const [ppdbTotal, setPpdbTotal] = useState<number>(3);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [liveToast, setLiveToast] = useState<RealtimeNotification | null>(null);

  const reconnectTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync Tailwind .dark class with appearance setting
  useEffect(() => {
    const isDark = appearance.colorMode === 'dark' || appearance.themeId === 'gelap';
    document.documentElement.classList.toggle('dark', isDark);
  }, [appearance.colorMode, appearance.themeId]);

  // Tier 1 Maps Quota Listener
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Load initial public config, appearance, news, PPDB count, and notification history
  const refreshPublicData = useCallback(async () => {
    try {
      const [cfg, newsRes, ppdbRes, notifRes] = await Promise.all([
        apiRequest<{
          mapsApiKey: string;
          schoolCoords?: { lat: number; lng: number; formattedAddress?: string } | null;
          appearance?: SiteAppearanceSettings;
        }>('/api/public-config'),
        apiRequest<{ items: NewsItem[] }>('/api/news'),
        apiRequest<{ totalCount: number }>('/api/ppdb/summary'),
        apiRequest<{ notifications: RealtimeNotification[] }>('/api/notifications'),
      ]);
      if (cfg.mapsApiKey && !import.meta.env.VITE_GOOGLE_MAPS_API_KEY) {
        setMapsApiKey(cfg.mapsApiKey);
      }
      if (cfg.schoolCoords) {
        setSchoolCoords(cfg.schoolCoords);
      }
      if (cfg.appearance) {
        setAppearance(cfg.appearance);
      }
      setNews(newsRes.items);
      setPpdbTotal(ppdbRes.totalCount);
      setNotifications(notifRes.notifications);
    } catch {
      // Keep UI functional on transient startup delay
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  // Real-time WebSocket connection for integrated school notifications & live appearance sync
  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let consecutiveFailures = 0;

    const connect = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onopen = () => {
        if (!active) return;
        consecutiveFailures = 0;
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            notifications?: RealtimeNotification[];
            notification?: RealtimeNotification;
            appearance?: SiteAppearanceSettings;
          };

          if (msg.type === 'notifications:init' && Array.isArray(msg.notifications)) {
            setNotifications(msg.notifications);
          } else if (msg.type === 'notification:new' && msg.notification) {
            const incoming = msg.notification;
            // Idempotent insertion guard
            setNotifications((prev) => {
              if (prev.some((item) => item.id === incoming.id)) return prev;
              return [incoming, ...prev].slice(0, 50);
            });
            setLiveToast(incoming);
            if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
            toastTimerRef.current = window.setTimeout(() => setLiveToast(null), 5000);
          } else if (msg.type === 'appearance:updated' && msg.appearance) {
            setAppearance(msg.appearance);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        consecutiveFailures += 1;
        if (consecutiveFailures <= 3) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500 * consecutiveFailures);
        }
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (ws && ws.readyState === WebSocket.OPEN) ws.close();
    };
  }, []);

  const navigatePublic = (section: PublicSection) => {
    setRoute({ kind: 'public', section });
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPortal = (tab: PortalTab = 'dashboard', adminSubTab?: AdminSubTab) => {
    setInitialAdminSubTab(adminSubTab);
    setRoute({ kind: 'portal', tab });
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = (nextToken: string, user: AuthUser) => {
    setToken(nextToken);
    setAuthUser(user);
  };

  const handleLogout = () => {
    setToken(null);
    setAuthUser(null);
    setRoute({ kind: 'public', section: 'home' });
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    try {
      const data = await apiRequest<{ notifications: RealtimeNotification[] }>(
        '/api/notifications/read-all',
        { method: 'POST', token }
      );
      setNotifications(data.notifications);
    } catch {
      // ignore
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const tokens = getThemeTokens(appearance.themeId);
  const wallpaperOpacity = Math.min(0.9, Math.max(0.05, appearance.wallpaperOpacity / 100));
  const marqueeSpeedClass =
    appearance.runningSpeed === 'slow'
      ? 'animate-marquee-slow'
      : appearance.runningSpeed === 'fast'
        ? 'animate-marquee-fast'
        : 'animate-marquee-normal';

  return (
    <div className="relative flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Dynamic Admin-Configurable Wallpaper Layer */}
      {appearance.wallpaperPreset !== 'clean' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          style={{ opacity: wallpaperOpacity }}
        >
          {appearance.wallpaperPreset === 'islamic-grid' && (
            <div
              className="h-full w-full"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 1px 1px, rgba(16, 185, 129, 0.45) 1.5px, transparent 0), linear-gradient(135deg, rgba(16, 185, 129, 0.08) 25%, transparent 25%, transparent 50%, rgba(217, 119, 6, 0.08) 50%, rgba(217, 119, 6, 0.08) 75%, transparent 75%, transparent)',
                backgroundSize: '28px 28px, 56px 56px',
              }}
            />
          )}
          {appearance.wallpaperPreset === 'emerald-mist' && (
            <div className="h-full w-full bg-gradient-to-br from-emerald-500/35 via-teal-400/20 to-amber-400/30" />
          )}
          {appearance.wallpaperPreset === 'campus-photo' && (
            <img
              src={appearance.heroImageUrl || '/src/assets/images/news_school_library_1796032731939.jpg'}
              alt=""
              className="h-full w-full object-cover"
            />
          )}
          {appearance.wallpaperPreset === 'custom-url' &&
            isSafeAssetOrHttpUrl(appearance.customWallpaperUrl) && (
              <img
                src={appearance.customWallpaperUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            )}
        </div>
      )}

      {/* Google Maps Platform Demo Quota Notice (Required when quota exceeded) */}
      {mapsQuotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100 md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800 dark:text-amber-200"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6">
          {/* Zone 1: Single clean wordmark + school logo */}
          <button
            type="button"
            onClick={() => navigatePublic('home')}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left text-base font-bold tracking-tight text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700 dark:text-white sm:text-lg"
          >
            <img
              src={appearance.schoolLogoUrl || SCHOOL_LOGO_PATH}
              alt={`Logo ${SCHOOL_NAME}`}
              className="h-8 w-8 shrink-0 rounded-md object-contain"
            />
            <span>{SCHOOL_NAME}</span>
          </button>

          {/* Zone 2: Concise single-line nav links controlled by Admin */}
          <nav className="hidden items-center gap-4 text-[13px] font-medium text-slate-600 dark:text-slate-300 xl:flex">
            <button
              type="button"
              onClick={() => navigatePublic('home')}
              className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                route.kind === 'public' && route.section === 'home'
                  ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                  : ''
              }`}
            >
              Beranda
            </button>
            {(appearance.menus.profil.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('profil')}
                className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                  route.kind === 'public' && route.section === 'profil'
                    ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                    : ''
                }`}
              >
                {appearance.menus.profil.label}
              </button>
            )}
            {(appearance.menus.ppdb.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('ppdb')}
                className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                  route.kind === 'public' && route.section === 'ppdb'
                    ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                    : ''
                }`}
              >
                {appearance.menus.ppdb.label}
              </button>
            )}
            {(appearance.menus.berita.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('berita')}
                className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                  route.kind === 'public' && route.section === 'berita'
                    ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                    : ''
                }`}
              >
                {appearance.menus.berita.label}
              </button>
            )}
            {(appearance.menus.ekstrakurikuler.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('ekstrakurikuler')}
                className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                  route.kind === 'public' && route.section === 'ekstrakurikuler'
                    ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                    : ''
                }`}
              >
                {appearance.menus.ekstrakurikuler.label}
              </button>
            )}
            {(appearance.menus.monitoring.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('monitoring')}
                className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                  route.kind === 'public' && route.section === 'monitoring'
                    ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                    : ''
                }`}
              >
                {appearance.menus.monitoring.label}
              </button>
            )}
            {(appearance.menus.testimoni.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('testimoni')}
                className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                  route.kind === 'public' && route.section === 'testimoni'
                    ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                    : ''
                }`}
              >
                {appearance.menus.testimoni.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => openPortal('dashboard')}
              className={`shrink-0 whitespace-nowrap transition-colors hover:text-slate-950 dark:hover:text-white ${
                route.kind === 'portal'
                  ? `font-semibold ${tokens.primaryText} underline decoration-2 underline-offset-8`
                  : ''
              }`}
            >
              Portal Akademik
            </button>
          </nav>

          {/* Zone 3: 1 primary action + mobile menu toggle */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openPortal(unreadCount > 0 && authUser ? 'notifikasi' : 'dashboard')}
              className={`hidden min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors sm:inline-flex sm:items-center ${tokens.primaryBtn}`}
            >
              {authUser
                ? `${authUser.name.split(' ')[0]} · ${unreadCount > 0 ? `${unreadCount} Info` : 'Portal'}`
                : 'Masuk Portal'}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Menu navigasi"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200 xl:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 xl:hidden">
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => navigatePublic('home')}
                className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Beranda
              </button>
              {(appearance.menus.profil.visible || authUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigatePublic('profil')}
                  className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {appearance.menus.profil.label}
                </button>
              )}
              {(appearance.menus.ppdb.visible || authUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigatePublic('ppdb')}
                  className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {appearance.menus.ppdb.label}
                </button>
              )}
              {(appearance.menus.berita.visible || authUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigatePublic('berita')}
                  className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {appearance.menus.berita.label}
                </button>
              )}
              {(appearance.menus.ekstrakurikuler.visible || authUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigatePublic('ekstrakurikuler')}
                  className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {appearance.menus.ekstrakurikuler.label}
                </button>
              )}
              {(appearance.menus.monitoring.visible || authUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigatePublic('monitoring')}
                  className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {appearance.menus.monitoring.label}
                </button>
              )}
              {(appearance.menus.testimoni.visible || authUser?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigatePublic('testimoni')}
                  className="min-h-[44px] rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {appearance.menus.testimoni.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => openPortal('dashboard')}
                className={`mt-1 min-h-[44px] rounded-lg px-3 text-center text-sm font-semibold ${tokens.primaryBtn}`}
              >
                {authUser ? `Buka Portal (${authUser.name.split(' ')[0]})` : 'Masuk Portal Akademik'}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1">
        {/* Non-sticky Running Text Banner (Strict Admin Verbatim Text) */}
        {appearance.showRunningText && appearance.runningText.trim().length > 0 && (
          <div
            aria-label="Pengumuman berjalan"
            className={`marquee-wrapper overflow-hidden border-b border-black/10 py-2 text-xs font-medium tracking-wide dark:border-white/10 sm:text-sm ${tokens.accentBar}`}
          >
            <div className={marqueeSpeedClass}>
              <span className="shrink-0 whitespace-nowrap pr-20">{appearance.runningText}</span>
              <span className="shrink-0 whitespace-nowrap pr-20" aria-hidden="true">
                {appearance.runningText}
              </span>
            </div>
          </div>
        )}

        {route.kind === 'public' && route.section === 'home' && (
          <HomeView
            news={news}
            ppdbTotal={ppdbTotal}
            appearance={appearance}
            onNavigatePublic={navigatePublic}
            onOpenPortal={openPortal}
          />
        )}
        {route.kind === 'public' && route.section === 'profil' && (
          <ProfilView
            mapsApiKey={mapsApiKey}
            schoolCoords={schoolCoords}
            appearance={appearance}
          />
        )}
        {route.kind === 'public' && route.section === 'ppdb' && (
          <PpdbView
            authUser={authUser}
            token={token}
            appearance={appearance}
            onPpdbSubmitted={() => void refreshPublicData()}
          />
        )}
        {route.kind === 'public' && route.section === 'berita' && (
          <NewsView
            news={news}
            authUser={authUser}
            token={token}
            appearance={appearance}
            onNewsCreated={(item) => setNews((prev) => [item, ...prev])}
            onNewsDeleted={(id) => setNews((prev) => prev.filter((item) => item.id !== id))}
          />
        )}
        {route.kind === 'public' && route.section === 'testimoni' && (
          <TestimonialsView appearance={appearance} />
        )}
        {route.kind === 'public' && route.section === 'ekstrakurikuler' && (
          <EkstrakurikulerView
            authUser={authUser}
            appearance={appearance}
            onOpenAdminEkskul={() => openPortal('tampilan', 'ekskul')}
          />
        )}
        {route.kind === 'public' && route.section === 'monitoring' && (
          <MonitoringView authUser={authUser} token={token} appearance={appearance} />
        )}

        {route.kind === 'portal' &&
          (!authUser || !token ? (
            <PortalAuthGate onAuthenticated={handleAuthenticated} />
          ) : (
            <AcademicPortal
              activeTab={route.tab}
              onSelectTab={(tab) => setRoute({ kind: 'portal', tab })}
              authUser={authUser}
              token={token}
              notifications={notifications}
              wsConnected={wsConnected}
              appearance={appearance}
              onAppearanceUpdated={setAppearance}
              onContentChanged={() => void refreshPublicData()}
              onLogout={handleLogout}
              onMarkAllRead={handleMarkAllRead}
              initialAdminSubTab={initialAdminSubTab}
            />
          ))}
      </main>

      {/* Live WebSocket Toast */}
      {liveToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 w-[calc(100%-2rem)] max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={`text-xs font-semibold ${tokens.primaryText}`}>
                Notifikasi Real-Time · {liveToast.category}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                {liveToast.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {liveToast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Tutup notifikasi"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setLiveToast(null);
              openPortal('notifikasi');
            }}
            className={`mt-2.5 text-xs font-semibold hover:underline ${tokens.primaryText}`}
          >
            Lihat semua notifikasi
          </button>
        </div>
      )}

      {/* Quiet Institutional Footer */}
      <footer className="relative z-10 border-t border-slate-200 bg-white/95 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src={appearance.schoolLogoUrl || SCHOOL_LOGO_PATH}
              alt={`Logo ${SCHOOL_NAME}`}
              className="h-10 w-10 shrink-0 rounded-md object-contain"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{SCHOOL_NAME}</p>
              <p className="mt-1">
                {SCHOOL_ADDRESS} · {appearance.contactEmail}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-5 font-medium text-slate-700 dark:text-slate-300">
            <button
              type="button"
              onClick={() => navigatePublic('home')}
              className="hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              Beranda
            </button>
            {(appearance.menus.profil.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('profil')}
                className="hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {appearance.menus.profil.label}
              </button>
            )}
            {(appearance.menus.ppdb.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('ppdb')}
                className="hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {appearance.menus.ppdb.label}
              </button>
            )}
            {(appearance.menus.berita.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('berita')}
                className="hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {appearance.menus.berita.label}
              </button>
            )}
            {(appearance.menus.ekstrakurikuler.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('ekstrakurikuler')}
                className="hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {appearance.menus.ekstrakurikuler.label}
              </button>
            )}
            {(appearance.menus.monitoring.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('monitoring')}
                className="hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {appearance.menus.monitoring.label}
              </button>
            )}
            {(appearance.menus.testimoni.visible || authUser?.role === 'admin') && (
              <button
                type="button"
                onClick={() => navigatePublic('testimoni')}
                className="hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                {appearance.menus.testimoni.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => openPortal('dashboard')}
              className="hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              Portal Akademik
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
