import type { SiteAppearanceSettings } from '../types/school.ts';

export const SCHOOL_LOGO_PATH =
  '/assets/aistudio/Gemini_Generated_Image_in1o6kin1o6kin1o_3a2e807f.jpg';
export const SCHOOL_NAME = 'MAS Uswatun Hasanah';
export const SCHOOL_ADDRESS =
  'Jl. Jayamekar No. 83, Jayamekar, Padalarang, Kabupaten Bandung Barat 40553';
export const ASSESSMENT_PORTAL_URL = 'https://portal-assessment-mas-uswatun-hasan.vercel.app/';

export const DEFAULT_APPEARANCE: SiteAppearanceSettings = {
  schoolLogoUrl: SCHOOL_LOGO_PATH,
  themeId: 'zamrud',
  colorMode: 'light',
  wallpaperPreset: 'clean',
  customWallpaperUrl: '',
  wallpaperOpacity: 18,
  runningText: 'Selamat Datang Di Website Resmi MAS Uswatun Hasanah',
  showRunningText: true,
  runningSpeed: 'normal',
  borderRadius: 'balanced',
  showHeroImage: true,
  heroImageUrl: '/src/assets/images/news_school_library_1796032731939.jpg',
  heroTagline: 'Madrasah Aliyah Swasta · Padalarang, Bandung Barat',
  heroTitle: 'Pendidikan berkarakter akhlakul karimah dengan sistem madrasah modern.',
  heroDescription:
    'MAS Uswatun Hasanah (Jl. Jayamekar No. 83, Jayamekar, Padalarang, Kabupaten Bandung Barat 40553) menghadirkan portal sekolah yang ringan, aman, dan mudah digunakan dari Android, iPhone, tablet, maupun laptop.',
  heroPrimaryCta: 'Daftar PPDB 2026',
  heroSecondaryCta: 'Buka Dashboard Siswa',
  showProofStrip: true,
  proofStats: [
    { value: '750+', label: 'Siswa aktif kelas X–XII' },
    { value: '96,8%', label: 'Lulus PTN, PTKIN & Vokasi' },
    { value: 'Akreditasi A', label: 'Terakreditasi BAN-SM' },
    { value: '7 Portal', label: 'Tersinkronisasi notifikasi real-time' },
  ],
  modulesSectionTitle: 'Layanan Akademik & Kesiswaan Terpadu',
  modulesSectionSubtitle:
    'Akses langsung seluruh portal MAS Uswatun Hasanah dalam satu antarmuka responsif.',
  showModulesSection: true,
  showTestimonialsSection: true,
  testimonialsSectionTitle: 'Testimoni Alumni, Siswa & Wali Murid',
  testimonialsSectionSubtitle:
    'Kisah nyata lulusan berprestasi dan pengalaman belajar di MAS Uswatun Hasanah Padalarang.',
  testimonialsAutoScroll: true,
  testimonials: [
    {
      id: 'testi-1',
      name: 'Muhammad Fajar Ramadhan',
      roleOrBatch: 'Alumni 2024 · Teknik Informatika UIN SGD Bandung',
      quote:
        'Pembinaan karakter, tahfidz, dan bimbingan karir BK di MAS Uswatun Hasanah sangat membantu saya menembus jurusan impian di perguruan tinggi negeri.',
      photoUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    },
    {
      id: 'testi-2',
      name: 'Siti Aisyah Nurhaliza',
      roleOrBatch: 'Alumni 2023 · Pendidikan Dokter UNPAD',
      quote:
        'Guru-guru sangat sabar membimbing riset sains dan olimpiade madrasah. Suasana belajarnya religius sekaligus melek teknologi.',
      photoUrl: '/src/assets/images/news_robotics_lab_1796032732235.jpg',
    },
    {
      id: 'testi-3',
      name: 'H. Ahmad Fauzi',
      roleOrBatch: 'Wali Siswa Kelas XI IPA · Padalarang',
      quote:
        'Portal digital presensi dan nilai membuat kami orang tua selalu tenang memantau perkembangan belajar anak langsung dari HP.',
      photoUrl: '/src/assets/images/news_school_library_1796032731939.jpg',
    },
    {
      id: 'testi-4',
      name: 'Rizky Maulana',
      roleOrBatch: 'Alumni 2025 · Beasiswa Santri Berprestasi',
      quote:
        'Lingkungan madrasah yang nyaman di Jayamekar Padalarang membentuk kedisiplinan dan kemandirian saya hingga ke bangku kuliah.',
      photoUrl: '/src/assets/images/book_stem_atlas_1796032730729.jpg',
    },
  ],
  showNewsSection: true,
  newsSectionTitle: 'Berita & Pengumuman Terbaru',
  newsSectionSubtitle:
    'Informasi resmi prestasi siswa, jadwal akademik, dan agenda kegiatan madrasah.',
  showAssuranceBanner: true,
  assuranceBadge: 'Arsitektur Aman & Ramah Semua Perangkat',
  assuranceTitle: 'Akses cepat di Android, iPhone, Tablet, maupun Laptop',
  assuranceDescription:
    'Seluruh sesi pengguna diverifikasi oleh server dengan token bertanda tangan kriptografis di memori, kata sandi dienkripsi dengan scrypt dan salt acak, serta dilengkapi pusat kendali penuh di panel Admin.',
  assuranceCtaLabel: 'Cek Notifikasi Real-Time',
  contactEmail: 'info@masuswatunhasanah.sch.id',
  ppdbOpen: true,
  assessmentPortalUrl: ASSESSMENT_PORTAL_URL,
  assessmentIntegrationMode: 'embed',
  profile: {
    tagline: 'Profil Madrasah & Lokasi Kampus',
    schoolTitle: 'MAS Uswatun Hasanah',
    introDescription:
      'Jl. Jayamekar No. 83, Jayamekar, Padalarang, Kabupaten Bandung Barat 40553 · Memadukan pendidikan keislaman, penguasaan sains & teknologi, dan tata kelola akademik digital terintegrasi.',
    showPrincipalSection: true,
    principalSectionLabel: 'Sambutan Kepala Madrasah',
    principalName: 'Drs. H. Santoso Wijaya, M.Pd.',
    principalPhotoUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    principalQuote:
      '“Selamat datang di website resmi MAS Uswatun Hasanah. Kami berkomitmen menghadirkan layanan pendidikan madrasah yang unggul dalam akhlakul karimah, prestasi akademik, serta keterbukaan informasi bagi siswa, orang tua, dan masyarakat Padalarang, Kabupaten Bandung Barat.”',
    regionLabel: 'Padalarang, Bandung Barat',
    accreditationLabel: 'Madrasah Aliyah · Akreditasi A',
    showVisionMission: true,
    visionTitle: 'Visi Madrasah',
    visionText:
      'Mewujudkan generasi muslim yang beriman, bertakwa, berakhlakul karimah, unggul dalam prestasi sains dan literasi digital, serta siap berkontribusi bagi masyarakat.',
    missionTitle: 'Misi Strategis',
    missions: [
      '01. Menyelenggarakan pembelajaran Kurikulum Merdeka berpadu dengan penguatan nilai keislaman.',
      '02. Menyediakan sistem presensi, penilaian, perpustakaan, dan bimbingan konseling digital yang aman.',
      '03. Memastikan keterbukaan informasi madrasah kepada orang tua melalui notifikasi real-time.',
    ],
    showMapSection: true,
    mapTitle: 'Peta Lokasi MAS Uswatun Hasanah',
    mapSubtitle: 'Jl. Jayamekar No. 83, Jayamekar, Padalarang, Kabupaten Bandung Barat 40553',
  },
  menus: {
    profil: { visible: true, label: 'Profil' },
    ppdb: { visible: true, label: 'PPDB' },
    berita: { visible: true, label: 'Berita' },
    testimoni: { visible: true, label: 'Testimoni' },
    ekstrakurikuler: { visible: true, label: 'Ekstrakurikuler' },
    monitoring: { visible: true, label: 'Monitoring Siswa' },
    presensi: { visible: true, label: 'Presensi Digital' },
    nilai: { visible: true, label: 'Manajemen Nilai' },
    perpustakaan: { visible: true, label: 'Perpustakaan' },
    bk: { visible: true, label: 'Bimbingan Konseling' },
    assessment: { visible: true, label: 'Assessment Siswa' },
    notifikasi: { visible: true, label: 'Notifikasi Live' },
  },
  updatedAt: '',
  updatedBy: 'Sistem Madrasah',
};

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeAssetOrHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/api/media/')
  ) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

export interface ThemeTokens {
  primaryBtn: string;
  primaryText: string;
  primarySoftBg: string;
  primaryBorder: string;
  accentBar: string;
}

export function getThemeTokens(themeId: SiteAppearanceSettings['themeId']): ThemeTokens {
  switch (themeId) {
    case 'biru':
      return {
        primaryBtn: 'bg-blue-700 hover:bg-blue-800 text-white',
        primaryText: 'text-blue-700 dark:text-blue-400',
        primarySoftBg: 'bg-blue-50/70 dark:bg-blue-950/40',
        primaryBorder: 'border-blue-700',
        accentBar: 'bg-blue-900 text-white dark:bg-blue-950',
      };
    case 'emas':
      return {
        primaryBtn: 'bg-amber-700 hover:bg-amber-800 text-white',
        primaryText: 'text-amber-700 dark:text-amber-400',
        primarySoftBg: 'bg-amber-50/70 dark:bg-amber-950/40',
        primaryBorder: 'border-amber-700',
        accentBar: 'bg-amber-900 text-amber-50 dark:bg-amber-950',
      };
    case 'gelap':
    case 'zamrud':
    default:
      return {
        primaryBtn: 'bg-emerald-700 hover:bg-emerald-800 text-white',
        primaryText: 'text-emerald-700 dark:text-emerald-400',
        primarySoftBg: 'bg-emerald-50/70 dark:bg-emerald-950/40',
        primaryBorder: 'border-emerald-700',
        accentBar: 'bg-emerald-900 text-emerald-50 dark:bg-emerald-950',
      };
  }
}

export function getRadiusClass(radius: SiteAppearanceSettings['borderRadius']): string {
  if (radius === 'sharp') return 'rounded-lg';
  if (radius === 'soft') return 'rounded-2xl';
  return 'rounded-xl';
}

