import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ActivityScheduleItem,
  AssessmentDetail,
  AssessmentQuestion,
  AssessmentSubmissionResult,
  AssessmentSummary,
  AttendanceRecord,
  AuthUser,
  BkDiagnosticQuestion,
  BkDiagnosticSubmission,
  BkMenteeRecord,
  BkPersonalityQuestion,
  BkPersonalitySubmission,
  CounselingRequest,
  ExtracurricularItem,
  GradeRecord,
  LibraryBook,
  LibraryLoan,
  MonitoringStudentSummary,
  NewsItem,
  PersonalityDimension,
  PpdbApplicant,
  ProfilePageSettings,
  RealtimeNotification,
  SiteAppearanceSettings,
  StudentDirectoryRecord,
  TeacherDirectoryRecord,
  TestimonialItem,
} from './src/types/school.ts';
import { DEFAULT_APPEARANCE as BASE_DEFAULT_APPEARANCE } from './src/lib/theme.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const IS_VERCEL = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

// Deterministic per-deployment fallback only on stateless Vercel serverless if SESSION_SECRET is unset;
// ephemeral cryptographic secret per boot elsewhere.
function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  if (IS_VERCEL) {
    const seed =
      process.env.VERCEL_PROJECT_ID ||
      process.env.VERCEL_GIT_REPO_ID ||
      process.env.VERCEL_URL ||
      'vercel-deployment-secret';
    return crypto.createHmac('sha256', 'mas-uswatun-hasanah-session').update(seed).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

const SCHOOL_NAME = 'MAS Uswatun Hasanah';
const SCHOOL_ADDRESS =
  'Jl. Jayamekar No. 83, Jayamekar, Padalarang, Kabupaten Bandung Barat 40553';
const SCHOOL_LOGO_URL = '/assets/aistudio/Gemini_Generated_Image_in1o6kin1o6kin1o_3a2e807f.jpg';
const VALID_CLASS_CODES = new Set(['USWAH-2026', 'UH-PAGI', 'HADIR-UH', 'CND-2026']);

// Cached geocoding result obtained from Google Maps Geocoding REST API (never hardcoded)
let cachedSchoolCoords: { lat: number; lng: number; formattedAddress?: string } | null = null;
let lastGeocodeAttempt = 0;

async function resolveSchoolCoordinates(
  apiKey: string
): Promise<{ lat: number; lng: number; formattedAddress?: string } | null> {
  if (cachedSchoolCoords) return cachedSchoolCoords;
  if (!apiKey) return null;
  if (Date.now() - lastGeocodeAttempt < 60_000) return null;
  lastGeocodeAttempt = Date.now();

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      SCHOOL_ADDRESS
    )}&language=id&region=ID&key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = (await response.json()) as {
      status?: string;
      results?: Array<{
        formatted_address?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
      }>;
    };
    const first = data.results?.[0];
    const lat = first?.geometry?.location?.lat;
    const lng = first?.geometry?.location?.lng;
    if (data.status === 'OK' && typeof lat === 'number' && typeof lng === 'number') {
      cachedSchoolCoords = {
        lat,
        lng,
        formattedAddress: first?.formatted_address || SCHOOL_ADDRESS,
      };
      return cachedSchoolCoords;
    }
  } catch {
    // Graceful fallback if geocoding service is unreachable
  }
  return null;
}

// --- Security Helpers ---
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function constantTimeCompareString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface TokenPayload {
  sub: string;
  role: AuthUser['role'];
  name?: string;
  email?: string;
  nisOrNip?: string;
  className?: string;
  isDemo?: boolean;
  exp: number;
}

function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    nisOrNip: user.nisOrNip,
    className: user.className,
    isDemo: user.isDemo,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!constantTimeCompareString(signature, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeText(value: unknown, maxLength = 240): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

function sanitizeImageUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return '';
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/api/media/')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// --- Simple In-Memory Rate Limiter ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Terlalu banyak permintaan. Silakan tunggu beberapa saat.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// --- Server-Authoritative Appearance, Homepage, Profil, Testimonials & Menu Control ---
const DEFAULT_APPEARANCE: SiteAppearanceSettings = {
  ...BASE_DEFAULT_APPEARANCE,
  updatedAt: new Date().toISOString(),
  updatedBy: 'Sistem Madrasah',
};

function cloneAppearance(src: SiteAppearanceSettings): SiteAppearanceSettings {
  return {
    ...src,
    proofStats: src.proofStats.map((s) => ({ ...s })),
    testimonials: src.testimonials.map((t) => ({ ...t })),
    profile: {
      ...src.profile,
      missions: [...src.profile.missions],
    },
    menus: {
      profil: { ...src.menus.profil },
      ppdb: { ...src.menus.ppdb },
      berita: { ...src.menus.berita },
      testimoni: { ...src.menus.testimoni },
      ekstrakurikuler: { ...src.menus.ekstrakurikuler },
      monitoring: { ...src.menus.monitoring },
      presensi: { ...src.menus.presensi },
      nilai: { ...src.menus.nilai },
      perpustakaan: { ...src.menus.perpustakaan },
      bk: { ...src.menus.bk },
      assessment: { ...src.menus.assessment },
      notifikasi: { ...src.menus.notifikasi },
    },
  };
}

let siteAppearance: SiteAppearanceSettings = cloneAppearance(DEFAULT_APPEARANCE);

// In-memory store for uploaded images (strictly raster png/jpeg/webp/gif)
const uploadedMedia = new Map<string, { mimeType: string; buffer: Buffer }>();

function storeBase64Image(dataUrl: string, maxBytes = 3.5 * 1024 * 1024): string | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) return null;
  const id = `img-${crypto.randomUUID().slice(0, 12)}`;
  uploadedMedia.set(id, { mimeType, buffer });
  return `/api/media/${id}`;
}

// --- Server-Authoritative State Store ---
interface StoredUser extends AuthUser {
  passwordHash?: string;
  isBkCounselor?: boolean;
}

const users = new Map<string, StoredUser>();
const emailIndex = new Map<string, string>();
let adminClaimedHash: string | null = null;

// Sandboxed demo student profile (no hardcoded password; accessed via scoped /api/auth/demo-student)
const demoStudent: StoredUser = {
  id: 'stu-20261001',
  name: 'Nadia Putri Pratama',
  email: 'nadia.pratama@siswa.masuswatunhasanah.sch.id',
  role: 'student',
  nisOrNip: '20261001',
  className: 'XI IPA 1',
  dateOfBirth: '2009-05-14',
  photoUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
  isDemo: true,
};
users.set(demoStudent.id, demoStudent);
emailIndex.set(demoStudent.email, demoStudent.id);

// Seeded sample students & teachers (all manageable via Admin CRUD)
const seededStudents: Array<Omit<StoredUser, 'role' | 'passwordHash'> & { initialPass?: string }> = [
  {
    id: 'stu-20261002',
    name: 'Ahmad Fauzan Hakim',
    email: 'ahmad.fauzan@siswa.masuswatunhasanah.sch.id',
    nisOrNip: '20261002',
    className: 'XI IPA 1',
    dateOfBirth: '2009-08-21',
    photoUrl: '/src/assets/images/news_robotics_lab_1796032732235.jpg',
  },
  {
    id: 'stu-20261003',
    name: 'Siti Zahra Khairunnisa',
    email: 'siti.zahra@siswa.masuswatunhasanah.sch.id',
    nisOrNip: '20261003',
    className: 'XI IPA 1',
    dateOfBirth: '2009-02-11',
    photoUrl: '/src/assets/images/news_school_library_1796032731939.jpg',
  },
  {
    id: 'stu-20261004',
    name: 'Muhammad Rizky Al-Ghifari',
    email: 'rizky.ghifari@siswa.masuswatunhasanah.sch.id',
    nisOrNip: '20261004',
    className: 'X MIPA 1',
    dateOfBirth: '2010-03-19',
    photoUrl: '/src/assets/images/book_stem_atlas_1796032730729.jpg',
  },
  {
    id: 'stu-20261005',
    name: 'Aulia Rahmawati',
    email: 'aulia.rahma@siswa.masuswatunhasanah.sch.id',
    nisOrNip: '20261005',
    className: 'XI IPS 1',
    dateOfBirth: '2009-11-04',
    photoUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
  },
  {
    id: 'stu-20261006',
    name: 'Dimas Pratama Putra',
    email: 'dimas.pratama@siswa.masuswatunhasanah.sch.id',
    nisOrNip: '20261006',
    className: 'XII IPA 1',
    dateOfBirth: '2008-07-28',
    photoUrl: '/src/assets/images/news_robotics_lab_1796032732235.jpg',
  },
];

for (const st of seededStudents) {
  const rec: StoredUser = {
    ...st,
    role: 'student',
  };
  users.set(rec.id, rec);
  emailIndex.set(rec.email, rec.id);
}

const seededTeachers: Array<Omit<StoredUser, 'role' | 'passwordHash'>> = [
  {
    id: 'tch-198801',
    name: 'Ayu Lestari, M.Pd.',
    email: 'ayu.lestari@masuswatunhasanah.sch.id',
    nisOrNip: '198804122014022001',
    className: 'Bimbingan Konseling',
    subject: 'Bimbingan Konseling & Karir',
    isBkCounselor: true,
    photoUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
  },
  {
    id: 'tch-198502',
    name: 'Dra. Ratna Sari Dewi, M.Pd.',
    email: 'ratna.dewi@masuswatunhasanah.sch.id',
    nisOrNip: '198509182010012004',
    className: 'Matematika Tingkat Lanjut',
    subject: 'Matematika Tingkat Lanjut',
    isBkCounselor: false,
    photoUrl: '/src/assets/images/news_school_library_1796032731939.jpg',
  },
  {
    id: 'tch-199103',
    name: 'Fajar Nugroho, S.Kom.',
    email: 'fajar.nugroho@masuswatunhasanah.sch.id',
    nisOrNip: '199103052019031002',
    className: 'Informatika & Robotika',
    subject: 'Informatika & Pemrograman',
    isBkCounselor: false,
    photoUrl: '/src/assets/images/news_robotics_lab_1796032732235.jpg',
  },
];

for (const tc of seededTeachers) {
  const rec: StoredUser = {
    ...tc,
    role: 'teacher',
  };
  users.set(rec.id, rec);
  emailIndex.set(rec.email, rec.id);
}

const extracurriculars: ExtracurricularItem[] = [
  {
    id: 'ekskul-1',
    name: 'Tahfidz & Tilawah Al-Quran',
    category: 'Keagamaan',
    coach: 'Ust. H. Ahmad Munawar, M.Ag.',
    schedule: 'Selasa & Kamis · 15:30 – 17:00 WIB',
    location: 'Masjid Utama MAS Uswatun Hasanah',
    description:
      'Pembinaan hafalan Al-Quran bersanad, tajwid, dan seni tilawah untuk mencetak kader qori dan hafizh berprestasi di tingkat kabupaten hingga nasional.',
    imageUrl: '/src/assets/images/news_school_library_1796032731939.jpg',
  },
  {
    id: 'ekskul-2',
    name: 'KIR & Robotika Madrasah',
    category: 'Sains & Teknologi',
    coach: 'Fajar Nugroho, S.Kom.',
    schedule: 'Rabu & Sabtu · 14:30 – 16:30 WIB',
    location: 'Lab Komputer & Sains Terpadu',
    description:
      'Klub riset ilmiah remaja, pemrograman mikrokontroler, IoT, dan persiapan Kompetisi Sains Madrasah (KSM) serta MYRES.',
    imageUrl: '/src/assets/images/news_robotics_lab_1796032732235.jpg',
  },
  {
    id: 'ekskul-3',
    name: 'Pramuka Penegak Ambalan Uswatun Hasanah',
    category: 'Kepemimpinan',
    coach: 'Drs. Hendra Wijaya',
    schedule: 'Sabtu · 08:00 – 11:30 WIB',
    location: 'Lapangan Utama Madrasah',
    description:
      'Membentuk kemandirian, disiplin, keterampilan baris-berbaris, pertolongan pertama, serta jiwa kepemimpinan islami.',
    imageUrl: '/src/assets/images/book_stem_atlas_1796032730729.jpg',
  },
  {
    id: 'ekskul-4',
    name: 'Pencak Silat & Futsal Madrasah',
    category: 'Olahraga & Bela Diri',
    coach: 'Rizal Ramdani, S.Pd.',
    schedule: 'Jumat · 15:00 – 17:00 WIB',
    location: 'GOR & Lapangan Olahraga Jayamekar',
    description:
      'Wadah pengembangan kebugaran fisik, sportivitas tim, dan prestasi kejuaraan olahraga pelajar Bandung Barat.',
    imageUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
  },
];

const activitySchedules: ActivityScheduleItem[] = [
  {
    id: 'sch-1',
    title: 'Matematika Tingkat Lanjut',
    category: 'Pembelajaran',
    dayOrDate: 'Senin',
    timeRange: '07:00 – 08:30 WIB',
    room: 'R. XI-IPA-1',
    picName: 'Dra. Ratna Sari Dewi, M.Pd.',
    targetClass: 'XI IPA 1',
  },
  {
    id: 'sch-2',
    title: 'Al-Quran Hadis & Akhlak',
    category: 'Pembelajaran',
    dayOrDate: 'Senin',
    timeRange: '08:45 – 10:15 WIB',
    room: 'R. XI-IPA-1',
    picName: 'Ust. H. Ahmad Munawar, M.Ag.',
    targetClass: 'XI IPA 1',
  },
  {
    id: 'sch-3',
    title: 'Informatika & Keamanan Web',
    category: 'Pembelajaran',
    dayOrDate: 'Senin',
    timeRange: '10:30 – 12:00 WIB',
    room: 'Lab Komputer',
    picName: 'Fajar Nugroho, S.Kom.',
    targetClass: 'XI IPA 1',
  },
  {
    id: 'sch-4',
    title: 'Layanan Bimbingan Konseling & Pemetaan Karir',
    category: 'Kegiatan Madrasah',
    dayOrDate: 'Rabu',
    timeRange: '13:00 – 14:30 WIB',
    room: 'Ruang BK Madrasah',
    picName: 'Ayu Lestari, M.Pd.',
    targetClass: 'Kelas XI & XII',
  },
  {
    id: 'sch-5',
    title: 'Latihan Gabungan KIR & Robotika',
    category: 'Ekstrakurikuler',
    dayOrDate: 'Sabtu',
    timeRange: '14:30 – 16:30 WIB',
    room: 'Lab Sains & Komputer',
    picName: 'Fajar Nugroho, S.Kom.',
    targetClass: 'Semua Kelas',
  },
];

const bkDiagnosticQuestions: BkDiagnosticQuestion[] = [
  {
    id: 'diag-1',
    category: 'Kesiapan Belajar',
    prompt: 'Seberapa teratur Anda menyusun jadwal belajar mandiri di rumah setiap minggu?',
    options: [
      { label: 'Selalu memiliki jadwal tertulis dan konsisten dijalankan', score: 4 },
      { label: 'Cukup teratur, terutama menjelang ulangan atau tugas', score: 3 },
      { label: 'Kadang belajar jika ada tugas mendesak saja', score: 2 },
      { label: 'Belum memiliki jadwal belajar teratur sama sekali', score: 1 },
    ],
  },
  {
    id: 'diag-2',
    category: 'Kesehatan Mental',
    prompt: 'Bagaimana kondisi fokus dan pengelolaan stres Anda saat menghadapi banyak tugas madrasah?',
    options: [
      { label: 'Tetap tenang, mampu memprioritaskan tugas satu per satu', score: 4 },
      { label: 'Sesekali cemas, namun cepat pulih dan selesai tepat waktu', score: 3 },
      { label: 'Sering merasa tertekan dan menunda pekerjaan', score: 2 },
      { label: 'Merasa kewalahan dan membutuhkan pendampingan intensif', score: 1 },
    ],
  },
  {
    id: 'diag-3',
    category: 'Karir & Masa Depan',
    prompt: 'Sejauh mana Anda sudah mengenali minat jurusan kuliah atau karir setelah lulus MA?',
    options: [
      { label: 'Sangat jelas, sudah memetakan target PTN/PTKIN dan syarat nilainya', score: 4 },
      { label: 'Punya 2–3 pilihan jurusan dan sedang menggali informasi', score: 3 },
      { label: 'Masih ragu menentukan antara sains, sosial, atau vokasi', score: 2 },
      { label: 'Belum mengetahui minat dan rencana setelah lulus', score: 1 },
    ],
  },
  {
    id: 'diag-4',
    category: 'Kedisiplinan',
    prompt: 'Bagaimana ketepatan waktu kehadiran dan kepatuhan Anda terhadap tata tertib madrasah?',
    options: [
      { label: 'Selalu hadir tepat waktu sebelum bel masuk dan menjaga adab', score: 4 },
      { label: 'Hampir selalu tepat waktu, sesekali terkendala perjalanan', score: 3 },
      { label: 'Beberapa kali terlambat atau lupa mengerjakan tugas tepat waktu', score: 2 },
      { label: 'Sering terlambat dan kesulitan mengatur waktu pagi', score: 1 },
    ],
  },
  {
    id: 'diag-5',
    category: 'Kesiapan Belajar',
    prompt: 'Saat mengalami kesulitan memahami pelajaran tertentu, langkah apa yang biasanya Anda ambil?',
    options: [
      { label: 'Langsung bertanya kepada guru, teman sebaya, atau mencari referensi', score: 4 },
      { label: 'Mencari video atau catatan tambahan secara mandiri', score: 3 },
      { label: 'Menunggu hingga mendekati ujian baru mempelajarinya', score: 2 },
      { label: 'Membiarkannya saja tanpa tindak lanjut', score: 1 },
    ],
  },
];

const bkDiagnosticSubmissions: BkDiagnosticSubmission[] = [];

const bkPersonalityQuestions: BkPersonalityQuestion[] = [
  {
    id: 'pers-1',
    prompt: 'Ketika mendapat proyek kelompok di kelas, peran apa yang paling Anda nikmati?',
    options: [
      { label: 'Menganalisis data, menyusun logika, dan memastikan fakta akurat', dimension: 'Analitis', weight: 3 },
      { label: 'Merancang tampilan visual, konsep unik, atau ide presentasi baru', dimension: 'Kreatif', weight: 3 },
      { label: 'Mengkoordinasikan teman, mempresentasikan, dan menjaga kekompakan', dimension: 'Sosial', weight: 3 },
      { label: 'Membuat prototipe fisik, alat, atau langsung mengeksekusi teknis', dimension: 'Praktis', weight: 3 },
    ],
  },
  {
    id: 'pers-2',
    prompt: 'Aktivitas waktu luang mana yang paling membuat Anda bersemangat?',
    options: [
      { label: 'Memecahkan teka-teki logika, riset sains, atau coding', dimension: 'Analitis', weight: 3 },
      { label: 'Menggambar, menulis cerita, fotografi, atau desain digital', dimension: 'Kreatif', weight: 3 },
      { label: 'Berdiskusi, berorganisasi di OSIS/Rohis, atau membantu teman', dimension: 'Sosial', weight: 3 },
      { label: 'Merakit perangkat elektronik, olahraga, atau kegiatan lapangan', dimension: 'Praktis', weight: 3 },
    ],
  },
  {
    id: 'pers-3',
    prompt: 'Gaya belajar mana yang membuat Anda paling cepat memahami materi?',
    options: [
      { label: 'Memahami pola, rumus, dan hubungan sebab-akibat secara terstruktur', dimension: 'Analitis', weight: 3 },
      { label: 'Menggunakan mind-map berwarna, ilustrasi, atau analogi imajinatif', dimension: 'Kreatif', weight: 3 },
      { label: 'Belajar kelompok, tanya-jawab lisan, dan menjelaskan ulang ke teman', dimension: 'Sosial', weight: 3 },
      { label: 'Praktik langsung di laboratorium atau simulasi kasus nyata', dimension: 'Praktis', weight: 3 },
    ],
  },
  {
    id: 'pers-4',
    prompt: 'Jika memilih program unggulan setelah lulus MA, bidang mana yang paling menarik?',
    options: [
      { label: 'Ilmu Komputer, Matematika, Farmasi, atau Analisis Data', dimension: 'Analitis', weight: 3 },
      { label: 'Arsitektur, Desain Komunikasi Visual, Sastra, atau Media Kreatif', dimension: 'Kreatif', weight: 3 },
      { label: 'Psikologi, Pendidikan, Hukum, Komunikasi, atau Ilmu Agama/Dakwah', dimension: 'Sosial', weight: 3 },
      { label: 'Teknik Sipil/Mesin, Agroteknologi, Manajemen Lapangan, atau Kedokteran Klinis', dimension: 'Praktis', weight: 3 },
    ],
  },
  {
    id: 'pers-5',
    prompt: 'Saat menghadapi masalah mendadak dalam kegiatan OSIS atau kelas, reaksi pertama Anda adalah...',
    options: [
      { label: 'Mencari akar masalah dan membandingkan opsi solusi paling efisien', dimension: 'Analitis', weight: 3 },
      { label: 'Memikirkan alternatif di luar kebiasaan agar acara tetap menarik', dimension: 'Kreatif', weight: 3 },
      { label: 'Mengajak rekan bermusyawarah dan menenangkan suasana tim', dimension: 'Sosial', weight: 3 },
      { label: 'Segera turun tangan memperbaiki perlengkapan atau teknis di lokasi', dimension: 'Praktis', weight: 3 },
    ],
  },
];

const bkPersonalitySubmissions: BkPersonalitySubmission[] = [];

const bkMentees: BkMenteeRecord[] = [
  {
    id: 'mentee-1',
    studentName: 'Nadia Putri Pratama',
    nis: '20261001',
    className: 'XI IPA 1',
    homeroomTeacher: 'Dra. Ratna Sari Dewi, M.Pd.',
    focusArea: 'Pemetaan SNBP & SPAN-PTKIN Informatika',
    counselorNote: 'Konsisten di peringkat 3 besar kelas, diarahkan ikut KSM Informatika.',
    status: 'Pemantauan Rutin',
    updatedAt: '2026-11-28',
  },
  {
    id: 'mentee-2',
    studentName: 'Ahmad Fauzan Hakim',
    nis: '20261002',
    className: 'XI IPA 1',
    homeroomTeacher: 'Dra. Ratna Sari Dewi, M.Pd.',
    focusArea: 'Penguatan Manajemen Waktu Belajar & Ekstrakurikuler',
    counselorNote: 'Aktif di KIR & Robotika, disarankan menjaga jadwal istirahat menjelang PAS.',
    status: 'Konseling Aktif',
    updatedAt: '2026-11-27',
  },
  {
    id: 'mentee-3',
    studentName: 'Aulia Rahmawati',
    nis: '20261005',
    className: 'XI IPS 1',
    homeroomTeacher: 'Ayu Lestari, M.Pd.',
    focusArea: 'Eksplorasi Minat Jurusan Psikologi & Komunikasi',
    counselorNote: 'Memiliki skor tinggi di dimensi Sosial & Kreatif pada asesmen minat.',
    status: 'Pemantauan Rutin',
    updatedAt: '2026-11-25',
  },
];

const newsList: NewsItem[] = [
  {
    id: 'news-1',
    title: 'Tim Riset & Robotika MAS Uswatun Hasanah Raih Prestasi Madrasah Young Researchers 2026',
    category: 'Prestasi',
    date: '2026-11-24',
    author: 'Humas & Kesiswaan',
    excerpt:
      'Empat siswa kelas XI merancang alat pemilah limbah ramah lingkungan berbasis sensor optik dan mikrokontroler hemat energi.',
    content:
      'Tim Riset Sains MAS Uswatun Hasanah Padalarang kembali menorehkan prestasi di ajang kompetisi madrasah tingkat provinsi dan nasional tahun 2026. Prototipe perangkat otomasi lingkungan yang dikembangkan di laboratorium madrasah mampu memisahkan sampah organik dan anorganik secara akurat, menggabungkan ilmu Fisika, Informatika, dan kepedulian ekologi.',
    imageUrl: '/src/assets/images/news_robotics_lab_1796032732235.jpg',
  },
  {
    id: 'news-2',
    title: 'Peresmian Ruang Literasi Digital & Koleksi 1.400 E-Book MAS Uswatun Hasanah',
    category: 'Akademik',
    date: '2026-11-18',
    author: 'Unit Perpustakaan Madrasah',
    excerpt:
      'Seluruh peserta didik kini dapat memeriksa stok buku cetak, membaca kitab referensi, dan meminjam koleksi secara mandiri via portal.',
    content:
      'Perpustakaan MAS Uswatun Hasanah di Jl. Jayamekar No. 83 resmi menghadirkan katalog daring terintegrasi. Siswa dapat menelusuri buku pelajaran Kurikulum Merdeka, literatur keislaman, maupun karya ilmiah populer dan memantau tenggat pengembalian melalui notifikasi real-time.',
    imageUrl: '/src/assets/images/news_school_library_1796032731939.jpg',
  },
  {
    id: 'news-3',
    title: 'Penerimaan Peserta Didik Baru (PPDB) MAS Uswatun Hasanah Tahun Ajaran 2026/2027',
    category: 'Pengumuman',
    date: '2026-11-10',
    author: 'Panitia PPDB MAS Uswatun Hasanah',
    excerpt:
      'Pendaftaran jalur Prestasi, Zonasi Bandung Barat, Afirmasi, dan Reguler kini dibuka secara daring dengan verifikasi transparan.',
    content:
      'Panitia PPDB MAS Uswatun Hasanah Padalarang membuka pendaftaran calon siswa lulusan MTs/SMP sederajat. Calon peserta didik dapat mengisi formulir pendaftaran langsung dari ponsel atau laptop melalui menu PPDB pada website resmi ini dan memperoleh kode registrasi instan.',
  },
  {
    id: 'news-4',
    title: 'Pekan Bimbingan Konseling Karir & Persiapan SPAN-PTKIN / SNBP Kelas XI–XII',
    category: 'Kegiatan',
    date: '2026-11-04',
    author: 'Tim Bimbingan Konseling',
    excerpt:
      'Layanan konsultasi pemilihan jurusan perguruan tinggi negeri dan PTKIN tersedia setiap hari kerja melalui Portal BK.',
    content:
      'Unit Bimbingan Konseling MAS Uswatun Hasanah membuka sesi konsultasi privat bagi siswa kelas XI dan XII untuk memetakan bakat, minat, serta strategi masuk PTN dan PTKIN unggulan. Siswa dapat memesan slot waktu secara rahasia melalui menu Portal Bimbingan Konseling.',
  },
];

const ppdbApplicants: PpdbApplicant[] = [
  {
    id: 'ppdb-1',
    registrationCode: 'PPDB-2026-0041',
    fullName: 'Raka Mahendra Putra',
    nisn: '0098123401',
    originSchool: 'MTs Negeri 1 Bandung Barat',
    pathway: 'Prestasi',
    majorChoice: 'MIPA',
    averageScore: 91.8,
    parentName: 'Budi Mahendra',
    whatsapp: '081290001122',
    address: 'Jl. Raya Padalarang No. 41, Kabupaten Bandung Barat',
    status: 'Terverifikasi',
    submittedAt: '2026-11-27T08:30:00Z',
  },
  {
    id: 'ppdb-2',
    registrationCode: 'PPDB-2026-0042',
    fullName: 'Siti Aisyah Ramadhani',
    nisn: '0097451289',
    originSchool: 'SMP Negeri 2 Padalarang',
    pathway: 'Zonasi',
    majorChoice: 'IPS',
    averageScore: 88.4,
    parentName: 'Ahmad Fauzan',
    whatsapp: '081388776655',
    address: 'Kp. Jayamekar RT 02/RW 04, Padalarang, Bandung Barat',
    status: 'Diterima',
    submittedAt: '2026-11-28T10:15:00Z',
  },
  {
    id: 'ppdb-3',
    registrationCode: 'PPDB-2026-0043',
    fullName: 'Muhammad Rifqi Al-Faruq',
    nisn: '0099112233',
    originSchool: 'MTs Al-Hidayah Purabaya',
    pathway: 'Prestasi',
    majorChoice: 'MIPA',
    averageScore: 90.2,
    parentName: 'Hendra Kusuma',
    whatsapp: '081122334455',
    address: 'Desa Jayamekar, Kec. Padalarang, Kabupaten Bandung Barat',
    status: 'Menunggu Verifikasi',
    submittedAt: '2026-11-29T13:45:00Z',
  },
];

const todayStr = new Date().toISOString().slice(0, 10);

const attendanceRecords: AttendanceRecord[] = [
  {
    id: 'att-1',
    userId: demoStudent.id,
    studentName: demoStudent.name,
    className: 'XI IPA 1',
    date: todayStr,
    time: '06:51',
    status: 'Hadir',
    method: 'GPS Kampus',
    distanceMeters: 18,
    note: 'Tepat waktu · Apel pagi madrasah',
  },
  {
    id: 'att-2',
    userId: demoStudent.id,
    studentName: demoStudent.name,
    className: 'XI IPA 1',
    date: '2026-11-28',
    time: '06:55',
    status: 'Hadir',
    method: 'GPS Kampus',
    distanceMeters: 24,
    note: 'Tepat waktu',
  },
  {
    id: 'att-3',
    userId: 'stu-20261002',
    studentName: 'Ahmad Fauzan Hakim',
    className: 'XI IPA 1',
    date: todayStr,
    time: '06:54',
    status: 'Hadir',
    method: 'GPS Kampus',
    distanceMeters: 14,
    note: 'Selfie terverifikasi di area kampus',
  },
  {
    id: 'att-4',
    userId: 'stu-20261003',
    studentName: 'Siti Zahra Khairunnisa',
    className: 'XI IPA 1',
    date: todayStr,
    time: '06:58',
    status: 'Izin',
    method: 'GPS Kampus',
    distanceMeters: 31,
    note: 'Izin mengikuti lomba MTQ tingkat kabupaten',
  },
  {
    id: 'att-5',
    userId: 'stu-20261004',
    studentName: 'Muhammad Rizky Al-Ghifari',
    className: 'X MIPA 1',
    date: todayStr,
    time: '06:49',
    status: 'Hadir',
    method: 'GPS Kampus',
    distanceMeters: 12,
    note: 'Hadir pagi',
  },
  {
    id: 'att-6',
    userId: 'stu-20261005',
    studentName: 'Aulia Rahmawati',
    className: 'XI IPS 1',
    date: '2026-11-28',
    time: '07:03',
    status: 'Sakit',
    method: 'GPS Kampus',
    distanceMeters: 22,
    note: 'Surat keterangan istirahat dari orang tua',
  },
  {
    id: 'att-7',
    userId: 'stu-20261006',
    studentName: 'Dimas Pratama Putra',
    className: 'XII IPA 1',
    date: todayStr,
    time: '06:50',
    status: 'Hadir',
    method: 'GPS Kampus',
    distanceMeters: 9,
    note: 'Hadir tepat waktu',
  },
];

const gradeRecords: GradeRecord[] = [
  {
    id: 'grd-1',
    studentId: demoStudent.id,
    studentName: demoStudent.name,
    subject: 'Matematika Tingkat Lanjut',
    teacherName: 'Dra. Ratna Sari Dewi, M.Pd.',
    semester: 'Ganjil 2026/2027',
    assignmentScore: 92,
    midtermScore: 88,
    finalExamScore: 91,
    finalScore: 90.4,
    predicate: 'A',
    competencyNote: 'Sangat baik dalam analisis fungsi polinomial dan vektor ruang.',
    updatedAt: '2026-11-26',
  },
  {
    id: 'grd-2',
    studentId: demoStudent.id,
    studentName: demoStudent.name,
    subject: 'Fisika',
    teacherName: 'Dr. Bagus Prasetyo, M.Si.',
    semester: 'Ganjil 2026/2027',
    assignmentScore: 90,
    midtermScore: 86,
    finalExamScore: 89,
    finalScore: 88.4,
    predicate: 'A',
    competencyNote: 'Menguasai dinamika rotasi dan hukum kekekalan momentum sudut.',
    updatedAt: '2026-11-25',
  },
  {
    id: 'grd-3',
    studentId: demoStudent.id,
    studentName: demoStudent.name,
    subject: 'Al-Quran Hadis & Akhlak',
    teacherName: 'Ust. H. Ahmad Munawar, M.Ag.',
    semester: 'Ganjil 2026/2027',
    assignmentScore: 94,
    midtermScore: 91,
    finalExamScore: 93,
    finalScore: 92.6,
    predicate: 'A',
    competencyNote: 'Aktif dalam telaah tafsir tematik dan praktik adab madrasah.',
    updatedAt: '2026-11-27',
  },
  {
    id: 'grd-4',
    studentId: demoStudent.id,
    studentName: demoStudent.name,
    subject: 'Informatika & Pemrograman',
    teacherName: 'Fajar Nugroho, S.Kom.',
    semester: 'Ganjil 2026/2027',
    assignmentScore: 96,
    midtermScore: 94,
    finalExamScore: 95,
    finalScore: 95.0,
    predicate: 'A',
    competencyNote: 'Mampu merancang algoritma struktur data dan aplikasi web responsif.',
    updatedAt: '2026-11-27',
  },
  {
    id: 'grd-5',
    studentId: demoStudent.id,
    studentName: demoStudent.name,
    subject: 'Bahasa Indonesia',
    teacherName: 'Lestari Handayani, M.Pd.',
    semester: 'Ganjil 2026/2027',
    assignmentScore: 89,
    midtermScore: 87,
    finalExamScore: 88,
    finalScore: 88.0,
    predicate: 'A',
    competencyNote: 'Karya ilmiah remaja tersusun sistematis sesuai kaidah PUEBI.',
    updatedAt: '2026-11-22',
  },
];

const libraryBooks: LibraryBook[] = [
  {
    id: 'book-1',
    title: 'Kompendium Fisika Modern & Astronomi Madrasah',
    author: 'Prof. Dr. Hendra Gunawan & Tim Sains',
    category: 'Sains & Matematika',
    isbn: '978-602-441-102-8',
    year: 2025,
    totalCopies: 8,
    availableCopies: 6,
    format: 'Cetak & E-Book',
    coverUrl: '/src/assets/images/book_stem_atlas_1796032730729.jpg',
    synopsis:
      'Referensi lengkap mekanika kuantum dasar, astrofisika, dan eksperimen optik untuk persiapan KSM & olimpiade sains.',
  },
  {
    id: 'book-2',
    title: 'Algoritma, Logika Komputasi, dan Struktur Data',
    author: 'Fajar Nugroho, S.Kom.',
    category: 'Teknologi',
    isbn: '978-602-441-219-3',
    year: 2026,
    totalCopies: 10,
    availableCopies: 8,
    format: 'Cetak & E-Book',
    synopsis:
      'Panduan praktis pemrograman terstruktur, graf, rekursi, dan keamanan web untuk jenjang Madrasah Aliyah.',
  },
  {
    id: 'book-3',
    title: 'Sejarah Peradaban Islam & Pemikiran Nusantara',
    author: 'Dr. Kartika Sari, M.Hum.',
    category: 'Sejarah & Sosial',
    isbn: '978-602-441-084-7',
    year: 2024,
    totalCopies: 6,
    availableCopies: 5,
    format: 'Cetak',
    synopsis:
      'Kajian sejarah pesantren, madrasah, dan transformasi pendidikan Islam di Jawa Barat dan Nusantara.',
  },
  {
    id: 'book-4',
    title: 'Antologi Esai & Retorika Bahasa Indonesia',
    author: 'Lestari Handayani, M.Pd.',
    category: 'Sastra & Bahasa',
    isbn: '978-602-441-331-2',
    year: 2025,
    totalCopies: 9,
    availableCopies: 7,
    format: 'Cetak & E-Book',
    synopsis:
      'Kumpulan teknik penulisan argumentatif, telaah sastra kontemporer, dan panduan penulisan karya ilmiah remaja.',
  },
  {
    id: 'book-5',
    title: 'Kalkulus Diferensial & Integral Terapan',
    author: 'Dra. Ratna Sari Dewi, M.Pd.',
    category: 'Sains & Matematika',
    isbn: '978-602-441-405-0',
    year: 2026,
    totalCopies: 12,
    availableCopies: 11,
    format: 'E-Book',
    synopsis:
      'Pembahasan visual limit, turunan, integral tentu, serta pemodelan laju perubahan di bidang sains dan ekonomi.',
  },
];

const libraryLoans: LibraryLoan[] = [
  {
    id: 'loan-1',
    bookId: 'book-1',
    bookTitle: 'Kompendium Fisika Modern & Astronomi Madrasah',
    userId: demoStudent.id,
    borrowerName: demoStudent.name,
    borrowedAt: '2026-11-21',
    dueDate: '2026-12-05',
    status: 'Dipinjam',
  },
];

const counselingRequests: CounselingRequest[] = [
  {
    id: 'bk-1',
    userId: demoStudent.id,
    studentName: demoStudent.name,
    className: 'XI IPA 1',
    counselorName: 'Ayu Lestari, M.Pd. (Konselor Karir, PTN & PTKIN)',
    category: 'Karir & PTN',
    preferredDate: '2026-12-03',
    preferredSlot: '10:00 – 10:45 WIB',
    topic: 'Pemetaan pilihan program studi Teknik Informatika dan jalur SPAN-PTKIN / SNBP.',
    isConfidential: true,
    status: 'Disetujui',
    counselorNote: 'Silakan bawa rekap nilai rapor semester 1–3 ke Ruang BK Madrasah.',
    createdAt: '2026-11-26T09:20:00Z',
  },
];

interface ServerAssessmentQuestion extends AssessmentQuestion {
  correctIndex: number;
  explanation: string;
}

interface ServerAssessment extends AssessmentSummary {
  questions: ServerAssessmentQuestion[];
}

const assessments: ServerAssessment[] = [
  {
    id: 'asm-fisika-1',
    title: 'Asesmen Formatif — Gelombang, Cahaya & Fisika Modern',
    subject: 'Fisika',
    gradeLevel: 'Kelas XI',
    durationMinutes: 15,
    questionCount: 4,
    dueDate: '2026-12-06',
    status: 'Tersedia',
    questions: [
      {
        id: 'q1',
        prompt: 'Peristiwa melenturnya gelombang cahaya ketika melewati celah sempit disebut...',
        options: ['Refraksi', 'Difraksi', 'Polarisasi', 'Dispersi'],
        correctIndex: 1,
        explanation: 'Difraksi adalah pembelokan atau pelenturan gelombang saat melewati celah sempit atau penghalang.',
      },
      {
        id: 'q2',
        prompt: 'Energi satu foton berbanding lurus dengan...',
        options: ['Panjang gelombangnya', 'Frekuensinya', 'Amplitudonya', 'Massa diamnya'],
        correctIndex: 1,
        explanation: 'Menurut persamaan Planck E = h · f, energi foton berbanding lurus dengan frekuensi (f).',
      },
      {
        id: 'q3',
        prompt: 'Pada efek fotolistrik, elektron dapat terlepas dari permukaan logam apabila...',
        options: [
          'Intensitas cahaya diperbesar tanpa batas',
          'Frekuensi cahaya datang lebih besar dari frekuensi ambang logam',
          'Panjang gelombang cahaya lebih besar dari panjang gelombang ambang',
          'Suhu logam diturunkan hingga 0°C',
        ],
        correctIndex: 1,
        explanation: 'Efek fotolistrik terjadi hanya jika frekuensi cahaya datang melampaui frekuensi ambang logam (f > f0).',
      },
      {
        id: 'q4',
        prompt: 'Cepat rambat gelombang elektromagnetik di ruang hampa bernilai sekitar...',
        options: ['3,0 × 10⁶ m/s', '3,0 × 10⁸ m/s', '3,4 × 10² m/s', '1,5 × 10⁸ m/s'],
        correctIndex: 1,
        explanation: 'Cepat rambat cahaya di ruang hampa adalah c ≈ 3,0 × 10⁸ m/s.',
      },
    ],
  },
  {
    id: 'asm-inf-2',
    title: 'Kuis Diagnostik — Algoritma & Keamanan Aplikasi Web',
    subject: 'Informatika',
    gradeLevel: 'Kelas XI',
    durationMinutes: 10,
    questionCount: 3,
    dueDate: '2026-12-08',
    status: 'Tersedia',
    questions: [
      {
        id: 'q1',
        prompt: 'Mengapa kata sandi pengguna wajib disimpan dalam bentuk hash satu arah dengan salt acak?',
        options: [
          'Agar kata sandi lebih mudah dikirim lewat email',
          'Agar kata sandi asli tidak dapat dibaca meski basis data bocor',
          'Agar ukuran teks menjadi lebih pendek',
          'Agar browser dapat mengisi formulir otomatis',
        ],
        correctIndex: 1,
        explanation: 'Hashing satu arah dengan salt acak (seperti scrypt/bcrypt) melindungi kredensial asli dari kebocoran dan serangan rainbow table.',
      },
      {
        id: 'q2',
        prompt: 'Kompleksitas waktu terbaik dari algoritma Binary Search pada larik terurut berukuran n adalah...',
        options: ['O(n²)', 'O(n)', 'O(log n)', 'O(n log n)'],
        correctIndex: 2,
        explanation: 'Binary Search membagi ruang pencarian menjadi dua bagian di setiap langkah sehingga kompleksitasnya O(log n).',
      },
      {
        id: 'q3',
        prompt: 'Langkah utama mencegah serangan Cross-Site Scripting (XSS) saat menampilkan input pengguna di web adalah...',
        options: [
          'Menonaktifkan CSS di browser',
          'Melakukan escaping/sanitasi serta menghindari injeksi HTML mentah',
          'Mengubah metode HTTP GET menjadi HEAD',
          'Memperbesar ukuran font halaman',
        ],
        correctIndex: 1,
        explanation: 'Escaping dan binding teks aman mencegah skrip berbahaya dieksekusi di browser pengguna.',
      },
    ],
  },
];

const assessmentSubmissions = new Map<string, AssessmentSubmissionResult>();

const notifications: RealtimeNotification[] = [
  {
    id: 'notif-1',
    title: 'Nilai Al-Quran Hadis Diperbarui',
    message: 'Ust. H. Ahmad Munawar, M.Ag. memperbarui nilai akhir menjadi 92.6 (Predikat A).',
    category: 'Nilai',
    timestamp: '2026-11-29T08:15:00Z',
    read: false,
    actor: 'Ust. H. Ahmad Munawar, M.Ag.',
  },
  {
    id: 'notif-2',
    title: 'Jadwal Konseling BK Disetujui',
    message: 'Sesi Konseling Karir & PTN/PTKIN dijadwalkan pada 3 Desember 2026 pukul 10:00 WIB.',
    category: 'Konseling',
    timestamp: '2026-11-28T14:20:00Z',
    read: false,
    actor: 'Ayu Lestari, M.Pd.',
  },
  {
    id: 'notif-3',
    title: 'Pengingat Pengembalian Buku',
    message: 'Buku "Kompendium Fisika Modern & Astronomi Madrasah" jatuh tempo pada 5 Desember 2026.',
    category: 'Perpustakaan',
    timestamp: '2026-11-27T09:00:00Z',
    read: true,
    actor: 'Perpustakaan MAS Uswatun Hasanah',
  },
];

// --- Express App + HTTP + WebSocket Server ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self)');
  next();
});

const wsClients = new Set<WebSocket>();

function broadcastAll(payloadObj: unknown) {
  const payload = JSON.stringify(payloadObj);
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function broadcastNotification(input: Omit<RealtimeNotification, 'id' | 'timestamp' | 'read'>): RealtimeNotification {
  const notif: RealtimeNotification = {
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title,
    message: input.message,
    category: input.category,
    timestamp: new Date().toISOString(),
    read: false,
    actor: input.actor,
  };
  notifications.unshift(notif);
  if (notifications.length > 50) notifications.pop();
  broadcastAll({ type: 'notification:new', notification: notif });
  return notif;
}

// --- Auth Middleware ---
interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi autentikasi diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Token sesi tidak valid atau sudah kedaluwarsa.' });
    return;
  }
  const user = users.get(payload.sub);
  if (user) {
    const { passwordHash: _ignored, ...safeUser } = user;
    req.authUser = safeUser;
  } else {
    req.authUser = {
      id: payload.sub,
      name: payload.name || 'Pengguna Madrasah',
      email: payload.email || 'user@masuswatunhasanah.sch.id',
      role: payload.role,
      nisOrNip: payload.nisOrNip || '-',
      className: payload.className,
      isDemo: payload.isDemo,
    };
  }
  next();
}

function requireRole(allowed: Array<AuthUser['role']>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser || !allowed.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Akses ditolak. Peran akun Anda tidak memiliki izin untuk tindakan ini.' });
      return;
    }
    next();
  };
}

// --- Public Config, Appearance & Health ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

async function getActiveCampusCoords(): Promise<{ lat: number; lng: number; formattedAddress?: string } | null> {
  if (
    typeof siteAppearance.campusLat === 'number' &&
    Number.isFinite(siteAppearance.campusLat) &&
    typeof siteAppearance.campusLng === 'number' &&
    Number.isFinite(siteAppearance.campusLng)
  ) {
    return {
      lat: siteAppearance.campusLat,
      lng: siteAppearance.campusLng,
      formattedAddress: SCHOOL_ADDRESS,
    };
  }
  const mapsApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  return resolveSchoolCoordinates(mapsApiKey);
}

app.get('/api/public-config', async (_req, res) => {
  const mapsApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  const schoolCoords = await getActiveCampusCoords();
  res.json({
    mapsApiKey,
    schoolCoords,
    schoolName: SCHOOL_NAME,
    schoolAddress: SCHOOL_ADDRESS,
    schoolLogoUrl: SCHOOL_LOGO_URL,
    appearance: siteAppearance,
  });
});

app.post('/api/media', requireAuth, requireRole(['admin', 'teacher']), (req: AuthedRequest, res) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
  const url = storeBase64Image(dataUrl, 3.5 * 1024 * 1024);
  if (!url) {
    res.status(400).json({
      error: 'Format atau ukuran gambar tidak valid. Gunakan file PNG, JPG/JPEG, WEBP, atau GIF maksimal 3,5 MB.',
    });
    return;
  }
  res.status(201).json({ url });
});

app.get('/api/media/:id', (req, res) => {
  const item = uploadedMedia.get(req.params.id);
  if (!item) {
    res.status(404).send('Media tidak ditemukan.');
    return;
  }
  res.setHeader('Content-Type', item.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(item.buffer);
});

app.get('/api/appearance', (_req, res) => {
  res.json({ appearance: siteAppearance });
});

app.put('/api/appearance', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const body = req.body as Partial<SiteAppearanceSettings> | undefined;
  const themeId = ['zamrud', 'biru', 'emas', 'gelap'].includes(String(body?.themeId))
    ? (body!.themeId as SiteAppearanceSettings['themeId'])
    : siteAppearance.themeId;

  const colorMode: SiteAppearanceSettings['colorMode'] =
    themeId === 'gelap'
      ? 'dark'
      : body?.colorMode === 'dark' || body?.colorMode === 'light'
        ? body.colorMode
        : siteAppearance.colorMode;

  const wallpaperPreset = ['clean', 'islamic-grid', 'emerald-mist', 'campus-photo', 'custom-url'].includes(
    String(body?.wallpaperPreset)
  )
    ? (body!.wallpaperPreset as SiteAppearanceSettings['wallpaperPreset'])
    : siteAppearance.wallpaperPreset;

  const customWallpaperUrl =
    wallpaperPreset === 'custom-url' ? sanitizeImageUrl(body?.customWallpaperUrl) : '';

  if (wallpaperPreset === 'custom-url' && !customWallpaperUrl) {
    res.status(400).json({
      error: 'URL wallpaper kustom tidak valid. Gunakan tautan https:// yang aman, unggahan Admin, atau pilih preset tersedia.',
    });
    return;
  }

  const rawOpacity = Number(body?.wallpaperOpacity);
  const wallpaperOpacity = Number.isFinite(rawOpacity)
    ? Math.min(95, Math.max(5, Math.round(rawOpacity)))
    : siteAppearance.wallpaperOpacity;

  const runningText =
    typeof body?.runningText === 'string'
      ? sanitizeText(body.runningText, 300)
      : siteAppearance.runningText;
  const showRunningText =
    typeof body?.showRunningText === 'boolean' ? body.showRunningText : siteAppearance.showRunningText;
  const runningSpeed = ['slow', 'normal', 'fast'].includes(String(body?.runningSpeed))
    ? (body!.runningSpeed as SiteAppearanceSettings['runningSpeed'])
    : siteAppearance.runningSpeed;
  const borderRadius = ['sharp', 'balanced', 'soft'].includes(String(body?.borderRadius))
    ? (body!.borderRadius as SiteAppearanceSettings['borderRadius'])
    : siteAppearance.borderRadius;
  const showHeroImage =
    typeof body?.showHeroImage === 'boolean' ? body.showHeroImage : siteAppearance.showHeroImage;

  const sanitizedLogoUrl =
    typeof body?.schoolLogoUrl === 'string' && body.schoolLogoUrl.trim().length > 0
      ? sanitizeImageUrl(body.schoolLogoUrl)
      : siteAppearance.schoolLogoUrl;

  const sanitizedHeroImg =
    typeof body?.heroImageUrl === 'string' && body.heroImageUrl.trim().length > 0
      ? sanitizeImageUrl(body.heroImageUrl)
      : siteAppearance.heroImageUrl;
  if (typeof body?.heroImageUrl === 'string' && body.heroImageUrl.trim().length > 0 && !sanitizedHeroImg) {
    res.status(400).json({ error: 'URL gambar hero tidak valid. Gunakan foto unggahan atau https://.' });
    return;
  }

  const sanitizedAssessmentUrl =
    typeof body?.assessmentPortalUrl === 'string' && body.assessmentPortalUrl.trim().length > 0
      ? sanitizeImageUrl(body.assessmentPortalUrl)
      : siteAppearance.assessmentPortalUrl;
  if (
    typeof body?.assessmentPortalUrl === 'string' &&
    body.assessmentPortalUrl.trim().length > 0 &&
    !sanitizedAssessmentUrl.startsWith('http')
  ) {
    res.status(400).json({ error: 'URL Portal Assessment harus diawali https:// atau http://.' });
    return;
  }

  const assessmentIntegrationMode: SiteAppearanceSettings['assessmentIntegrationMode'] =
    body?.assessmentIntegrationMode === 'external' || body?.assessmentIntegrationMode === 'embed'
      ? body.assessmentIntegrationMode
      : siteAppearance.assessmentIntegrationMode;

  const proofStats =
    Array.isArray(body?.proofStats) && body.proofStats.length === 4
      ? body.proofStats.map((stat, idx) => ({
          value: sanitizeText(stat?.value, 32) || siteAppearance.proofStats[idx]?.value || '-',
          label: sanitizeText(stat?.label, 80) || siteAppearance.proofStats[idx]?.label || '-',
        }))
      : siteAppearance.proofStats;

  const testimonials: TestimonialItem[] = Array.isArray(body?.testimonials)
    ? body.testimonials
        .slice(0, 20)
        .map((t, idx) => {
          const name = sanitizeText(t?.name, 80);
          const roleOrBatch = sanitizeText(t?.roleOrBatch, 100);
          const quote = sanitizeText(t?.quote, 360);
          const photoUrl =
            sanitizeImageUrl(t?.photoUrl) || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg';
          return {
            id: sanitizeText(t?.id, 40) || `testi-${idx + 1}-${Date.now()}`,
            name: name || 'Alumni Madrasah',
            roleOrBatch: roleOrBatch || 'Alumni MAS Uswatun Hasanah',
            quote: quote || 'Pengalaman belajar yang berkesan di MAS Uswatun Hasanah.',
            photoUrl,
          };
        })
    : siteAppearance.testimonials;

  const rawProf = body?.profile;
  const profile: ProfilePageSettings = rawProf
    ? {
        tagline: sanitizeText(rawProf.tagline, 120) || siteAppearance.profile.tagline,
        schoolTitle: sanitizeText(rawProf.schoolTitle, 100) || siteAppearance.profile.schoolTitle,
        introDescription:
          sanitizeText(rawProf.introDescription, 360) || siteAppearance.profile.introDescription,
        showPrincipalSection:
          typeof rawProf.showPrincipalSection === 'boolean'
            ? rawProf.showPrincipalSection
            : siteAppearance.profile.showPrincipalSection,
        principalSectionLabel:
          sanitizeText(rawProf.principalSectionLabel, 80) || siteAppearance.profile.principalSectionLabel,
        principalName: sanitizeText(rawProf.principalName, 100) || siteAppearance.profile.principalName,
        principalPhotoUrl:
          sanitizeImageUrl(rawProf.principalPhotoUrl) || siteAppearance.profile.principalPhotoUrl,
        principalQuote: sanitizeText(rawProf.principalQuote, 600) || siteAppearance.profile.principalQuote,
        regionLabel: sanitizeText(rawProf.regionLabel, 80) || siteAppearance.profile.regionLabel,
        accreditationLabel:
          sanitizeText(rawProf.accreditationLabel, 80) || siteAppearance.profile.accreditationLabel,
        showVisionMission:
          typeof rawProf.showVisionMission === 'boolean'
            ? rawProf.showVisionMission
            : siteAppearance.profile.showVisionMission,
        visionTitle: sanitizeText(rawProf.visionTitle, 80) || siteAppearance.profile.visionTitle,
        visionText: sanitizeText(rawProf.visionText, 400) || siteAppearance.profile.visionText,
        missionTitle: sanitizeText(rawProf.missionTitle, 80) || siteAppearance.profile.missionTitle,
        missions: Array.isArray(rawProf.missions)
          ? rawProf.missions
              .map((m) => sanitizeText(m, 220))
              .filter(Boolean)
              .slice(0, 10)
          : siteAppearance.profile.missions,
        showMapSection:
          typeof rawProf.showMapSection === 'boolean'
            ? rawProf.showMapSection
            : siteAppearance.profile.showMapSection,
        mapTitle: sanitizeText(rawProf.mapTitle, 120) || siteAppearance.profile.mapTitle,
        mapSubtitle: sanitizeText(rawProf.mapSubtitle, 200) || siteAppearance.profile.mapSubtitle,
      }
    : siteAppearance.profile;

  const menuKeys = [
    'profil',
    'ppdb',
    'berita',
    'testimoni',
    'presensi',
    'nilai',
    'perpustakaan',
    'bk',
    'assessment',
    'notifikasi',
  ] as const;

  const nextMenus = { ...siteAppearance.menus };
  if (body?.menus && typeof body.menus === 'object') {
    for (const key of menuKeys) {
      const incoming = body.menus[key];
      if (incoming && typeof incoming === 'object') {
        nextMenus[key] = {
          visible: typeof incoming.visible === 'boolean' ? incoming.visible : siteAppearance.menus[key].visible,
          label: sanitizeText(incoming.label, 36) || siteAppearance.menus[key].label,
        };
      }
    }
  }

  siteAppearance = {
    schoolLogoUrl: sanitizedLogoUrl || DEFAULT_APPEARANCE.schoolLogoUrl,
    themeId,
    colorMode,
    wallpaperPreset,
    customWallpaperUrl,
    wallpaperOpacity,
    runningText,
    showRunningText,
    runningSpeed,
    borderRadius,
    showHeroImage,
    heroImageUrl: sanitizedHeroImg || DEFAULT_APPEARANCE.heroImageUrl,
    heroTagline: sanitizeText(body?.heroTagline, 120) || siteAppearance.heroTagline,
    heroTitle: sanitizeText(body?.heroTitle, 200) || siteAppearance.heroTitle,
    heroDescription: sanitizeText(body?.heroDescription, 420) || siteAppearance.heroDescription,
    heroPrimaryCta: sanitizeText(body?.heroPrimaryCta, 48) || siteAppearance.heroPrimaryCta,
    heroSecondaryCta: sanitizeText(body?.heroSecondaryCta, 48) || siteAppearance.heroSecondaryCta,
    showProofStrip:
      typeof body?.showProofStrip === 'boolean' ? body.showProofStrip : siteAppearance.showProofStrip,
    proofStats,
    modulesSectionTitle: sanitizeText(body?.modulesSectionTitle, 120) || siteAppearance.modulesSectionTitle,
    modulesSectionSubtitle:
      sanitizeText(body?.modulesSectionSubtitle, 240) || siteAppearance.modulesSectionSubtitle,
    showModulesSection:
      typeof body?.showModulesSection === 'boolean'
        ? body.showModulesSection
        : siteAppearance.showModulesSection,
    showTestimonialsSection:
      typeof body?.showTestimonialsSection === 'boolean'
        ? body.showTestimonialsSection
        : siteAppearance.showTestimonialsSection,
    testimonialsSectionTitle:
      sanitizeText(body?.testimonialsSectionTitle, 120) || siteAppearance.testimonialsSectionTitle,
    testimonialsSectionSubtitle:
      sanitizeText(body?.testimonialsSectionSubtitle, 240) || siteAppearance.testimonialsSectionSubtitle,
    testimonialsAutoScroll:
      typeof body?.testimonialsAutoScroll === 'boolean'
        ? body.testimonialsAutoScroll
        : siteAppearance.testimonialsAutoScroll,
    testimonials,
    showNewsSection:
      typeof body?.showNewsSection === 'boolean' ? body.showNewsSection : siteAppearance.showNewsSection,
    newsSectionTitle: sanitizeText(body?.newsSectionTitle, 120) || siteAppearance.newsSectionTitle,
    newsSectionSubtitle:
      sanitizeText(body?.newsSectionSubtitle, 240) || siteAppearance.newsSectionSubtitle,
    showAssuranceBanner:
      typeof body?.showAssuranceBanner === 'boolean'
        ? body.showAssuranceBanner
        : siteAppearance.showAssuranceBanner,
    assuranceBadge: sanitizeText(body?.assuranceBadge, 100) || siteAppearance.assuranceBadge,
    assuranceTitle: sanitizeText(body?.assuranceTitle, 160) || siteAppearance.assuranceTitle,
    assuranceDescription:
      sanitizeText(body?.assuranceDescription, 420) || siteAppearance.assuranceDescription,
    assuranceCtaLabel: sanitizeText(body?.assuranceCtaLabel, 48) || siteAppearance.assuranceCtaLabel,
    contactEmail: sanitizeText(body?.contactEmail, 100) || siteAppearance.contactEmail,
    ppdbOpen: typeof body?.ppdbOpen === 'boolean' ? body.ppdbOpen : siteAppearance.ppdbOpen,
    assessmentPortalUrl: sanitizedAssessmentUrl,
    assessmentIntegrationMode,
    profile,
    menus: nextMenus,
    updatedAt: new Date().toISOString(),
    updatedBy: req.authUser!.name,
  };

  broadcastAll({ type: 'appearance:updated', appearance: siteAppearance });
  broadcastNotification({
    title: 'Pengaturan Situs & Tampilan Diperbarui',
    message: `${req.authUser!.name} memperbarui konfigurasi beranda, profil, testimoni, atau tampilan situs.`,
    category: 'Pengumuman',
    actor: req.authUser!.name,
  });

  res.json({ appearance: siteAppearance });
});

app.post('/api/appearance/reset', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  siteAppearance = cloneAppearance({
    ...DEFAULT_APPEARANCE,
    updatedAt: new Date().toISOString(),
    updatedBy: req.authUser!.name,
  });
  broadcastAll({ type: 'appearance:updated', appearance: siteAppearance });
  res.json({ appearance: siteAppearance });
});

// --- Auth Endpoints ---
app.get('/api/auth/status', (_req, res) => {
  const hasEnvAdminPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    adminClaimed: adminClaimedHash !== null || hasEnvAdminPasscode,
    hasEnvAdminPasscode,
  });
});

app.post('/api/auth/demo-student', rateLimit(30, 60_000), (_req, res) => {
  const { passwordHash: _ignored, ...safeUser } = demoStudent;
  const token = signToken(safeUser);
  res.json({ token, user: safeUser });
});

app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const roleInput = req.body?.role === 'teacher' ? 'teacher' : 'student';
  const nisOrNip = sanitizeText(req.body?.nisOrNip, 24) || (roleInput === 'teacher' ? 'NIP-202609' : '20261999');
  const className = sanitizeText(req.body?.className, 24) || (roleInput === 'student' ? 'XI IPA 1' : 'Pengampu Mapel');

  if (name.length < 3 || !email.includes('@') || password.length < 8) {
    res.status(400).json({ error: 'Nama minimal 3 karakter, email valid, dan kata sandi minimal 8 karakter.' });
    return;
  }
  if (emailIndex.has(email)) {
    res.status(409).json({ error: 'Email sudah terdaftar. Silakan masuk dengan akun Anda.' });
    return;
  }

  const newUser: StoredUser = {
    id: `${roleInput === 'teacher' ? 'tch' : 'stu'}-${crypto.randomUUID().slice(0, 8)}`,
    name,
    email,
    role: roleInput,
    nisOrNip,
    className,
    passwordHash: hashPassword(password),
  };

  users.set(newUser.id, newUser);
  emailIndex.set(email, newUser.id);

  const { passwordHash: _ignored, ...safeUser } = newUser;
  const token = signToken(safeUser);
  res.status(201).json({ token, user: safeUser });
});

app.post('/api/auth/claim-admin', rateLimit(10, 60_000), (req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    res.status(403).json({ error: 'Passcode admin telah dikonfigurasi melalui environment server.' });
    return;
  }
  if (adminClaimedHash !== null) {
    res.status(409).json({ error: 'Akun Admin sudah diklaim sebelumnya. Silakan masuk dengan kata sandi Admin.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const name = sanitizeText(req.body?.name, 80) || 'Administrator MAS Uswatun Hasanah';
  if (password.length < 8) {
    res.status(400).json({ error: 'Kata sandi Admin minimal 8 karakter.' });
    return;
  }

  adminClaimedHash = hashPassword(password);
  const adminUser: StoredUser = {
    id: 'adm-primary',
    name,
    email: 'admin@masuswatunhasanah.sch.id',
    role: 'admin',
    nisOrNip: 'ADM-001',
    className: 'Tata Usaha & Operator Madrasah',
    passwordHash: adminClaimedHash,
  };
  users.set(adminUser.id, adminUser);
  emailIndex.set(adminUser.email, adminUser.id);

  const { passwordHash: _ignored, ...safeUser } = adminUser;
  const token = signToken(safeUser);
  res.status(201).json({ token, user: safeUser });
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const mode = req.body?.mode === 'admin' ? 'admin' : 'user';

  if (mode === 'admin') {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      if (!constantTimeCompareString(password, envPass)) {
        res.status(401).json({ error: 'Kata sandi Admin tidak sesuai.' });
        return;
      }
      let adminUser = users.get('adm-primary');
      if (!adminUser) {
        adminUser = {
          id: 'adm-primary',
          name: 'Administrator MAS Uswatun Hasanah',
          email: 'admin@masuswatunhasanah.sch.id',
          role: 'admin',
          nisOrNip: 'ADM-001',
          className: 'Tata Usaha & Operator Madrasah',
        };
        users.set(adminUser.id, adminUser);
      }
      const { passwordHash: _ignored, ...safeUser } = adminUser;
      res.json({ token: signToken(safeUser), user: safeUser });
      return;
    }

    if (!adminClaimedHash) {
      res.status(400).json({ error: 'Belum ada kata sandi Admin yang diklaim. Silakan buat kata sandi Admin pertama kali.' });
      return;
    }
    if (!verifyPassword(password, adminClaimedHash)) {
      res.status(401).json({ error: 'Kata sandi Admin tidak sesuai.' });
      return;
    }
    const adminUser = users.get('adm-primary');
    if (!adminUser) {
      res.status(404).json({ error: 'Akun Admin tidak ditemukan.' });
      return;
    }
    const { passwordHash: _ignored, ...safeUser } = adminUser;
    res.json({ token: signToken(safeUser), user: safeUser });
    return;
  }

  const userId = emailIndex.get(email);
  const found = userId ? users.get(userId) : undefined;
  if (!found || !found.passwordHash || !verifyPassword(password, found.passwordHash)) {
    res.status(401).json({ error: 'Email atau kata sandi salah.' });
    return;
  }
  const { passwordHash: _ignored, ...safeUser } = found;
  res.json({ token: signToken(safeUser), user: safeUser });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.authUser });
});

// --- Public News & PPDB Endpoints ---
app.get('/api/news', (_req, res) => {
  res.json({ items: newsList });
});

app.post('/api/news', requireAuth, requireRole(['teacher', 'admin']), (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 140);
  const excerpt = sanitizeText(req.body?.excerpt, 240);
  const content = sanitizeText(req.body?.content, 1800);
  const category = ['Prestasi', 'Akademik', 'Kegiatan', 'Pengumuman'].includes(req.body?.category)
    ? (req.body.category as NewsItem['category'])
    : 'Pengumuman';

  if (title.length < 6 || content.length < 15) {
    res.status(400).json({ error: 'Judul berita minimal 6 karakter dan isi berita minimal 15 karakter.' });
    return;
  }

  const item: NewsItem = {
    id: `news-${crypto.randomUUID().slice(0, 8)}`,
    title,
    category,
    date: new Date().toISOString().slice(0, 10),
    author: req.authUser!.name,
    excerpt: excerpt || content.slice(0, 140),
    content,
  };
  newsList.unshift(item);

  broadcastNotification({
    title: `${category}: ${title}`,
    message: item.excerpt,
    category: 'Pengumuman',
    actor: req.authUser!.name,
  });

  res.status(201).json({ item });
});

app.put('/api/news/:id', requireAuth, requireRole(['teacher', 'admin']), (req: AuthedRequest, res) => {
  const item = newsList.find((n) => n.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Berita tidak ditemukan.' });
    return;
  }
  const title = sanitizeText(req.body?.title, 140);
  const content = sanitizeText(req.body?.content, 1800);
  const excerpt = sanitizeText(req.body?.excerpt, 240);
  const category = ['Prestasi', 'Akademik', 'Kegiatan', 'Pengumuman'].includes(req.body?.category)
    ? (req.body.category as NewsItem['category'])
    : item.category;

  if (title.length < 6 || content.length < 15) {
    res.status(400).json({ error: 'Judul berita minimal 6 karakter dan isi berita minimal 15 karakter.' });
    return;
  }
  item.title = title;
  item.category = category;
  item.content = content;
  item.excerpt = excerpt || content.slice(0, 140);
  res.json({ item });
});

app.delete('/api/news/:id', requireAuth, requireRole(['teacher', 'admin']), (req: AuthedRequest, res) => {
  const index = newsList.findIndex((n) => n.id === req.params.id);
  if (index === -1) {
    res.status(404).json({ error: 'Berita tidak ditemukan.' });
    return;
  }
  newsList.splice(index, 1);
  res.json({ deletedId: req.params.id });
});

app.get('/api/ppdb/summary', (_req, res) => {
  const publicEntries = ppdbApplicants.slice(0, 8).map((item) => ({
    id: item.id,
    registrationCode: item.registrationCode,
    fullName: item.fullName,
    originSchool: item.originSchool,
    pathway: item.pathway,
    majorChoice: item.majorChoice,
    status: item.status,
    submittedAt: item.submittedAt,
  }));
  res.json({
    totalCount: ppdbApplicants.length,
    verifiedCount: ppdbApplicants.filter((a) => a.status !== 'Menunggu Verifikasi').length,
    recent: publicEntries,
  });
});

app.get('/api/ppdb/status', (req, res) => {
  const query = sanitizeText(req.query.q, 60).toLowerCase();
  if (!query) {
    res.status(400).json({ error: 'Masukkan Nomor Pendaftaran atau NISN untuk memeriksa status.' });
    return;
  }
  const found = ppdbApplicants.find(
    (item) => item.registrationCode.toLowerCase() === query || item.nisn.toLowerCase() === query
  );
  if (!found) {
    res.status(404).json({ error: 'Data pendaftaran dengan nomor/NISN tersebut tidak ditemukan.' });
    return;
  }
  res.json({
    applicant: {
      registrationCode: found.registrationCode,
      fullName: found.fullName,
      originSchool: found.originSchool,
      pathway: found.pathway,
      majorChoice: found.majorChoice,
      averageScore: found.averageScore,
      status: found.status,
      submittedAt: found.submittedAt,
    },
  });
});

app.get('/api/ppdb/all', requireAuth, requireRole(['admin']), (_req, res) => {
  res.json({ applicants: ppdbApplicants });
});

app.post('/api/ppdb/register', rateLimit(10, 60_000), (req, res) => {
  if (!siteAppearance.ppdbOpen) {
    res.status(403).json({
      error: 'Pendaftaran PPDB online sedang ditutup sementara oleh Admin madrasah.',
    });
    return;
  }
  const fullName = sanitizeText(req.body?.fullName, 100);
  const nisn = sanitizeText(req.body?.nisn, 15);
  const originSchool = sanitizeText(req.body?.originSchool, 100);
  const pathway = ['Zonasi', 'Prestasi', 'Afirmasi', 'Perpindahan'].includes(req.body?.pathway)
    ? (req.body.pathway as PpdbApplicant['pathway'])
    : 'Zonasi';
  const majorChoice = ['MIPA', 'IPS', 'Bahasa & Budaya'].includes(req.body?.majorChoice)
    ? (req.body.majorChoice as PpdbApplicant['majorChoice'])
    : 'MIPA';
  const averageScore = Number(req.body?.averageScore);
  const parentName = sanitizeText(req.body?.parentName, 100);
  const whatsapp = sanitizeText(req.body?.whatsapp, 24);
  const address = sanitizeText(req.body?.address, 220);

  if (fullName.length < 3) {
    res.status(400).json({ error: 'Nama lengkap calon siswa wajib diisi.' });
    return;
  }
  if (!/^\d{10}$/.test(nisn)) {
    res.status(400).json({ error: 'NISN wajib terdiri dari 10 digit angka.' });
    return;
  }
  if (originSchool.length < 3 || parentName.length < 3 || address.length < 8) {
    res.status(400).json({ error: 'Lengkapi asal sekolah, nama orang tua, dan alamat dengan benar.' });
    return;
  }
  if (!Number.isFinite(averageScore) || averageScore < 50 || averageScore > 100) {
    res.status(400).json({ error: 'Nilai rata-rata rapor harus berada antara 50 hingga 100.' });
    return;
  }
  if (ppdbApplicants.some((a) => a.nisn === nisn)) {
    res.status(409).json({ error: 'NISN ini sudah terdaftar pada gelombang PPDB aktif.' });
    return;
  }

  const nextNum = 41 + ppdbApplicants.length;
  const registrationCode = `PPDB-2026-${String(nextNum).padStart(4, '0')}`;
  const created: PpdbApplicant = {
    id: `ppdb-${crypto.randomUUID().slice(0, 8)}`,
    registrationCode,
    fullName,
    nisn,
    originSchool,
    pathway,
    majorChoice,
    averageScore: Number(averageScore.toFixed(1)),
    parentName,
    whatsapp,
    address,
    status: 'Menunggu Verifikasi',
    submittedAt: new Date().toISOString(),
  };
  ppdbApplicants.unshift(created);

  broadcastNotification({
    title: 'Pendaftar PPDB Baru Masuk',
    message: `${created.fullName} (${created.registrationCode}) mendaftar lewat jalur ${created.pathway} · Peminatan ${created.majorChoice}.`,
    category: 'PPDB',
    actor: created.fullName,
  });

  res.status(201).json({
    applicant: {
      registrationCode: created.registrationCode,
      fullName: created.fullName,
      originSchool: created.originSchool,
      pathway: created.pathway,
      majorChoice: created.majorChoice,
      averageScore: created.averageScore,
      status: created.status,
      submittedAt: created.submittedAt,
    },
  });
});

app.patch('/api/ppdb/:id/verify', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const applicant = ppdbApplicants.find((item) => item.id === req.params.id);
  if (!applicant) {
    res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
    return;
  }
  const nextStatus = ['Menunggu Verifikasi', 'Terverifikasi', 'Diterima'].includes(req.body?.status)
    ? (req.body.status as PpdbApplicant['status'])
    : 'Terverifikasi';
  applicant.status = nextStatus;

  broadcastNotification({
    title: `Status PPDB ${applicant.registrationCode} Diperbarui`,
    message: `Berkas ${applicant.fullName} kini berstatus: ${nextStatus}.`,
    category: 'PPDB',
    actor: req.authUser!.name,
  });

  res.json({ applicant });
});

// --- Authenticated Academic Portal Endpoints ---
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const myGrades = user.role === 'student' ? gradeRecords.filter((g) => g.studentId === user.id || user.isDemo) : gradeRecords;
  const avgGrade =
    myGrades.length > 0
      ? Number((myGrades.reduce((sum, g) => sum + g.finalScore, 0) / myGrades.length).toFixed(1))
      : 0;
  const myAttendance = attendanceRecords.filter((a) => (user.role === 'student' ? a.userId === user.id || user.isDemo : true));
  const hadirCount = myAttendance.filter((a) => a.status === 'Hadir').length;
  const attendanceRate = myAttendance.length > 0 ? Math.round((hadirCount / myAttendance.length) * 100) : 100;

  res.json({
    user,
    stats: {
      averageGrade: avgGrade,
      attendanceRate,
      activeLoans: libraryLoans.filter((l) => l.status === 'Dipinjam').length,
      completedAssessments: assessmentSubmissions.size,
      pendingCounseling: counselingRequests.filter((c) => c.status !== 'Selesai').length,
      ppdbTotalCount: ppdbApplicants.length,
    },
    todaySchedule: activitySchedules.slice(0, 6).map((s) => ({
      time: s.timeRange,
      subject: `${s.title} (${s.dayOrDate})`,
      room: s.room,
      teacher: s.picName,
    })),
    gradeTrend: [
      { label: 'Jul', value: 84.2 },
      { label: 'Agu', value: 86.0 },
      { label: 'Sep', value: 87.5 },
      { label: 'Okt', value: 88.9 },
      { label: 'Nov', value: avgGrade || 90.8 },
    ],
  });
});

// Helper to compute Monitoring Siswa summaries
function buildMonitoringSummaries(includeSelfieUrl: boolean): MonitoringStudentSummary[] {
  const students = Array.from(users.values()).filter((u) => u.role === 'student');
  const uniqueDates = new Set<string>(attendanceRecords.map((a) => a.date));
  const baselineDays = Math.max(1, uniqueDates.size);

  return students.map((st) => {
    const records = attendanceRecords.filter(
      (a) => a.userId === st.id || a.studentName.toLowerCase() === st.name.toLowerCase()
    );
    const latest = records[0];
    const presentCount = records.filter((r) => r.status === 'Hadir').length;
    const excusedCount = records.filter((r) => r.status === 'Izin' || r.status === 'Sakit').length;
    const denominator = Math.max(baselineDays, records.length);
    const absentCount = Math.max(0, denominator - presentCount - excusedCount);
    const attendancePercentage =
      denominator > 0 ? Math.min(100, Math.round((presentCount / denominator) * 100)) : 0;

    return {
      studentId: st.id,
      name: st.name,
      nis: st.nisOrNip,
      className: st.className || 'XI IPA 1',
      photoUrl: st.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
      latestStatus: latest ? latest.status : 'Belum Presensi',
      latestDate: latest?.date || '',
      latestTime: latest?.time || '',
      distanceMeters: latest?.distanceMeters,
      selfieUrl: includeSelfieUrl ? latest?.selfieUrl : undefined,
      driveWebViewLink: latest?.driveWebViewLink,
      presentCount,
      excusedCount,
      absentCount,
      totalDays: denominator,
      attendancePercentage,
    };
  });
}

// Public Parent-Accessible Monitoring Siswa Endpoint
app.get('/api/monitoring', (req, res) => {
  const authHeader = req.headers.authorization;
  let isStaff = false;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const payload = verifyToken(authHeader.slice(7).trim());
    if (payload && (payload.role === 'admin' || payload.role === 'teacher')) {
      isStaff = true;
    }
  }
  const items = buildMonitoringSummaries(isStaff);
  const classList = Array.from(new Set(items.map((i) => i.className))).sort();
  const avgPercentage =
    items.length > 0
      ? Math.round(items.reduce((sum, i) => sum + i.attendancePercentage, 0) / items.length)
      : 0;

  res.json({
    items,
    classes: classList,
    summary: {
      totalStudents: items.length,
      hadirCount: items.filter((i) => i.latestStatus === 'Hadir').length,
      izinSakitCount: items.filter(
        (i) => i.latestStatus === 'Izin' || i.latestStatus === 'Sakit'
      ).length,
      belumCount: items.filter((i) => i.latestStatus === 'Belum Presensi').length,
      averagePercentage: avgPercentage,
    },
  });
});

// Attendance (GPS <= 50m + Mandatory Selfie + Presence Choice)
app.get('/api/attendance', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const items =
    user.role === 'student'
      ? attendanceRecords.filter((a) => a.userId === user.id || (user.isDemo && a.userId === demoStudent.id))
      : attendanceRecords;
  res.json({ items });
});

app.post('/api/attendance/checkin', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const status = ['Hadir', 'Izin', 'Sakit'].includes(req.body?.status)
    ? (req.body.status as AttendanceRecord['status'])
    : 'Hadir';
  const note = sanitizeText(req.body?.note, 160);
  const lat = Number(req.body?.lat);
  const lng = Number(req.body?.lng);
  const selfieDataUrl =
    typeof req.body?.selfieDataUrl === 'string' ? req.body.selfieDataUrl.trim() : '';

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({
      error: 'Koordinat lokasi GPS wajib diaktifkan untuk memverifikasi jarak maksimal 50 meter dari kampus.',
    });
    return;
  }

  const campusCoords = await getActiveCampusCoords();
  if (!campusCoords) {
    res.status(400).json({
      error:
        'Titik koordinat kampus belum terkalibrasi. Admin dapat mengaktifkan lokasi kampus pada menu Kontrol Admin.',
    });
    return;
  }

  const distanceMeters = haversineDistanceMeters(lat, lng, campusCoords.lat, campusCoords.lng);
  if (distanceMeters > 50) {
    res.status(400).json({
      error: `Jarak Anda ${distanceMeters} meter dari area MAS Uswatun Hasanah. Presensi hanya diizinkan dalam radius maksimal 50 meter.`,
      distanceMeters,
    });
    return;
  }

  const selfieUrl = storeBase64Image(selfieDataUrl, 2.5 * 1024 * 1024);
  if (!selfieUrl) {
    res.status(400).json({
      error: 'Foto selfie wajib diambil sebelum mengirim presensi (format JPG/PNG/WEBP, maks 2,5 MB).',
    });
    return;
  }

  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 5);

  const record: AttendanceRecord = {
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    userId: user.id,
    studentName: user.name,
    className: user.className || 'XI IPA 1',
    date: dateStr,
    time: timeStr,
    status,
    method: 'GPS Kampus',
    distanceMeters,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    selfieUrl,
    note: note || `Radius ${distanceMeters} m dari kampus · Selfie terverifikasi`,
  };

  attendanceRecords.unshift(record);

  broadcastNotification({
    title: `Presensi ${status} (${distanceMeters}m)`,
    message: `${user.name} (${record.className}) presensi dengan selfie pada radius ${distanceMeters} meter pukul ${timeStr} WIB.`,
    category: 'Presensi',
    actor: user.name,
  });

  res.status(201).json({ record });
});

app.patch('/api/attendance/:id/drive', requireAuth, (req: AuthedRequest, res) => {
  const found = attendanceRecords.find((a) => a.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Catatan presensi tidak ditemukan.' });
    return;
  }
  if (
    req.authUser!.role === 'student' &&
    found.userId !== req.authUser!.id &&
    !req.authUser!.isDemo
  ) {
    res.status(403).json({ error: 'Tidak memiliki izin memperbarui catatan presensi ini.' });
    return;
  }
  const driveFileId = sanitizeText(req.body?.driveFileId, 120);
  const driveWebViewLink = sanitizeImageUrl(req.body?.driveWebViewLink);
  if (driveFileId) found.driveFileId = driveFileId;
  if (driveWebViewLink) found.driveWebViewLink = driveWebViewLink;
  res.json({ record: found });
});

// Full School Recap Export Payload (for Admin/Teacher Google Drive Sync & Backup)
app.get('/api/recap/full', requireAuth, requireRole(['admin', 'teacher']), (_req, res) => {
  const studentDir: StudentDirectoryRecord[] = Array.from(users.values())
    .filter((u) => u.role === 'student')
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      nis: u.nisOrNip,
      className: u.className || 'XI IPA 1',
      dateOfBirth: u.dateOfBirth || '2009-01-01',
      photoUrl: u.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    }));

  const teacherDir: TeacherDirectoryRecord[] = Array.from(users.values())
    .filter((u) => u.role === 'teacher')
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      nip: u.nisOrNip,
      subject: u.subject || u.className || 'Pengampu Mapel',
      isBkCounselor: Boolean(u.isBkCounselor),
      photoUrl: u.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    }));

  res.json({
    exportedAt: new Date().toISOString(),
    schoolName: SCHOOL_NAME,
    monitoring: buildMonitoringSummaries(true),
    attendance: attendanceRecords,
    students: studentDir,
    teachers: teacherDir,
    schedules: activitySchedules,
    extracurriculars,
    grades: gradeRecords,
    bkDiagnostics: bkDiagnosticSubmissions,
    bkPersonality: bkPersonalitySubmissions,
    bkMentees,
  });
});

// --- Ekstrakurikuler Endpoints ---
app.get('/api/extracurriculars', (_req, res) => {
  res.json({ items: extracurriculars });
});

app.post('/api/extracurriculars', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const name = sanitizeText(req.body?.name, 100);
  const category = [
    'Keagamaan',
    'Sains & Teknologi',
    'Olahraga & Bela Diri',
    'Seni & Literasi',
    'Kepemimpinan',
  ].includes(req.body?.category)
    ? (req.body.category as ExtracurricularItem['category'])
    : 'Keagamaan';
  const coach = sanitizeText(req.body?.coach, 80);
  const schedule = sanitizeText(req.body?.schedule, 80);
  const location = sanitizeText(req.body?.location, 80);
  const description = sanitizeText(req.body?.description, 420);
  const imageUrl =
    sanitizeImageUrl(req.body?.imageUrl) ||
    '/src/assets/images/news_school_library_1796032731939.jpg';

  if (name.length < 3 || coach.length < 3) {
    res.status(400).json({ error: 'Nama ekstrakurikuler dan pembina wajib diisi.' });
    return;
  }

  const item: ExtracurricularItem = {
    id: `ekskul-${crypto.randomUUID().slice(0, 8)}`,
    name,
    category,
    coach,
    schedule: schedule || 'Sabtu · 14:00 – 16:00 WIB',
    location: location || 'Lingkungan MAS Uswatun Hasanah',
    description: description || 'Kegiatan pengembangan minat dan bakat peserta didik madrasah.',
    imageUrl,
  };
  extracurriculars.unshift(item);
  broadcastNotification({
    title: `Ekstrakurikuler Baru: ${item.name}`,
    message: `${req.authUser!.name} menambahkan kegiatan ekstrakurikuler ${item.name}.`,
    category: 'Pengumuman',
    actor: req.authUser!.name,
  });
  res.status(201).json({ item });
});

app.put('/api/extracurriculars/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const item = extracurriculars.find((e) => e.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Data ekstrakurikuler tidak ditemukan.' });
    return;
  }
  const name = sanitizeText(req.body?.name, 100);
  if (name.length >= 3) item.name = name;
  if (
    [
      'Keagamaan',
      'Sains & Teknologi',
      'Olahraga & Bela Diri',
      'Seni & Literasi',
      'Kepemimpinan',
    ].includes(req.body?.category)
  ) {
    item.category = req.body.category as ExtracurricularItem['category'];
  }
  const coach = sanitizeText(req.body?.coach, 80);
  if (coach) item.coach = coach;
  const schedule = sanitizeText(req.body?.schedule, 80);
  if (schedule) item.schedule = schedule;
  const location = sanitizeText(req.body?.location, 80);
  if (location) item.location = location;
  const description = sanitizeText(req.body?.description, 420);
  if (description) item.description = description;
  const img = sanitizeImageUrl(req.body?.imageUrl);
  if (img) item.imageUrl = img;

  res.json({ item });
});

app.delete('/api/extracurriculars/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const idx = extracurriculars.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Data ekstrakurikuler tidak ditemukan.' });
    return;
  }
  extracurriculars.splice(idx, 1);
  res.json({ deletedId: req.params.id });
});

// --- Jadwal Kegiatan Endpoints ---
app.get('/api/schedules', (_req, res) => {
  res.json({ items: activitySchedules });
});

app.post('/api/schedules', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 100);
  const category = [
    'Pembelajaran',
    'Kegiatan Madrasah',
    'Ujian & Asesmen',
    'Ekstrakurikuler',
  ].includes(req.body?.category)
    ? (req.body.category as ActivityScheduleItem['category'])
    : 'Kegiatan Madrasah';
  const dayOrDate = sanitizeText(req.body?.dayOrDate, 40) || 'Senin';
  const timeRange = sanitizeText(req.body?.timeRange, 40) || '07:30 – 09:00 WIB';
  const room = sanitizeText(req.body?.room, 60) || 'Aula Madrasah';
  const picName = sanitizeText(req.body?.picName, 80) || req.authUser!.name;
  const targetClass = sanitizeText(req.body?.targetClass, 40) || 'Semua Kelas';

  if (title.length < 3) {
    res.status(400).json({ error: 'Nama jadwal kegiatan minimal 3 karakter.' });
    return;
  }
  const item: ActivityScheduleItem = {
    id: `sch-${crypto.randomUUID().slice(0, 8)}`,
    title,
    category,
    dayOrDate,
    timeRange,
    room,
    picName,
    targetClass,
  };
  activitySchedules.unshift(item);
  broadcastNotification({
    title: `Jadwal Kegiatan Baru: ${item.title}`,
    message: `${item.dayOrDate} pukul ${item.timeRange} di ${item.room} (${item.targetClass}).`,
    category: 'Pengumuman',
    actor: req.authUser!.name,
  });
  res.status(201).json({ item });
});

app.put('/api/schedules/:id', requireAuth, requireRole(['admin']), (req, res) => {
  const item = activitySchedules.find((s) => s.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    return;
  }
  const title = sanitizeText(req.body?.title, 100);
  if (title.length >= 3) item.title = title;
  if (
    ['Pembelajaran', 'Kegiatan Madrasah', 'Ujian & Asesmen', 'Ekstrakurikuler'].includes(
      req.body?.category
    )
  ) {
    item.category = req.body.category as ActivityScheduleItem['category'];
  }
  const dayOrDate = sanitizeText(req.body?.dayOrDate, 40);
  if (dayOrDate) item.dayOrDate = dayOrDate;
  const timeRange = sanitizeText(req.body?.timeRange, 40);
  if (timeRange) item.timeRange = timeRange;
  const room = sanitizeText(req.body?.room, 60);
  if (room) item.room = room;
  const picName = sanitizeText(req.body?.picName, 80);
  if (picName) item.picName = picName;
  const targetClass = sanitizeText(req.body?.targetClass, 40);
  if (targetClass) item.targetClass = targetClass;
  res.json({ item });
});

app.delete('/api/schedules/:id', requireAuth, requireRole(['admin']), (req, res) => {
  const idx = activitySchedules.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
    return;
  }
  activitySchedules.splice(idx, 1);
  res.json({ deletedId: req.params.id });
});

// --- Admin Master Data Siswa & Guru CRUD ---
app.get('/api/admin/students', requireAuth, requireRole(['admin', 'teacher']), (_req, res) => {
  const items: StudentDirectoryRecord[] = Array.from(users.values())
    .filter((u) => u.role === 'student')
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      nis: u.nisOrNip,
      className: u.className || 'XI IPA 1',
      dateOfBirth: u.dateOfBirth || '2009-01-01',
      photoUrl: u.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    }));
  res.json({ items });
});

app.post('/api/admin/students', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const nis = sanitizeText(req.body?.nis, 24) || `2026${Math.floor(1000 + Math.random() * 8999)}`;
  const className = sanitizeText(req.body?.className, 32) || 'X MIPA 1';
  const dateOfBirth = sanitizeText(req.body?.dateOfBirth, 20) || '2009-01-01';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const photoUrl =
    sanitizeImageUrl(req.body?.photoUrl) ||
    '/src/assets/images/avatar_principal_portrait_1796032732611.jpg';

  if (name.length < 3 || !email.includes('@') || password.length < 6) {
    res.status(400).json({
      error: 'Nama siswa minimal 3 karakter, email valid, dan password login minimal 6 karakter.',
    });
    return;
  }
  if (emailIndex.has(email)) {
    res.status(409).json({ error: 'Email siswa sudah digunakan.' });
    return;
  }

  const newUser: StoredUser = {
    id: `stu-${crypto.randomUUID().slice(0, 8)}`,
    name,
    email,
    role: 'student',
    nisOrNip: nis,
    className,
    dateOfBirth,
    photoUrl,
    passwordHash: hashPassword(password),
  };
  users.set(newUser.id, newUser);
  emailIndex.set(email, newUser.id);

  res.status(201).json({
    item: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      nis: newUser.nisOrNip,
      className: newUser.className,
      dateOfBirth: newUser.dateOfBirth,
      photoUrl: newUser.photoUrl,
    },
  });
});

app.put('/api/admin/students/:id', requireAuth, requireRole(['admin']), (req, res) => {
  const found = users.get(req.params.id);
  if (!found || found.role !== 'student') {
    res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
    return;
  }
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const nis = sanitizeText(req.body?.nis, 24);
  const className = sanitizeText(req.body?.className, 32);
  const dateOfBirth = sanitizeText(req.body?.dateOfBirth, 20);
  const photoUrl = sanitizeImageUrl(req.body?.photoUrl);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (email && email !== found.email) {
    if (emailIndex.has(email)) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar pada akun lain.' });
      return;
    }
    emailIndex.delete(found.email);
    found.email = email;
    emailIndex.set(email, found.id);
  }
  if (name.length >= 3) found.name = name;
  if (nis) found.nisOrNip = nis;
  if (className) found.className = className;
  if (dateOfBirth) found.dateOfBirth = dateOfBirth;
  if (photoUrl) found.photoUrl = photoUrl;
  if (password.length > 0) {
    if (password.length < 6) {
      res.status(400).json({ error: 'Password login baru minimal 6 karakter.' });
      return;
    }
    found.passwordHash = hashPassword(password);
  }

  res.json({
    item: {
      id: found.id,
      name: found.name,
      email: found.email,
      nis: found.nisOrNip,
      className: found.className || 'XI IPA 1',
      dateOfBirth: found.dateOfBirth || '2009-01-01',
      photoUrl: found.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    },
  });
});

app.delete('/api/admin/students/:id', requireAuth, requireRole(['admin']), (req, res) => {
  const found = users.get(req.params.id);
  if (!found || found.role !== 'student') {
    res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
    return;
  }
  users.delete(found.id);
  emailIndex.delete(found.email);
  res.json({ deletedId: found.id });
});

app.get('/api/admin/teachers', requireAuth, requireRole(['admin', 'teacher']), (_req, res) => {
  const items: TeacherDirectoryRecord[] = Array.from(users.values())
    .filter((u) => u.role === 'teacher')
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      nip: u.nisOrNip,
      subject: u.subject || u.className || 'Pengampu Mapel',
      isBkCounselor: Boolean(u.isBkCounselor),
      photoUrl: u.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    }));
  res.json({ items });
});

app.post('/api/admin/teachers', requireAuth, requireRole(['admin']), (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const nip = sanitizeText(req.body?.nip, 32) || `NIP-${Math.floor(100000 + Math.random() * 899999)}`;
  const subject = sanitizeText(req.body?.subject, 80) || 'Pengampu Mapel';
  const isBkCounselor = Boolean(req.body?.isBkCounselor);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const photoUrl =
    sanitizeImageUrl(req.body?.photoUrl) ||
    '/src/assets/images/avatar_principal_portrait_1796032732611.jpg';

  if (name.length < 3 || !email.includes('@') || password.length < 6) {
    res.status(400).json({
      error: 'Nama guru minimal 3 karakter, email valid, dan password login minimal 6 karakter.',
    });
    return;
  }
  if (emailIndex.has(email)) {
    res.status(409).json({ error: 'Email guru sudah terdaftar.' });
    return;
  }

  const created: StoredUser = {
    id: `tch-${crypto.randomUUID().slice(0, 8)}`,
    name,
    email,
    role: 'teacher',
    nisOrNip: nip,
    className: subject,
    subject,
    isBkCounselor,
    photoUrl,
    passwordHash: hashPassword(password),
  };
  users.set(created.id, created);
  emailIndex.set(email, created.id);

  res.status(201).json({
    item: {
      id: created.id,
      name: created.name,
      email: created.email,
      nip: created.nisOrNip,
      subject: created.subject || subject,
      isBkCounselor: Boolean(created.isBkCounselor),
      photoUrl: created.photoUrl,
    },
  });
});

app.put('/api/admin/teachers/:id', requireAuth, requireRole(['admin']), (req, res) => {
  const found = users.get(req.params.id);
  if (!found || found.role !== 'teacher') {
    res.status(404).json({ error: 'Data guru tidak ditemukan.' });
    return;
  }
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const nip = sanitizeText(req.body?.nip, 32);
  const subject = sanitizeText(req.body?.subject, 80);
  const photoUrl = sanitizeImageUrl(req.body?.photoUrl);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (email && email !== found.email) {
    if (emailIndex.has(email)) {
      res.status(409).json({ error: 'Email guru sudah digunakan akun lain.' });
      return;
    }
    emailIndex.delete(found.email);
    found.email = email;
    emailIndex.set(email, found.id);
  }
  if (name.length >= 3) found.name = name;
  if (nip) found.nisOrNip = nip;
  if (subject) {
    found.subject = subject;
    found.className = subject;
  }
  if (typeof req.body?.isBkCounselor === 'boolean') {
    found.isBkCounselor = req.body.isBkCounselor;
  }
  if (photoUrl) found.photoUrl = photoUrl;
  if (password.length > 0) {
    if (password.length < 6) {
      res.status(400).json({ error: 'Password login baru minimal 6 karakter.' });
      return;
    }
    found.passwordHash = hashPassword(password);
  }

  res.json({
    item: {
      id: found.id,
      name: found.name,
      email: found.email,
      nip: found.nisOrNip,
      subject: found.subject || found.className || 'Pengampu Mapel',
      isBkCounselor: Boolean(found.isBkCounselor),
      photoUrl: found.photoUrl || '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
    },
  });
});

app.delete('/api/admin/teachers/:id', requireAuth, requireRole(['admin']), (req, res) => {
  const found = users.get(req.params.id);
  if (!found || found.role !== 'teacher') {
    res.status(404).json({ error: 'Data guru tidak ditemukan.' });
    return;
  }
  users.delete(found.id);
  emailIndex.delete(found.email);
  res.json({ deletedId: found.id });
});

// --- BK Self-Service (Assesment Diagnostik, Tes Kepribadian, & Daftar Siswa Didik) ---
app.get('/api/bk/diagnostics', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const mySubmissions =
    user.role === 'student'
      ? bkDiagnosticSubmissions.filter(
          (s) => s.userId === user.id || (user.isDemo && s.userId === demoStudent.id)
        )
      : bkDiagnosticSubmissions;
  res.json({ questions: bkDiagnosticQuestions, submissions: mySubmissions });
});

app.post('/api/bk/diagnostics/questions', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const category = [
    'Kesiapan Belajar',
    'Kesehatan Mental',
    'Karir & Masa Depan',
    'Kedisiplinan',
  ].includes(req.body?.category)
    ? (req.body.category as BkDiagnosticQuestion['category'])
    : 'Kesiapan Belajar';
  const prompt = sanitizeText(req.body?.prompt, 260);
  const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
  const options = rawOptions
    .slice(0, 5)
    .map((o: { label?: unknown; score?: unknown }, idx: number) => ({
      label: sanitizeText(o?.label, 140),
      score: Math.min(4, Math.max(1, Number(o?.score) || 4 - idx)),
    }))
    .filter((o: { label: string }) => o.label.length > 0);

  if (prompt.length < 6 || options.length < 2) {
    res.status(400).json({ error: 'Pertanyaan diagnostik minimal 6 karakter dengan minimal 2 pilihan jawaban.' });
    return;
  }
  const created: BkDiagnosticQuestion = {
    id: `diag-${crypto.randomUUID().slice(0, 8)}`,
    category,
    prompt,
    options,
  };
  bkDiagnosticQuestions.push(created);
  res.status(201).json({ question: created });
});

app.put('/api/bk/diagnostics/questions/:id', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const q = bkDiagnosticQuestions.find((item) => item.id === req.params.id);
  if (!q) {
    res.status(404).json({ error: 'Pertanyaan diagnostik tidak ditemukan.' });
    return;
  }
  const prompt = sanitizeText(req.body?.prompt, 260);
  if (prompt.length >= 6) q.prompt = prompt;
  if (
    ['Kesiapan Belajar', 'Kesehatan Mental', 'Karir & Masa Depan', 'Kedisiplinan'].includes(
      req.body?.category
    )
  ) {
    q.category = req.body.category as BkDiagnosticQuestion['category'];
  }
  if (Array.isArray(req.body?.options)) {
    const cleaned = req.body.options
      .slice(0, 5)
      .map((o: { label?: unknown; score?: unknown }, idx: number) => ({
        label: sanitizeText(o?.label, 140),
        score: Math.min(4, Math.max(1, Number(o?.score) || 4 - idx)),
      }))
      .filter((o: { label: string }) => o.label.length > 0);
    if (cleaned.length >= 2) q.options = cleaned;
  }
  res.json({ question: q });
});

app.delete('/api/bk/diagnostics/questions/:id', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const idx = bkDiagnosticQuestions.findIndex((item) => item.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pertanyaan tidak ditemukan.' });
    return;
  }
  bkDiagnosticQuestions.splice(idx, 1);
  res.json({ deletedId: req.params.id });
});

app.post('/api/bk/diagnostics/submit', requireAuth, (req: AuthedRequest, res) => {
  const rawAnswers = (req.body?.answers || {}) as Record<string, unknown>;
  if (bkDiagnosticQuestions.length === 0) {
    res.status(400).json({ error: 'Belum ada pertanyaan diagnostik BK yang tersedia.' });
    return;
  }
  let totalScore = 0;
  let maxScore = 0;
  const answers: BkDiagnosticSubmission['answers'] = [];

  for (const q of bkDiagnosticQuestions) {
    const maxOpt = Math.max(...q.options.map((o) => o.score), 4);
    maxScore += maxOpt;
    const chosenIdx = Number(rawAnswers[q.id]);
    const opt =
      Number.isInteger(chosenIdx) && chosenIdx >= 0 && chosenIdx < q.options.length
        ? q.options[chosenIdx]
        : q.options[q.options.length - 1];
    totalScore += opt.score;
    answers.push({
      questionId: q.id,
      prompt: q.prompt,
      chosenLabel: opt.label,
      score: opt.score,
    });
  }

  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  let levelLabel = 'Perlu Pendampingan Intensif Guru BK';
  let recommendation =
    'Disarankan segera menjadwalkan sesi konseling tatap muka bersama Guru BK untuk menyusun strategi belajar dan pengelolaan beban tugas.';
  if (percentage >= 80) {
    levelLabel = 'Sangat Siap & Mandiri';
    recommendation =
      'Kesiapan belajar, kedisiplinan, dan arah karir sangat baik. Pertahankan konsistensi serta eksplorasi prestasi olimpiade/PTN impian.';
  } else if (percentage >= 60) {
    levelLabel = 'Cukup Baik & Berkembang';
    recommendation =
      'Fondasi belajar sudah baik. Tingkatkan penjadwalan mingguan dan diskusikan opsi peminatan lanjutan bersama Guru BK.';
  }

  const submission: BkDiagnosticSubmission = {
    id: `bkdiag-${crypto.randomUUID().slice(0, 8)}`,
    userId: req.authUser!.id,
    studentName: req.authUser!.name,
    className: req.authUser!.className || 'XI IPA 1',
    submittedAt: new Date().toISOString(),
    totalScore,
    maxScore,
    percentage,
    levelLabel,
    recommendation,
    answers,
  };
  bkDiagnosticSubmissions.unshift(submission);
  res.status(201).json({ submission });
});

app.get('/api/bk/personality', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const mySubmissions =
    user.role === 'student'
      ? bkPersonalitySubmissions.filter(
          (s) => s.userId === user.id || (user.isDemo && s.userId === demoStudent.id)
        )
      : bkPersonalitySubmissions;
  res.json({ questions: bkPersonalityQuestions, submissions: mySubmissions });
});

app.post('/api/bk/personality/questions', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const prompt = sanitizeText(req.body?.prompt, 260);
  const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
  const validDims: PersonalityDimension[] = ['Analitis', 'Kreatif', 'Sosial', 'Praktis'];
  const options = rawOptions
    .slice(0, 4)
    .map((o: { label?: unknown; dimension?: unknown; weight?: unknown }, idx: number) => ({
      label: sanitizeText(o?.label, 140),
      dimension: validDims.includes(o?.dimension as PersonalityDimension)
        ? (o.dimension as PersonalityDimension)
        : validDims[idx % validDims.length],
      weight: Math.min(5, Math.max(1, Number(o?.weight) || 3)),
    }))
    .filter((o: { label: string }) => o.label.length > 0);

  if (prompt.length < 6 || options.length < 2) {
    res.status(400).json({ error: 'Pertanyaan tes kepribadian minimal 6 karakter dan 2 pilihan.' });
    return;
  }
  const created: BkPersonalityQuestion = {
    id: `pers-${crypto.randomUUID().slice(0, 8)}`,
    prompt,
    options,
  };
  bkPersonalityQuestions.push(created);
  res.status(201).json({ question: created });
});

app.put('/api/bk/personality/questions/:id', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const q = bkPersonalityQuestions.find((item) => item.id === req.params.id);
  if (!q) {
    res.status(404).json({ error: 'Pertanyaan tes kepribadian tidak ditemukan.' });
    return;
  }
  const prompt = sanitizeText(req.body?.prompt, 260);
  if (prompt.length >= 6) q.prompt = prompt;
  const validDims: PersonalityDimension[] = ['Analitis', 'Kreatif', 'Sosial', 'Praktis'];
  if (Array.isArray(req.body?.options)) {
    const cleaned = req.body.options
      .slice(0, 4)
      .map((o: { label?: unknown; dimension?: unknown; weight?: unknown }, idx: number) => ({
        label: sanitizeText(o?.label, 140),
        dimension: validDims.includes(o?.dimension as PersonalityDimension)
          ? (o.dimension as PersonalityDimension)
          : validDims[idx % validDims.length],
        weight: Math.min(5, Math.max(1, Number(o?.weight) || 3)),
      }))
      .filter((o: { label: string }) => o.label.length > 0);
    if (cleaned.length >= 2) q.options = cleaned;
  }
  res.json({ question: q });
});

app.delete('/api/bk/personality/questions/:id', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const idx = bkPersonalityQuestions.findIndex((item) => item.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pertanyaan tidak ditemukan.' });
    return;
  }
  bkPersonalityQuestions.splice(idx, 1);
  res.json({ deletedId: req.params.id });
});

app.post('/api/bk/personality/submit', requireAuth, (req: AuthedRequest, res) => {
  const rawAnswers = (req.body?.answers || {}) as Record<string, unknown>;
  if (bkPersonalityQuestions.length === 0) {
    res.status(400).json({ error: 'Belum ada pertanyaan tes kepribadian yang tersedia.' });
    return;
  }

  const scores: Record<PersonalityDimension, number> = {
    Analitis: 0,
    Kreatif: 0,
    Sosial: 0,
    Praktis: 0,
  };

  for (const q of bkPersonalityQuestions) {
    const chosenIdx = Number(rawAnswers[q.id]);
    const opt =
      Number.isInteger(chosenIdx) && chosenIdx >= 0 && chosenIdx < q.options.length
        ? q.options[chosenIdx]
        : q.options[0];
    scores[opt.dimension] += opt.weight;
  }

  const dominantType = (Object.keys(scores) as PersonalityDimension[]).sort(
    (a, b) => scores[b] - scores[a]
  )[0];

  const profileMap: Record<PersonalityDimension, { summary: string; careers: string[] }> = {
    Analitis: {
      summary:
        'Anda memiliki kekuatan berpikir logis, terstruktur, menyukai riset mendalam, serta teliti dalam memecahkan persoalan berbasis data.',
      careers: ['Teknik Informatika & Sains Data', 'Matematika / Statistika', 'Farmasi & Riset Biomedis'],
    },
    Kreatif: {
      summary:
        'Anda imajinatif, orisinal, ekspresif, serta unggul dalam merancang konsep visual, komunikasi gagasan, dan solusi inovatif.',
      careers: ['Arsitektur & Desain Komunikasi Visual', 'Media Digital & Jurnalistik', 'Bahasa & Sastra'],
    },
    Sosial: {
      summary:
        'Anda empatik, komunikatif, mampu menggerakkan kerja sama tim, dan terpanggil untuk membimbing serta melayani masyarakat.',
      careers: ['Psikologi & Bimbingan Konseling', 'Pendidikan / Keguruan', 'Hukum & Komunikasi Publik'],
    },
    Praktis: {
      summary:
        'Anda sigap, berorientasi tindakan nyata, terampil secara teknis/lapangan, dan menyukai hasil kerja yang konkret dan terukur.',
      careers: ['Teknik Sipil / Mesin / Elektro', 'Agroteknologi & Manajemen Operasi', 'Kedokteran Klinis'],
    },
  };

  const submission: BkPersonalitySubmission = {
    id: `bkpers-${crypto.randomUUID().slice(0, 8)}`,
    userId: req.authUser!.id,
    studentName: req.authUser!.name,
    className: req.authUser!.className || 'XI IPA 1',
    submittedAt: new Date().toISOString(),
    dominantType,
    summary: profileMap[dominantType].summary,
    careerSuggestions: profileMap[dominantType].careers,
    scores,
  };
  bkPersonalitySubmissions.unshift(submission);
  res.status(201).json({ submission });
});

app.get('/api/bk/mentees', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const items =
    user.role === 'student'
      ? bkMentees.filter(
          (m) =>
            m.nis === user.nisOrNip ||
            m.studentName.toLowerCase() === user.name.toLowerCase()
        )
      : bkMentees;
  res.json({ items });
});

app.post('/api/bk/mentees', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const studentName = sanitizeText(req.body?.studentName, 80);
  const nis = sanitizeText(req.body?.nis, 24);
  const className = sanitizeText(req.body?.className, 32) || 'XI IPA 1';
  const homeroomTeacher = sanitizeText(req.body?.homeroomTeacher, 80) || 'Wali Kelas Madrasah';
  const focusArea = sanitizeText(req.body?.focusArea, 160);
  const counselorNote = sanitizeText(req.body?.counselorNote, 360);
  const status = ['Pemantauan Rutin', 'Konseling Aktif', 'Selesai'].includes(req.body?.status)
    ? (req.body.status as BkMenteeRecord['status'])
    : 'Pemantauan Rutin';

  if (studentName.length < 3 || !nis || focusArea.length < 4) {
    res.status(400).json({ error: 'Nama siswa, NIS, dan bidang pembinaan BK wajib diisi.' });
    return;
  }

  const created: BkMenteeRecord = {
    id: `mentee-${crypto.randomUUID().slice(0, 8)}`,
    studentName,
    nis,
    className,
    homeroomTeacher,
    focusArea,
    counselorNote: counselorNote || 'Terdaftar dalam pemantauan Guru BK.',
    status,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  bkMentees.unshift(created);
  res.status(201).json({ item: created });
});

app.put('/api/bk/mentees/:id', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const item = bkMentees.find((m) => m.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Data siswa didik BK tidak ditemukan.' });
    return;
  }
  const studentName = sanitizeText(req.body?.studentName, 80);
  if (studentName.length >= 3) item.studentName = studentName;
  const nis = sanitizeText(req.body?.nis, 24);
  if (nis) item.nis = nis;
  const className = sanitizeText(req.body?.className, 32);
  if (className) item.className = className;
  const homeroomTeacher = sanitizeText(req.body?.homeroomTeacher, 80);
  if (homeroomTeacher) item.homeroomTeacher = homeroomTeacher;
  const focusArea = sanitizeText(req.body?.focusArea, 160);
  if (focusArea) item.focusArea = focusArea;
  const counselorNote = sanitizeText(req.body?.counselorNote, 360);
  if (counselorNote) item.counselorNote = counselorNote;
  if (['Pemantauan Rutin', 'Konseling Aktif', 'Selesai'].includes(req.body?.status)) {
    item.status = req.body.status as BkMenteeRecord['status'];
  }
  item.updatedAt = new Date().toISOString().slice(0, 10);
  res.json({ item });
});

app.delete('/api/bk/mentees/:id', requireAuth, requireRole(['teacher', 'admin']), (req, res) => {
  const idx = bkMentees.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Data siswa didik BK tidak ditemukan.' });
    return;
  }
  bkMentees.splice(idx, 1);
  res.json({ deletedId: req.params.id });
});

// Grades
app.get('/api/grades', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const items =
    user.role === 'student'
      ? gradeRecords.filter((g) => g.studentId === user.id || (user.isDemo && g.studentId === demoStudent.id))
      : gradeRecords;
  res.json({ items });
});

app.post('/api/grades', requireAuth, requireRole(['teacher', 'admin']), (req: AuthedRequest, res) => {
  const subject = sanitizeText(req.body?.subject, 80);
  const studentName = sanitizeText(req.body?.studentName, 80) || demoStudent.name;
  const semester = sanitizeText(req.body?.semester, 40) || 'Ganjil 2026/2027';
  const competencyNote = sanitizeText(req.body?.competencyNote, 200);
  const assignmentScore = Number(req.body?.assignmentScore);
  const midtermScore = Number(req.body?.midtermScore);
  const finalExamScore = Number(req.body?.finalExamScore);

  const validScore = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100;
  if (subject.length < 3 || !validScore(assignmentScore) || !validScore(midtermScore) || !validScore(finalExamScore)) {
    res.status(400).json({ error: 'Nama mata pelajaran dan komponen nilai (0–100) harus valid.' });
    return;
  }

  const finalScore = Number((assignmentScore * 0.3 + midtermScore * 0.35 + finalExamScore * 0.35).toFixed(1));
  const predicate: GradeRecord['predicate'] =
    finalScore >= 88 ? 'A' : finalScore >= 78 ? 'B' : finalScore >= 68 ? 'C' : 'D';

  const existing = gradeRecords.find(
    (g) => g.subject.toLowerCase() === subject.toLowerCase() && g.studentName.toLowerCase() === studentName.toLowerCase()
  );

  if (existing) {
    existing.assignmentScore = assignmentScore;
    existing.midtermScore = midtermScore;
    existing.finalExamScore = finalExamScore;
    existing.finalScore = finalScore;
    existing.predicate = predicate;
    existing.competencyNote = competencyNote || existing.competencyNote;
    existing.teacherName = req.authUser!.name;
    existing.updatedAt = new Date().toISOString().slice(0, 10);

    broadcastNotification({
      title: `Nilai ${existing.subject} Diperbarui`,
      message: `${req.authUser!.name} memperbarui nilai akhir ${existing.studentName}: ${finalScore} (${predicate}).`,
      category: 'Nilai',
      actor: req.authUser!.name,
    });

    res.json({ grade: existing });
    return;
  }

  const created: GradeRecord = {
    id: `grd-${crypto.randomUUID().slice(0, 8)}`,
    studentId: demoStudent.id,
    studentName,
    subject,
    teacherName: req.authUser!.name,
    semester,
    assignmentScore,
    midtermScore,
    finalExamScore,
    finalScore,
    predicate,
    competencyNote: competencyNote || 'Capaian kompetensi tervalidasi oleh pengampu mata pelajaran.',
    updatedAt: new Date().toISOString().slice(0, 10),
  };

  gradeRecords.unshift(created);

  broadcastNotification({
    title: `Nilai Baru: ${created.subject}`,
    message: `${req.authUser!.name} mengunggah nilai ${created.studentName}: ${finalScore} (${predicate}).`,
    category: 'Nilai',
    actor: req.authUser!.name,
  });

  res.status(201).json({ grade: created });
});

// Library
app.get('/api/library', requireAuth, (_req, res) => {
  res.json({ books: libraryBooks, loans: libraryLoans });
});

app.post('/api/library/books', requireAuth, requireRole(['admin', 'teacher']), (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 120);
  const author = sanitizeText(req.body?.author, 80);
  const category = ['Sains & Matematika', 'Sastra & Bahasa', 'Sejarah & Sosial', 'Teknologi'].includes(
    req.body?.category
  )
    ? (req.body.category as LibraryBook['category'])
    : 'Sains & Matematika';
  const isbn = sanitizeText(req.body?.isbn, 30) || `978-602-${Math.floor(100000 + Math.random() * 899999)}`;
  const year = Math.min(2030, Math.max(1980, Number(req.body?.year) || 2025));
  const totalCopies = Math.min(100, Math.max(1, Number(req.body?.totalCopies) || 5));
  const format = ['Cetak & E-Book', 'Cetak', 'E-Book'].includes(req.body?.format)
    ? (req.body.format as LibraryBook['format'])
    : 'Cetak & E-Book';
  const synopsis = sanitizeText(req.body?.synopsis, 320) || 'Koleksi referensi resmi perpustakaan madrasah.';

  if (title.length < 3 || author.length < 2) {
    res.status(400).json({ error: 'Judul buku dan nama penulis wajib diisi.' });
    return;
  }

  const book: LibraryBook = {
    id: `book-${crypto.randomUUID().slice(0, 8)}`,
    title,
    author,
    category,
    isbn,
    year,
    totalCopies,
    availableCopies: totalCopies,
    format,
    synopsis,
  };
  libraryBooks.unshift(book);

  broadcastNotification({
    title: 'Koleksi Buku Baru Perpustakaan',
    message: `"${book.title}" karya ${book.author} kini tersedia di Portal Perpustakaan.`,
    category: 'Perpustakaan',
    actor: req.authUser!.name,
  });

  res.status(201).json({ book });
});

app.delete('/api/library/books/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const idx = libraryBooks.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Buku tidak ditemukan.' });
    return;
  }
  libraryBooks.splice(idx, 1);
  res.json({ deletedId: req.params.id });
});

app.post('/api/library/borrow', requireAuth, (req: AuthedRequest, res) => {
  const bookId = sanitizeText(req.body?.bookId, 40);
  const book = libraryBooks.find((b) => b.id === bookId);
  if (!book) {
    res.status(404).json({ error: 'Buku tidak ditemukan di katalog.' });
    return;
  }
  if (book.availableCopies <= 0) {
    res.status(409).json({ error: 'Seluruh eksemplar buku sedang dipinjam.' });
    return;
  }
  const alreadyBorrowed = libraryLoans.some(
    (l) => l.bookId === book.id && l.userId === req.authUser!.id && l.status === 'Dipinjam'
  );
  if (alreadyBorrowed) {
    res.status(409).json({ error: 'Anda masih memiliki pinjaman aktif untuk judul buku ini.' });
    return;
  }

  book.availableCopies -= 1;
  const borrowedAt = new Date();
  const due = new Date(borrowedAt.getTime() + 14 * 24 * 60 * 60 * 1000);

  const loan: LibraryLoan = {
    id: `loan-${crypto.randomUUID().slice(0, 8)}`,
    bookId: book.id,
    bookTitle: book.title,
    userId: req.authUser!.id,
    borrowerName: req.authUser!.name,
    borrowedAt: borrowedAt.toISOString().slice(0, 10),
    dueDate: due.toISOString().slice(0, 10),
    status: 'Dipinjam',
  };
  libraryLoans.unshift(loan);

  broadcastNotification({
    title: 'Peminjaman Buku Perpustakaan',
    message: `${req.authUser!.name} meminjam "${book.title}" (Jatuh tempo ${loan.dueDate}).`,
    category: 'Perpustakaan',
    actor: req.authUser!.name,
  });

  res.status(201).json({ loan, book });
});

app.post('/api/library/return', requireAuth, (req: AuthedRequest, res) => {
  const loanId = sanitizeText(req.body?.loanId, 40);
  const loan = libraryLoans.find((l) => l.id === loanId);
  if (!loan) {
    res.status(404).json({ error: 'Catatan peminjaman tidak ditemukan.' });
    return;
  }
  if (loan.status === 'Dikembalikan') {
    res.status(409).json({ error: 'Buku ini sudah dikembalikan.' });
    return;
  }
  if (req.authUser!.role === 'student' && loan.userId !== req.authUser!.id && !req.authUser!.isDemo) {
    res.status(403).json({ error: 'Anda hanya dapat mengembalikan pinjaman milik Anda sendiri.' });
    return;
  }

  loan.status = 'Dikembalikan';
  loan.returnedAt = new Date().toISOString().slice(0, 10);
  const book = libraryBooks.find((b) => b.id === loan.bookId);
  if (book && book.availableCopies < book.totalCopies) {
    book.availableCopies += 1;
  }

  broadcastNotification({
    title: 'Pengembalian Buku Perpustakaan',
    message: `${req.authUser!.name} telah mengembalikan "${loan.bookTitle}".`,
    category: 'Perpustakaan',
    actor: req.authUser!.name,
  });

  res.json({ loan, book });
});

// Bimbingan Konseling (BK)
app.get('/api/counseling', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const items =
    user.role === 'student'
      ? counselingRequests.filter((c) => c.userId === user.id || (user.isDemo && c.userId === demoStudent.id))
      : counselingRequests;
  res.json({ items });
});

app.post('/api/counseling/book', requireAuth, (req: AuthedRequest, res) => {
  const counselorName = sanitizeText(req.body?.counselorName, 100);
  const category = ['Akademik', 'Karir & PTN', 'Sosial & Pribadi'].includes(req.body?.category)
    ? (req.body.category as CounselingRequest['category'])
    : 'Akademik';
  const preferredDate = sanitizeText(req.body?.preferredDate, 20);
  const preferredSlot = sanitizeText(req.body?.preferredSlot, 30);
  const topic = sanitizeText(req.body?.topic, 400);
  const isConfidential = Boolean(req.body?.isConfidential);

  if (!counselorName || !preferredDate || !preferredSlot || topic.length < 8) {
    res.status(400).json({ error: 'Lengkapi pilihan konselor, tanggal, sesi waktu, dan topik konseling (min. 8 karakter).' });
    return;
  }

  const created: CounselingRequest = {
    id: `bk-${crypto.randomUUID().slice(0, 8)}`,
    userId: req.authUser!.id,
    studentName: req.authUser!.name,
    className: req.authUser!.className || 'XI IPA 1',
    counselorName,
    category,
    preferredDate,
    preferredSlot,
    topic,
    isConfidential,
    status: 'Menunggu Jadwal',
    createdAt: new Date().toISOString(),
  };
  counselingRequests.unshift(created);

  broadcastNotification({
    title: 'Pengajuan Jadwal Konseling BK',
    message: `${isConfidential ? 'Siswa (Privat)' : req.authUser!.name} mengajukan sesi ${category} pada ${preferredDate}.`,
    category: 'Konseling',
    actor: req.authUser!.name,
  });

  res.status(201).json({ request: created });
});

app.patch('/api/counseling/:id/status', requireAuth, requireRole(['teacher', 'admin']), (req: AuthedRequest, res) => {
  const found = counselingRequests.find((c) => c.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Pengajuan konseling tidak ditemukan.' });
    return;
  }
  const status = ['Menunggu Jadwal', 'Disetujui', 'Selesai'].includes(req.body?.status)
    ? (req.body.status as CounselingRequest['status'])
    : 'Disetujui';
  found.status = status;
  found.counselorNote = sanitizeText(req.body?.counselorNote, 240) || found.counselorNote;

  broadcastNotification({
    title: `Status Konseling BK: ${status}`,
    message: `Pengajuan konseling ${found.category} (${found.preferredDate}) kini berstatus ${status}.`,
    category: 'Konseling',
    actor: req.authUser!.name,
  });

  res.json({ request: found });
});

// Assessments (Server-Authoritative Grading)
app.get('/api/assessments', requireAuth, (_req, res) => {
  const summaries: AssessmentSummary[] = assessments.map((asm) => {
    const sub = assessmentSubmissions.get(asm.id);
    return {
      id: asm.id,
      title: asm.title,
      subject: asm.subject,
      gradeLevel: asm.gradeLevel,
      durationMinutes: asm.durationMinutes,
      questionCount: asm.questions.length,
      dueDate: asm.dueDate,
      status: sub ? 'Selesai' : 'Tersedia',
      lastScore: sub?.score,
      lastSubmittedAt: sub?.submittedAt,
    };
  });
  res.json({ items: summaries });
});

app.get('/api/assessments/:id', requireAuth, (req, res) => {
  const asm = assessments.find((a) => a.id === req.params.id);
  if (!asm) {
    res.status(404).json({ error: 'Asesmen tidak ditemukan.' });
    return;
  }
  const sub = assessmentSubmissions.get(asm.id);
  const safeDetail: AssessmentDetail = {
    id: asm.id,
    title: asm.title,
    subject: asm.subject,
    gradeLevel: asm.gradeLevel,
    durationMinutes: asm.durationMinutes,
    questionCount: asm.questions.length,
    dueDate: asm.dueDate,
    status: sub ? 'Selesai' : 'Tersedia',
    lastScore: sub?.score,
    lastSubmittedAt: sub?.submittedAt,
    questions: asm.questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      options: q.options,
    })),
  };
  res.json({ assessment: safeDetail, previousResult: sub || null });
});

app.post('/api/assessments/:id/submit', requireAuth, (req: AuthedRequest, res) => {
  const asm = assessments.find((a) => a.id === req.params.id);
  if (!asm) {
    res.status(404).json({ error: 'Asesmen tidak ditemukan.' });
    return;
  }
  const answers = req.body?.answers as Record<string, unknown> | undefined;
  if (!answers || typeof answers !== 'object') {
    res.status(400).json({ error: 'Format jawaban asesmen tidak valid.' });
    return;
  }

  let correctCount = 0;
  const review = asm.questions.map((q) => {
    const raw = answers[q.id];
    const selectedIndex = typeof raw === 'number' && Number.isInteger(raw) ? raw : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      prompt: q.prompt,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const score = Math.round((correctCount / asm.questions.length) * 100);
  const result: AssessmentSubmissionResult = {
    assessmentId: asm.id,
    score,
    correctCount,
    totalQuestions: asm.questions.length,
    submittedAt: new Date().toISOString(),
    review,
  };
  assessmentSubmissions.set(asm.id, result);

  broadcastNotification({
    title: `Asesmen Selesai: ${asm.subject}`,
    message: `${req.authUser!.name} menyelesaikan "${asm.title}" dengan skor ${score}/100.`,
    category: 'Assessment',
    actor: req.authUser!.name,
  });

  res.json({ result });
});

// Notifications
app.get('/api/notifications', (_req, res) => {
  res.json({ notifications: notifications.slice(0, 30) });
});

app.post('/api/notifications/read-all', requireAuth, (_req, res) => {
  for (const n of notifications) {
    n.read = true;
  }
  res.json({ notifications: notifications.slice(0, 30) });
});

app.post('/api/notifications/announce', requireAuth, requireRole(['teacher', 'admin']), (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 100);
  const message = sanitizeText(req.body?.message, 280);
  if (title.length < 4 || message.length < 8) {
    res.status(400).json({ error: 'Judul dan isi pengumuman real-time harus diisi dengan jelas.' });
    return;
  }
  const notif = broadcastNotification({
    title,
    message,
    category: 'Pengumuman',
    actor: req.authUser!.name,
  });
  res.status(201).json({ notification: notif });
});

// --- Vite Dev Middleware / Production Static Serving ---
async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    wsClients.add(ws);
    ws.send(
      JSON.stringify({
        type: 'notifications:init',
        notifications: notifications.slice(0, 30),
      })
    );
    ws.send(
      JSON.stringify({
        type: 'appearance:updated',
        appearance: siteAppearance,
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string };
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`${SCHOOL_NAME} portal listening on http://0.0.0.0:${PORT}`);
  });
}

if (!IS_VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export { app };
export default app;
