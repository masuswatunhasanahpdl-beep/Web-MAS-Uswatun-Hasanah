import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CloudUpload,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  HeartHandshake,
  MapPin,
  Newspaper,
  Pause,
  Play,
  Plus,
  Quote,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, formatIndonesianDate } from '../lib/api.ts';
import {
  GoogleSignInButton,
  getCurrentGoogleUser,
  getGoogleAccessToken,
  googleSignIn,
  initGoogleAuth,
  syncSchoolRecapToDrive,
  type FullRecapPayload,
} from '../lib/googleDrive.ts';
import {
  SCHOOL_ADDRESS,
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  getRadiusClass,
  getThemeTokens,
} from '../lib/theme.ts';
import type {
  AuthUser,
  ExtracurricularItem,
  MonitoringStudentSummary,
  NewsItem,
  PpdbApplicant,
  SiteAppearanceSettings,
  TestimonialItem,
} from '../types/school.ts';
import { SchoolMap } from './SchoolMap.tsx';

export type PublicSection =
  | 'home'
  | 'profil'
  | 'ppdb'
  | 'berita'
  | 'testimoni'
  | 'ekstrakurikuler'
  | 'monitoring';
export type PortalTab =
  | 'dashboard'
  | 'presensi'
  | 'nilai'
  | 'perpustakaan'
  | 'bk'
  | 'assessment'
  | 'notifikasi'
  | 'tampilan';

function SafeImage({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-6 text-center text-slate-600 dark:from-slate-800 dark:to-slate-900 dark:text-slate-300 ${className}`}
      >
        <GraduationCap className="h-8 w-8 text-emerald-700 dark:text-emerald-400" />
        <span className="mt-2 text-xs font-medium">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function TestimonialsCarousel({
  items,
  autoScroll,
  tokens,
  cardRadius,
}: {
  items: TestimonialItem[];
  autoScroll: boolean;
  tokens: ReturnType<typeof getThemeTokens>;
  cardRadius: string;
}) {
  const [isPlaying, setIsPlaying] = useState(autoScroll);
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;

  const safeIndex = activeIndex % items.length;
  const spotlight = items[safeIndex];
  const duplicated = items.length > 1 ? [...items, ...items] : items;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  return (
    <div className="space-y-5">
      {/* Spotlight Interactive Card with Controls */}
      <div
        className={`grid items-center gap-6 border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
      >
        <div className="lg:col-span-4">
          <div className="mx-auto aspect-square max-w-[240px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
            <SafeImage
              src={spotlight.photoUrl}
              alt={spotlight.name}
              className="h-full w-full object-cover"
              fallbackTitle={spotlight.name}
            />
          </div>
        </div>
        <div className="flex flex-col justify-between lg:col-span-8">
          <div>
            <Quote className={`h-6 w-6 ${tokens.primaryText}`} />
            <p className="mt-3 text-base leading-relaxed text-slate-700 sm:text-lg dark:text-slate-200">
              “{spotlight.quote}”
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{spotlight.name}</p>
              <p className={`text-xs font-medium ${tokens.primaryText}`}>{spotlight.roleOrBatch}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Testimoni sebelumnya"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Jeda carousel bergerak' : 'Putar carousel bergerak'}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Testimoni berikutnya"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Moving Photo Carousel Strip */}
      <div className="marquee-wrapper overflow-hidden py-1">
        <div
          className={
            isPlaying && items.length > 1
              ? 'animate-marquee-slow flex gap-4'
              : 'flex flex-wrap gap-4'
          }
        >
          {(isPlaying && items.length > 1 ? duplicated : items).map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx % items.length)}
              className={`flex w-72 shrink-0 items-start gap-3.5 border p-4 text-left transition-colors sm:w-80 ${cardRadius} ${
                safeIndex === idx % items.length
                  ? `${tokens.primaryBorder} bg-white dark:bg-slate-900`
                  : 'border-slate-200 bg-white/95 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90'
              }`}
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                <SafeImage
                  src={item.photoUrl}
                  alt={item.name}
                  className="h-full w-full object-cover"
                  fallbackTitle={item.name}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {item.name}
                </p>
                <p className={`truncate text-[11px] font-medium ${tokens.primaryText}`}>
                  {item.roleOrBatch}
                </p>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  “{item.quote}”
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HomeView({
  news,
  ppdbTotal,
  appearance,
  onNavigatePublic,
  onOpenPortal,
}: {
  news: NewsItem[];
  ppdbTotal: number;
  appearance: SiteAppearanceSettings;
  onNavigatePublic: (section: PublicSection) => void;
  onOpenPortal: (tab: PortalTab) => void;
}) {
  const featuredNews = news.slice(0, 3);
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  const modules: Array<{
    key: keyof SiteAppearanceSettings['menus'];
    title: string;
    desc: string;
    meta: string;
    icon: typeof ClipboardCheck;
    action: () => void;
  }> = [
    {
      key: 'ppdb',
      title: appearance.menus.ppdb.label,
      desc: 'Pendaftaran calon peserta didik baru jalur Zonasi, Prestasi, dan Afirmasi lengkap dengan pelacakan nomor registrasi.',
      meta: appearance.ppdbOpen ? `${ppdbTotal} pendaftar tercatat` : 'Pendaftaran ditutup',
      icon: FileCheck2,
      action: () => onNavigatePublic('ppdb'),
    },
    {
      key: 'ekstrakurikuler',
      title: appearance.menus.ekstrakurikuler.label,
      desc: 'Daftar kegiatan ekstrakurikuler keagamaan, riset robotika, pramuka, olahraga, dan seni beserta jadwal serta pembina.',
      meta: 'Minat & Bakat Siswa',
      icon: Sparkles,
      action: () => onNavigatePublic('ekstrakurikuler'),
    },
    {
      key: 'monitoring',
      title: appearance.menus.monitoring.label,
      desc: 'Pantauan langsung orang tua terhadap absensi harian, status hadir/izin/sakit, dan persentase kehadiran siswa.',
      meta: 'Transparansi Orang Tua',
      icon: Activity,
      action: () => onNavigatePublic('monitoring'),
    },
    {
      key: 'presensi',
      title: appearance.menus.presensi.label,
      desc: 'Presensi mandiri siswa berbasis GPS radius maksimal 50 meter dari kampus, wajib foto selfie, dan sinkronisasi Drive.',
      meta: 'GPS 50m + Selfie',
      icon: UserCheck,
      action: () => onOpenPortal('presensi'),
    },
    {
      key: 'nilai',
      title: appearance.menus.nilai.label,
      desc: 'Transparansi nilai tugas, UTS, UAS, predikat capaian kompetensi, serta ringkasan rapor per semester.',
      meta: 'Kurikulum Merdeka',
      icon: Award,
      action: () => onOpenPortal('nilai'),
    },
    {
      key: 'perpustakaan',
      title: appearance.menus.perpustakaan.label,
      desc: 'Pencarian katalog buku cetak dan e-book, pemantauan stok eksemplar, serta peminjaman mandiri daring.',
      meta: '1.400+ koleksi digital',
      icon: BookOpen,
      action: () => onOpenPortal('perpustakaan'),
    },
    {
      key: 'bk',
      title: appearance.menus.bk.label,
      desc: 'Layanan mandiri assessment diagnostik BK, tes kepribadian siswa, cetak hasil, dan jadwal konseling privat.',
      meta: 'Diagnostik & Konseling',
      icon: HeartHandshake,
      action: () => onOpenPortal('bk'),
    },
    {
      key: 'assessment',
      title: appearance.menus.assessment.label,
      desc: 'Terintegrasi langsung dengan Portal Assessment resmi MAS Uswatun Hasanah untuk ujian, evaluasi, dan latihan diagnostik.',
      meta: 'Terintegrasi Online',
      icon: ClipboardCheck,
      action: () => onOpenPortal('assessment'),
    },
  ];

  const visibleModules = modules.filter((mod) => appearance.menus[mod.key].visible);

  return (
    <div className="space-y-14 pb-16">
      {/* Hero Split */}
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:pt-12">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          <div className={`flex flex-col justify-center ${appearance.showHeroImage ? 'lg:col-span-6' : 'lg:col-span-12'}`}>
            <div className="flex items-center gap-3">
              <img
                src={appearance.schoolLogoUrl || SCHOOL_LOGO_PATH}
                alt={`Logo ${SCHOOL_NAME}`}
                className="h-12 w-12 rounded-lg border border-slate-200 bg-white object-contain p-0.5 dark:border-slate-700"
              />
              <p className={`text-xs font-medium tracking-wide ${tokens.primaryText}`}>
                {appearance.heroTagline}
              </p>
            </div>

            <h1
              className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              {appearance.heroTitle}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {appearance.heroDescription}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {appearance.menus.ppdb.visible && (
                <button
                  type="button"
                  onClick={() => onNavigatePublic('ppdb')}
                  className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${tokens.primaryBtn}`}
                >
                  <span>{appearance.heroPrimaryCta}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPortal('dashboard')}
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <span>{appearance.heroSecondaryCta}</span>
              </button>
            </div>
          </div>

          {appearance.showHeroImage && (
            <div className="lg:col-span-6">
              <div
                className={`h-full min-h-[280px] overflow-hidden border border-slate-200 bg-slate-100 sm:min-h-[360px] dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <SafeImage
                  src={appearance.heroImageUrl || '/src/assets/images/news_school_library_1796032731939.jpg'}
                  alt={`Lingkungan belajar ${SCHOOL_NAME} Padalarang`}
                  className="h-full w-full object-cover"
                  fallbackTitle={SCHOOL_NAME}
                />
              </div>
            </div>
          )}
        </div>

        {/* Full-width 4-column Institutional Proof Strip */}
        {appearance.showProofStrip && appearance.proofStats.length > 0 && (
          <div
            className={`mt-8 grid grid-cols-2 divide-y divide-slate-200 border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/90 ${cardRadius}`}
          >
            {appearance.proofStats.map((stat, idx) => (
              <div key={`${stat.label}-${idx}`} className="p-5">
                <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Core Modules Bento */}
      {appearance.showModulesSection && visibleModules.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {appearance.modulesSectionTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {appearance.modulesSectionSubtitle}
              </p>
            </div>
            {appearance.menus.profil.visible && (
              <button
                type="button"
                onClick={() => onNavigatePublic('profil')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold ${tokens.primaryText}`}
              >
                <MapPin className="h-4 w-4" />
                <span>Lihat {appearance.menus.profil.label} Madrasah</span>
              </button>
            )}
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={mod.action}
                  className={`group flex flex-col justify-between border border-slate-200 bg-white/95 p-6 text-left transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700 ${cardRadius}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <Icon className={`h-5 w-5 ${tokens.primaryText}`} />
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {mod.meta}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                      {mod.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {mod.desc}
                    </p>
                  </div>
                  <div className={`mt-5 flex items-center gap-1.5 text-xs font-semibold ${tokens.primaryText}`}>
                    <span>Buka modul</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Latest News */}
      {appearance.showNewsSection && appearance.menus.berita.visible && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {appearance.newsSectionTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {appearance.newsSectionSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigatePublic('berita')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold ${tokens.primaryText}`}
            >
              <span>Semua berita</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {featuredNews.map((item) => (
              <article
                key={item.id}
                onClick={() => onNavigatePublic('berita')}
                className={`flex cursor-pointer flex-col overflow-hidden border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                {item.imageUrl ? (
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-full w-full object-cover"
                      fallbackTitle={item.category}
                    />
                  </div>
                ) : (
                  <div className="flex aspect-[4/3] w-full flex-col justify-between bg-slate-900 p-6 text-white">
                    <Newspaper className="h-6 w-6 text-emerald-400" />
                    <p className="text-sm font-medium text-slate-200">{item.category} Resmi Madrasah</p>
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className={`font-medium ${tokens.primaryText}`}>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatIndonesianDate(item.date)}</span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold leading-snug text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.excerpt}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Moving Testimonials & Alumni Photo Carousel */}
      {appearance.showTestimonialsSection &&
        appearance.menus.testimoni.visible &&
        appearance.testimonials.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {appearance.testimonialsSectionTitle}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {appearance.testimonialsSectionSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigatePublic('testimoni')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold ${tokens.primaryText}`}
              >
                <span>Semua {appearance.menus.testimoni.label}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6">
              <TestimonialsCarousel
                items={appearance.testimonials}
                autoScroll={appearance.testimonialsAutoScroll}
                tokens={tokens}
                cardRadius={cardRadius}
              />
            </div>
          </section>
        )}

      {/* Security & Multi-device Assurance */}
      {appearance.showAssuranceBanner && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <div
            className={`grid gap-6 border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12 lg:items-center dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <div className="lg:col-span-8">
              <div className={`flex items-center gap-2 text-xs font-semibold ${tokens.primaryText}`}>
                <ShieldCheck className="h-4 w-4" />
                <span>{appearance.assuranceBadge}</span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
                {appearance.assuranceTitle}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {appearance.assuranceDescription}
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-4 lg:justify-end">
              <button
                type="button"
                onClick={() => onOpenPortal('notifikasi')}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-800"
              >
                {appearance.assuranceCtaLabel}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function ProfilView({
  mapsApiKey,
  schoolCoords,
  appearance,
}: {
  mapsApiKey: string;
  schoolCoords: { lat: number; lng: number; formattedAddress?: string } | null;
  appearance: SiteAppearanceSettings;
}) {
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);
  const { profile } = appearance;

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-5 border-b border-slate-200 pb-6 dark:border-slate-800">
        <img
          src={appearance.schoolLogoUrl || SCHOOL_LOGO_PATH}
          alt={`Logo ${profile.schoolTitle || SCHOOL_NAME}`}
          className="h-20 w-20 rounded-xl border border-slate-200 bg-white object-contain p-1 dark:border-slate-700"
        />
        <div>
          <p className={`text-xs font-medium ${tokens.primaryText}`}>{profile.tagline}</p>
          <h1
            className="mt-1 text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            {profile.schoolTitle}
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {profile.introDescription}
          </p>
        </div>
      </div>

      {/* Principal Message */}
      {profile.showPrincipalSection && (
        <section
          className={`grid gap-8 border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12 lg:items-center dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <div className="lg:col-span-4">
            <div className="aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800">
              <SafeImage
                src={profile.principalPhotoUrl}
                alt={`${profile.principalSectionLabel} ${profile.schoolTitle}`}
                className="h-full w-full object-cover"
                fallbackTitle={profile.principalName}
              />
            </div>
          </div>
          <div className="lg:col-span-8">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {profile.principalSectionLabel}
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {profile.principalName}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {profile.principalQuote}
            </p>
            <div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Wilayah</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {profile.regionLabel}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Status & Akreditasi</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {profile.accreditationLabel}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Kontak Resmi</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {appearance.contactEmail}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Vision & Mission */}
      {profile.showVisionMission && (
        <section className="grid gap-6 md:grid-cols-2">
          <div
            className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {profile.visionTitle}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {profile.visionText}
            </p>
          </div>
          <div
            className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {profile.missionTitle}
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {profile.missions.map((mission, index) => (
                <li key={index}>{mission}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Interactive Google Map */}
      {profile.showMapSection && (
        <section className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {profile.mapTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {profile.mapSubtitle || SCHOOL_ADDRESS}
            </p>
          </div>
          <SchoolMap apiKey={mapsApiKey} schoolCoords={schoolCoords} />
        </section>
      )}
    </div>
  );
}

export function TestimonialsView({ appearance }: { appearance: SiteAppearanceSettings }) {
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <div className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className={`text-xs font-medium ${tokens.primaryText}`}>
          {appearance.menus.testimoni.label} · {SCHOOL_NAME}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {appearance.testimonialsSectionTitle}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
          {appearance.testimonialsSectionSubtitle}
        </p>
      </div>

      {appearance.testimonials.length === 0 ? (
        <div
          className={`border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 ${cardRadius}`}
        >
          Belum ada data testimoni atau alumni yang ditambahkan oleh Admin.
        </div>
      ) : (
        <>
          <TestimonialsCarousel
            items={appearance.testimonials}
            autoScroll={appearance.testimonialsAutoScroll}
            tokens={tokens}
            cardRadius={cardRadius}
          />

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {appearance.testimonials.map((item) => (
              <article
                key={item.id}
                className={`flex flex-col justify-between border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div>
                  <Quote className={`h-5 w-5 ${tokens.primaryText}`} />
                  <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    “{item.quote}”
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-3.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                    <SafeImage
                      src={item.photoUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                      fallbackTitle={item.name}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {item.name}
                    </p>
                    <p className={`truncate text-xs font-medium ${tokens.primaryText}`}>
                      {item.roleOrBatch}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function PpdbView({
  authUser,
  token,
  appearance,
  onPpdbSubmitted,
}: {
  authUser: AuthUser | null;
  token: string | null;
  appearance: SiteAppearanceSettings;
  onPpdbSubmitted: () => void;
}) {
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  const [recent, setRecent] = useState<
    Array<Omit<PpdbApplicant, 'nisn' | 'parentName' | 'whatsapp' | 'address' | 'averageScore'>>
  >([]);
  const [loadedSummary, setLoadedSummary] = useState(false);
  const [counts, setCounts] = useState({ totalCount: 3, verifiedCount: 2 });

  const [fullName, setFullName] = useState('');
  const [nisn, setNisn] = useState('');
  const [originSchool, setOriginSchool] = useState('');
  const [pathway, setPathway] = useState<PpdbApplicant['pathway']>('Zonasi');
  const [majorChoice, setMajorChoice] = useState<PpdbApplicant['majorChoice']>('MIPA');
  const [averageScore, setAverageScore] = useState('88.5');
  const [parentName, setParentName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [lookupResult, setLookupResult] = useState<Partial<PpdbApplicant> | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const refreshSummary = async () => {
    try {
      const data = await apiRequest<{
        totalCount: number;
        verifiedCount: number;
        recent: Array<Omit<PpdbApplicant, 'nisn' | 'parentName' | 'whatsapp' | 'address' | 'averageScore'>>;
      }>('/api/ppdb/summary');
      setRecent(data.recent);
      setCounts({ totalCount: data.totalCount, verifiedCount: data.verifiedCount });
      setLoadedSummary(true);
    } catch {
      // Keep graceful UI
    }
  };

  if (!loadedSummary) {
    void refreshSummary();
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setCreatedCode(null);
    try {
      const data = await apiRequest<{ applicant: { registrationCode: string } }>('/api/ppdb/register', {
        method: 'POST',
        body: {
          fullName,
          nisn,
          originSchool,
          pathway,
          majorChoice,
          averageScore: Number(averageScore),
          parentName,
          whatsapp,
          address,
        },
      });
      setCreatedCode(data.applicant.registrationCode);
      setFullName('');
      setNisn('');
      setOriginSchool('');
      setParentName('');
      setWhatsapp('');
      setAddress('');
      await refreshSummary();
      onPpdbSubmitted();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const data = await apiRequest<{ applicant: Partial<PpdbApplicant> }>(
        `/api/ppdb/status?q=${encodeURIComponent(searchQuery.trim())}`
      );
      setLookupResult(data.applicant);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Data tidak ditemukan.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleVerify = async (id: string, status: PpdbApplicant['status']) => {
    if (!token) return;
    try {
      await apiRequest(`/api/ppdb/${id}/verify`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      await refreshSummary();
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className={`text-xs font-medium ${tokens.primaryText}`}>
            Penerimaan Peserta Didik Baru (PPDB) · {SCHOOL_NAME}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            PPDB Online Tahun Ajaran 2026/2027
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Daftarkan calon peserta didik baru {SCHOOL_NAME} Padalarang secara daring dan pantau status verifikasi berkas secara real-time.
          </p>
        </div>
        <div
          className={`flex gap-6 border border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Pendaftar</p>
            <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {counts.totalCount}
            </p>
          </div>
          <div className="border-l border-slate-200 pl-6 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Terverifikasi</p>
            <p className={`font-mono text-xl font-semibold tabular-nums ${tokens.primaryText}`}>
              {counts.verifiedCount}
            </p>
          </div>
        </div>
      </div>

      {/* Registration & Status Lookup Grid */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div
          className={`border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Formulir Pendaftaran Calon Siswa
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Pastikan NISN terdiri dari 10 digit angka sesuai data MTs/SMP asal.
          </p>

          {!appearance.ppdbOpen && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              Pendaftaran PPDB online sedang ditutup sementara oleh Admin madrasah. Anda tetap dapat mengecek status pendaftaran melalui kolom di samping.
            </div>
          )}

          {createdCode && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span>Pendaftaran Berhasil Disimpan</span>
              </div>
              <p className="mt-1 text-xs">
                Nomor Pendaftaran Anda: <strong className="font-mono text-sm">{createdCode}</strong>.
                Simpan kode ini untuk memantau status kelulusan.
              </p>
            </div>
          )}

          {submitError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmit} className={`mt-5 grid gap-4 sm:grid-cols-2 ${!appearance.ppdbOpen ? 'pointer-events-none opacity-55' : ''}`}>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nama Lengkap Calon Siswa
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Muhammad Rizky Pratama"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                NISN (10 Digit)
              </label>
              <input
                type="text"
                required
                maxLength={10}
                value={nisn}
                onChange={(e) => setNisn(e.target.value.replace(/\D/g, ''))}
                placeholder="0098123456"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Asal Sekolah (MTs/SMP)
              </label>
              <input
                type="text"
                required
                value={originSchool}
                onChange={(e) => setOriginSchool(e.target.value)}
                placeholder="MTs Negeri 1 Bandung Barat"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Jalur Pendaftaran
              </label>
              <select
                value={pathway}
                onChange={(e) => setPathway(e.target.value as PpdbApplicant['pathway'])}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="Zonasi">Zonasi Bandung Barat</option>
                <option value="Prestasi">Prestasi Akademik / Tahfidz</option>
                <option value="Afirmasi">Afirmasi</option>
                <option value="Perpindahan">Perpindahan Tugas Orang Tua</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Pilihan Peminatan
              </label>
              <select
                value={majorChoice}
                onChange={(e) => setMajorChoice(e.target.value as PpdbApplicant['majorChoice'])}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="MIPA">MIPA (Matematika & Ilmu Alam)</option>
                <option value="IPS">IPS (Ilmu Sosial & Ekonomi)</option>
                <option value="Bahasa & Budaya">Bahasa & Ilmu Keagamaan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Rata-rata Rapor (50–100)
              </label>
              <input
                type="number"
                step="0.1"
                min="50"
                max="100"
                required
                value={averageScore}
                onChange={(e) => setAverageScore(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nama Orang Tua / Wali
              </label>
              <input
                type="text"
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="Nama lengkap wali"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                No. WhatsApp Aktif
              </label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Alamat Domisili Lengkap
              </label>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Kampung/Jalan, RT/RW, Desa, Kecamatan, Kabupaten"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 sm:w-auto ${tokens.primaryBtn}`}
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'Mengirim Pendaftaran...' : 'Kirim Formulir PPDB'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Status Checker + Recent Feed */}
        <div className="space-y-6 lg:col-span-5">
          <div
            className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Cek Status Pendaftaran
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Coba kode contoh: <span className="font-mono">PPDB-2026-0041</span> atau{' '}
              <span className="font-mono">PPDB-2026-0042</span>.
            </p>
            <form onSubmit={handleLookup} className="mt-4 flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Kode PPDB atau NISN"
                className="min-h-[42px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Cek</span>
              </button>
            </form>

            {lookupError && <p className="mt-3 text-xs font-medium text-red-600">{lookupError}</p>}

            {lookupResult && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
                <p className={`font-mono text-xs font-semibold ${tokens.primaryText}`}>
                  {lookupResult.registrationCode}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {lookupResult.fullName}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {lookupResult.originSchool} · Jalur {lookupResult.pathway} · {lookupResult.majorChoice}
                </p>
                <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-white">
                  Status: <span className={tokens.primaryText}>{lookupResult.status}</span>
                </p>
              </div>
            )}
          </div>

          <div
            className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Antrean Verifikasi Terbaru
            </h3>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {recent.map((item) => (
                <div key={item.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {item.fullName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{item.registrationCode}</span> · {item.pathway} ·{' '}
                        {item.majorChoice}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        item.status === 'Diterima'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.status === 'Terverifikasi'
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  {authUser?.role === 'admin' && item.status === 'Menunggu Verifikasi' && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleVerify(item.id, 'Terverifikasi')}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Verifikasi Berkas
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerify(item.id, 'Diterima')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium ${tokens.primaryBtn}`}
                      >
                        Tetapkan Diterima
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NewsView({
  news,
  authUser,
  token,
  appearance,
  onNewsCreated,
  onNewsDeleted,
}: {
  news: NewsItem[];
  authUser: AuthUser | null;
  token: string | null;
  appearance: SiteAppearanceSettings;
  onNewsCreated: (item: NewsItem) => void;
  onNewsDeleted?: (id: string) => void;
}) {
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  const [filter, setFilter] = useState<'Semua' | NewsItem['category']>('Semua');
  const [selectedArticle, setSelectedArticle] = useState<NewsItem | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NewsItem['category']>('Pengumuman');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categories: Array<'Semua' | NewsItem['category']> = [
    'Semua',
    'Prestasi',
    'Akademik',
    'Kegiatan',
    'Pengumuman',
  ];

  const filtered = filter === 'Semua' ? news : news.filter((item) => item.category === filter);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const data = await apiRequest<{ item: NewsItem }>('/api/news', {
        method: 'POST',
        token,
        body: { title, category, content },
      });
      onNewsCreated(data.item);
      setTitle('');
      setContent('');
      setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan berita.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className={`text-xs font-medium ${tokens.primaryText}`}>Warta & Informasi Resmi</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Berita & Agenda {SCHOOL_NAME}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === cat
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          {authUser && (authUser.role === 'teacher' || authUser.role === 'admin') && (
            <button
              type="button"
              onClick={() => setShowCreate((prev) => !prev)}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold ${tokens.primaryBtn}`}
            >
              {showCreate ? 'Tutup Form' : 'Terbitkan Berita'}
            </button>
          )}
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handlePublish}
          className={`space-y-4 border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Publikasikan Berita / Pengumuman Baru
          </h2>
          {error && <p className="text-xs font-medium text-red-600">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Judul Berita
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NewsItem['category'])}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="Pengumuman">Pengumuman</option>
                <option value="Akademik">Akademik</option>
                <option value="Prestasi">Prestasi</option>
                <option value="Kegiatan">Kegiatan</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Isi Lengkap
            </label>
            <textarea
              rows={4}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-emerald-700"
          >
            {saving ? 'Menerbitkan...' : 'Terbitkan & Siarkan Notifikasi'}
          </button>
        </form>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {filtered.map((item) => (
          <article
            key={item.id}
            className={`flex flex-col overflow-hidden border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            {item.imageUrl && (
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <SafeImage
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-full w-full object-cover"
                  fallbackTitle={item.category}
                />
              </div>
            )}
            <div className="flex flex-1 flex-col justify-between p-6">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className={`font-semibold ${tokens.primaryText}`}>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3 w-3" />
                    {formatIndonesianDate(item.date)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.author}</span>
                </div>
                <h2 className="mt-2 text-lg font-semibold leading-snug text-slate-900 dark:text-white">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.excerpt}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(item)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${tokens.primaryText}`}
                >
                  <span>Baca selengkapnya</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {authUser && (authUser.role === 'admin' || authUser.role === 'teacher') && token && onNewsDeleted && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest(`/api/news/${item.id}`, { method: 'DELETE', token });
                        onNewsDeleted(item.id);
                      } catch {
                        // ignore
                      }
                    }}
                    className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      {selectedArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div
            className={`max-h-[85vh] w-full max-w-2xl overflow-y-auto border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedArticle.category} · {formatIndonesianDate(selectedArticle.date)} ·{' '}
                  {selectedArticle.author}
                </p>
                <h2 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
                  {selectedArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label="Tutup artikel"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {selectedArticle.imageUrl && (
              <div className="mt-5 aspect-[16/9] overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                <SafeImage
                  src={selectedArticle.imageUrl}
                  alt={selectedArticle.title}
                  className="h-full w-full object-cover"
                  fallbackTitle={selectedArticle.category}
                />
              </div>
            )}
            <p className="mt-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {selectedArticle.content}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function EkstrakurikulerView({
  authUser,
  appearance,
  onOpenAdminEkskul,
}: {
  authUser: AuthUser | null;
  appearance: SiteAppearanceSettings;
  onOpenAdminEkskul?: () => void;
}) {
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  const [items, setItems] = useState<ExtracurricularItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | ExtracurricularItem['category']>(
    'Semua'
  );

  const loadItems = async () => {
    try {
      const data = await apiRequest<{ items: ExtracurricularItem[] }>('/api/extracurriculars');
      setItems(data.items);
      setLoaded(true);
    } catch {
      setLoaded(true);
    }
  };

  if (!loaded) {
    void loadItems();
  }

  const categories: Array<'Semua' | ExtracurricularItem['category']> = [
    'Semua',
    'Keagamaan',
    'Sains & Teknologi',
    'Olahraga & Bela Diri',
    'Seni & Literasi',
    'Kepemimpinan',
  ];

  const filtered =
    categoryFilter === 'Semua' ? items : items.filter((item) => item.category === categoryFilter);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className={`text-xs font-medium ${tokens.primaryText}`}>
            Pengembangan Bakat & Karakter · {SCHOOL_NAME}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {appearance.menus.ekstrakurikuler.label} Madrasah
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Kegiatan pembinaan minat, bakat, kepemimpinan, riset, dan olahraga resmi bagi seluruh siswa {SCHOOL_NAME} Padalarang.
          </p>
        </div>
        {authUser?.role === 'admin' && onOpenAdminEkskul && (
          <button
            type="button"
            onClick={onOpenAdminEkskul}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${tokens.primaryBtn}`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Kelola Ekstrakurikuler (Admin)</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              categoryFilter === cat
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div
          className={`border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 ${cardRadius}`}
        >
          Belum ada kegiatan ekstrakurikuler pada kategori ini.
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className={`flex flex-col overflow-hidden border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <SafeImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-full w-full object-cover"
                  fallbackTitle={item.name}
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <p className={`text-xs font-semibold ${tokens.primaryText}`}>{item.category}</p>
                  <h2 className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
                    {item.name}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>
                </div>
                <div className="mt-5 grid gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-2 dark:border-slate-800 dark:text-slate-300">
                  <div>
                    <span className="text-slate-400">Pembina: </span>
                    <span className="font-semibold text-slate-800 dark:text-white">{item.coach}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Lokasi: </span>
                    <span className="font-medium">{item.location}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" />
                      {item.schedule}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function MonitoringView({
  authUser,
  token,
  appearance,
}: {
  authUser: AuthUser | null;
  token: string | null;
  appearance: SiteAppearanceSettings;
}) {
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  const [rows, setRows] = useState<MonitoringStudentSummary[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [summary, setSummary] = useState({
    totalStudents: 0,
    hadirCount: 0,
    izinSakitCount: 0,
    belumCount: 0,
    averagePercentage: 0,
  });
  const [loaded, setLoaded] = useState(false);
  const [selectedClass, setSelectedClass] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewSelfie, setPreviewSelfie] = useState<{
    name: string;
    url: string;
    time: string;
  } | null>(null);

  // Google Drive Backup for Staff/Admin
  const [googleConnected, setGoogleConnected] = useState(Boolean(getGoogleAccessToken()));
  const [googleEmail, setGoogleEmail] = useState<string | null>(
    getCurrentGoogleUser()?.email || null
  );
  const [showDriveConfirm, setShowDriveConfirm] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [driveResult, setDriveResult] = useState<{
    message: string;
    folderUrl?: string;
    isError?: boolean;
  } | null>(null);

  const refreshMonitoring = async () => {
    try {
      const data = await apiRequest<{
        items: MonitoringStudentSummary[];
        classes: string[];
        summary: {
          totalStudents: number;
          hadirCount: number;
          izinSakitCount: number;
          belumCount: number;
          averagePercentage: number;
        };
      }>('/api/monitoring', { token: token || undefined });
      setRows(data.items);
      setClasses(data.classes);
      setSummary(data.summary);
      setLoaded(true);
    } catch {
      setLoaded(true);
    }
  };

  if (!loaded) {
    void refreshMonitoring();
    initGoogleAuth(
      (user) => {
        setGoogleConnected(true);
        setGoogleEmail(user.email);
      },
      () => {
        setGoogleConnected(false);
      }
    );
  }

  const filtered = rows.filter((item) => {
    const classMatch = selectedClass === 'Semua' || item.className === selectedClass;
    const q = searchQuery.trim().toLowerCase();
    const textMatch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.nis.toLowerCase().includes(q) ||
      item.className.toLowerCase().includes(q);
    return classMatch && textMatch;
  });

  const handleGoogleConnect = async () => {
    setDriveResult(null);
    try {
      const res = await googleSignIn();
      setGoogleConnected(true);
      setGoogleEmail(res.user.email);
    } catch (err) {
      setDriveResult({
        message: err instanceof Error ? err.message : 'Gagal menghubungkan akun Google.',
        isError: true,
      });
    }
  };

  const handleConfirmSyncDrive = async () => {
    if (!token) return;
    const accessToken = getGoogleAccessToken();
    if (!accessToken) {
      setShowDriveConfirm(false);
      setDriveResult({
        message: 'Silakan klik Sign in with Google terlebih dahulu.',
        isError: true,
      });
      return;
    }
    setSyncingDrive(true);
    setDriveResult(null);
    try {
      const recap = await apiRequest<FullRecapPayload>('/api/recap/full', { token });
      const res = await syncSchoolRecapToDrive(accessToken, recap);
      setShowDriveConfirm(false);
      setDriveResult({
        message: `Berhasil menyimpan ${res.uploadedFiles.length} berkas rekap (termasuk ${res.selfieCount} foto selfie presensi) ke Google Drive.`,
        folderUrl: res.folderUrl,
      });
    } catch (err) {
      setShowDriveConfirm(false);
      setDriveResult({
        message: err instanceof Error ? err.message : 'Gagal mengunggah rekap ke Google Drive.',
        isError: true,
      });
    } finally {
      setSyncingDrive(false);
    }
  };

  const isStaff = authUser?.role === 'admin' || authUser?.role === 'teacher';

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className={`text-xs font-medium ${tokens.primaryText}`}>
            Transparansi Kehadiran Untuk Orang Tua · {SCHOOL_NAME}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {appearance.menus.monitoring.label}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Orang tua dan wali murid dapat memantau langsung status absensi harian (Hadir, Izin, Sakit, atau Belum Presensi) beserta persentase kehadiran seluruh peserta didik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshMonitoring()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Segarkan Data</span>
          </button>

          {isStaff &&
            (!googleConnected ? (
              <GoogleSignInButton onClick={handleGoogleConnect} label="Sign in with Google (Drive)" />
            ) : (
              <button
                type="button"
                onClick={() => setShowDriveConfirm(true)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${tokens.primaryBtn}`}
              >
                <CloudUpload className="h-4 w-4" />
                <span>Simpan Rekap & Selfie ke Drive</span>
              </button>
            ))}
        </div>
      </div>

      {driveResult && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            driveResult.isError
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
          }`}
        >
          <span>{driveResult.message}</span>
          {driveResult.folderUrl && (
            <a
              href={driveResult.folderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <span>Buka Folder Google Drive</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div
          className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Siswa Terpantau</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {summary.totalStudents}
          </p>
        </div>
        <div
          className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Status Hadir Terakhir</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            {summary.hadirCount}
          </p>
        </div>
        <div
          className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Izin / Sakit / Belum</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
            {summary.izinSakitCount + summary.belumCount}
          </p>
        </div>
        <div
          className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Rata-rata Kehadiran</p>
          <p className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${tokens.primaryText}`}>
            {summary.averagePercentage}%
          </p>
        </div>
      </div>

      {/* Filters */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama siswa, NIS, atau kelas..."
            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-slate-500" />
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="Semua">Semua Kelas</option>
            {classes.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Monitoring Roster Table */}
      <div
        className={`overflow-hidden border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                <th className="px-4 py-3 font-semibold">Siswa</th>
                <th className="px-4 py-3 font-semibold">Kelas</th>
                <th className="px-4 py-3 font-semibold">Status Presensi</th>
                <th className="px-4 py-3 font-semibold">Waktu & Jarak</th>
                <th className="px-4 py-3 font-semibold">Persentase Kehadiran</th>
                {isStaff && <th className="px-4 py-3 font-semibold">Bukti Selfie</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isStaff ? 6 : 5}
                    className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Tidak ada data siswa yang sesuai filter pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.studentId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                          <SafeImage
                            src={item.photoUrl}
                            alt={item.name}
                            className="h-full w-full object-cover"
                            fallbackTitle={item.name}
                          />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{item.name}</p>
                          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            NIS {item.nis}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {item.className}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`text-xs font-bold ${
                          item.latestStatus === 'Hadir'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.latestStatus === 'Izin'
                              ? 'text-amber-700 dark:text-amber-400'
                              : item.latestStatus === 'Sakit'
                                ? 'text-blue-700 dark:text-blue-400'
                                : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {item.latestStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {item.latestDate ? (
                        <div>
                          <p className="font-mono tabular-nums">
                            {formatIndonesianDate(item.latestDate)} · {item.latestTime} WIB
                          </p>
                          {item.distanceMeters !== undefined && (
                            <p className="text-[11px] text-slate-500">
                              Radius {item.distanceMeters} m dari kampus
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum tercatat hari ini</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="w-40 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                            {item.attendancePercentage}%
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {item.presentCount}H · {item.excusedCount}I/S
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className={`h-full transition-all ${
                              item.attendancePercentage >= 80
                                ? 'bg-emerald-600'
                                : item.attendancePercentage >= 60
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                            }`}
                            style={{ width: `${item.attendancePercentage}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    {isStaff && (
                      <td className="px-4 py-3.5 text-xs">
                        {item.selfieUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSelfie({
                                name: item.name,
                                url: item.selfieUrl!,
                                time: `${item.latestDate} ${item.latestTime} WIB`,
                              })
                            }
                            className={`inline-flex items-center gap-1 font-semibold hover:underline ${tokens.primaryText}`}
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Lihat Selfie</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selfie Preview Modal */}
      {previewSelfie && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div
            className={`w-full max-w-md border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Foto Selfie Presensi · {previewSelfie.name}
                </p>
                <p className="font-mono text-xs text-slate-500">{previewSelfie.time}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSelfie(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800">
              <img
                src={previewSelfie.url}
                alt={`Selfie ${previewSelfie.name}`}
                className="max-h-96 w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Google Drive Sync */}
      {showDriveConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div
            className={`w-full max-w-md border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Konfirmasi Simpan Rekap ke Google Drive
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Anda akan membuat folder <strong>Rekap MAS Uswatun Hasanah</strong> pada akun Google{' '}
              <strong>{googleEmail || 'terhubung'}</strong> dan mengunggah seluruh foto selfie presensi, file CSV monitoring kehadiran ({rows.length} siswa), data master siswa/guru, serta arsip JSON lengkap.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={syncingDrive}
                onClick={() => setShowDriveConfirm(false)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={syncingDrive}
                onClick={handleConfirmSyncDrive}
                className={`min-h-[38px] rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60 ${tokens.primaryBtn}`}
              >
                {syncingDrive ? 'Mengunggah ke Drive...' : 'Konfirmasi & Unggah'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

