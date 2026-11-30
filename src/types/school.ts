export type UserRole = 'student' | 'teacher' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  nisOrNip: string;
  className?: string;
  dateOfBirth?: string;
  photoUrl?: string;
  subject?: string;
  isDemo?: boolean;
}

export interface NewsItem {
  id: string;
  title: string;
  category: 'Prestasi' | 'Akademik' | 'Kegiatan' | 'Pengumuman';
  date: string;
  author: string;
  excerpt: string;
  content: string;
  imageUrl?: string;
}

export interface PpdbApplicant {
  id: string;
  registrationCode: string;
  fullName: string;
  nisn: string;
  originSchool: string;
  pathway: 'Zonasi' | 'Prestasi' | 'Afirmasi' | 'Perpindahan';
  majorChoice: 'MIPA' | 'IPS' | 'Bahasa & Budaya';
  averageScore: number;
  parentName: string;
  whatsapp: string;
  address: string;
  status: 'Menunggu Verifikasi' | 'Terverifikasi' | 'Diterima';
  submittedAt: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  studentName: string;
  className: string;
  date: string;
  time: string;
  status: 'Hadir' | 'Izin' | 'Sakit';
  method: 'GPS Kampus' | 'Kode Kelas';
  distanceMeters?: number;
  lat?: number;
  lng?: number;
  selfieUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  note?: string;
}

export interface ExtracurricularItem {
  id: string;
  name: string;
  category: 'Keagamaan' | 'Sains & Teknologi' | 'Olahraga & Bela Diri' | 'Seni & Literasi' | 'Kepemimpinan';
  coach: string;
  schedule: string;
  location: string;
  description: string;
  imageUrl: string;
}

export interface ActivityScheduleItem {
  id: string;
  title: string;
  category: 'Pembelajaran' | 'Kegiatan Madrasah' | 'Ujian & Asesmen' | 'Ekstrakurikuler';
  dayOrDate: string;
  timeRange: string;
  room: string;
  picName: string;
  targetClass: string;
}

export interface StudentDirectoryRecord {
  id: string;
  name: string;
  email: string;
  nis: string;
  className: string;
  dateOfBirth: string;
  photoUrl: string;
}

export interface TeacherDirectoryRecord {
  id: string;
  name: string;
  email: string;
  nip: string;
  subject: string;
  isBkCounselor: boolean;
  photoUrl: string;
}

export interface MonitoringStudentSummary {
  studentId: string;
  name: string;
  nis: string;
  className: string;
  photoUrl: string;
  latestStatus: 'Hadir' | 'Izin' | 'Sakit' | 'Belum Presensi';
  latestDate: string;
  latestTime: string;
  distanceMeters?: number;
  selfieUrl?: string;
  driveWebViewLink?: string;
  presentCount: number;
  excusedCount: number;
  absentCount: number;
  totalDays: number;
  attendancePercentage: number;
}

export interface BkDiagnosticOption {
  label: string;
  score: number;
}

export interface BkDiagnosticQuestion {
  id: string;
  category: 'Kesiapan Belajar' | 'Kesehatan Mental' | 'Karir & Masa Depan' | 'Kedisiplinan';
  prompt: string;
  options: BkDiagnosticOption[];
}

export interface BkDiagnosticSubmission {
  id: string;
  userId: string;
  studentName: string;
  className: string;
  submittedAt: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  levelLabel: string;
  recommendation: string;
  answers: Array<{
    questionId: string;
    prompt: string;
    chosenLabel: string;
    score: number;
  }>;
}

export type PersonalityDimension = 'Analitis' | 'Kreatif' | 'Sosial' | 'Praktis';

export interface BkPersonalityOption {
  label: string;
  dimension: PersonalityDimension;
  weight: number;
}

export interface BkPersonalityQuestion {
  id: string;
  prompt: string;
  options: BkPersonalityOption[];
}

export interface BkPersonalitySubmission {
  id: string;
  userId: string;
  studentName: string;
  className: string;
  submittedAt: string;
  dominantType: PersonalityDimension;
  summary: string;
  careerSuggestions: string[];
  scores: Record<PersonalityDimension, number>;
}

export interface BkMenteeRecord {
  id: string;
  studentName: string;
  nis: string;
  className: string;
  homeroomTeacher: string;
  focusArea: string;
  counselorNote: string;
  status: 'Pemantauan Rutin' | 'Konseling Aktif' | 'Selesai';
  updatedAt: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  studentName: string;
  subject: string;
  teacherName: string;
  semester: string;
  assignmentScore: number;
  midtermScore: number;
  finalExamScore: number;
  finalScore: number;
  predicate: 'A' | 'B' | 'C' | 'D';
  competencyNote: string;
  updatedAt: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  category: 'Sains & Matematika' | 'Sastra & Bahasa' | 'Sejarah & Sosial' | 'Teknologi';
  isbn: string;
  year: number;
  totalCopies: number;
  availableCopies: number;
  format: 'Cetak & E-Book' | 'Cetak' | 'E-Book';
  coverUrl?: string;
  synopsis: string;
}

export interface LibraryLoan {
  id: string;
  bookId: string;
  bookTitle: string;
  userId: string;
  borrowerName: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt?: string;
  status: 'Dipinjam' | 'Dikembalikan';
}

export interface CounselingRequest {
  id: string;
  userId: string;
  studentName: string;
  className: string;
  counselorName: string;
  category: 'Akademik' | 'Karir & PTN' | 'Sosial & Pribadi';
  preferredDate: string;
  preferredSlot: string;
  topic: string;
  isConfidential: boolean;
  status: 'Menunggu Jadwal' | 'Disetujui' | 'Selesai';
  counselorNote?: string;
  createdAt: string;
}

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
}

export interface AssessmentSummary {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string;
  durationMinutes: number;
  questionCount: number;
  dueDate: string;
  status: 'Tersedia' | 'Selesai';
  lastScore?: number;
  lastSubmittedAt?: string;
}

export interface AssessmentDetail extends AssessmentSummary {
  questions: AssessmentQuestion[];
}

export interface AssessmentSubmissionResult {
  assessmentId: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  submittedAt: string;
  review: Array<{
    questionId: string;
    prompt: string;
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
}

export interface RealtimeNotification {
  id: string;
  title: string;
  message: string;
  category: 'PPDB' | 'Presensi' | 'Nilai' | 'Perpustakaan' | 'Konseling' | 'Assessment' | 'Pengumuman';
  timestamp: string;
  read: boolean;
  actor: string;
}

export interface DashboardPayload {
  user: AuthUser;
  stats: {
    averageGrade: number;
    attendanceRate: number;
    activeLoans: number;
    completedAssessments: number;
    pendingCounseling: number;
    ppdbTotalCount: number;
  };
  todaySchedule: Array<{
    time: string;
    subject: string;
    room: string;
    teacher: string;
  }>;
  gradeTrend: Array<{
    label: string;
    value: number;
  }>;
}

export interface MenuItemConfig {
  visible: boolean;
  label: string;
}

export interface MenuVisibilityConfig {
  profil: MenuItemConfig;
  ppdb: MenuItemConfig;
  berita: MenuItemConfig;
  testimoni: MenuItemConfig;
  ekstrakurikuler: MenuItemConfig;
  monitoring: MenuItemConfig;
  presensi: MenuItemConfig;
  nilai: MenuItemConfig;
  perpustakaan: MenuItemConfig;
  bk: MenuItemConfig;
  assessment: MenuItemConfig;
  notifikasi: MenuItemConfig;
}

export interface ProofStatItem {
  value: string;
  label: string;
}

export interface TestimonialItem {
  id: string;
  name: string;
  roleOrBatch: string;
  quote: string;
  photoUrl: string;
}

export interface ProfilePageSettings {
  tagline: string;
  schoolTitle: string;
  introDescription: string;
  showPrincipalSection: boolean;
  principalSectionLabel: string;
  principalName: string;
  principalPhotoUrl: string;
  principalQuote: string;
  regionLabel: string;
  accreditationLabel: string;
  showVisionMission: boolean;
  visionTitle: string;
  visionText: string;
  missionTitle: string;
  missions: string[];
  showMapSection: boolean;
  mapTitle: string;
  mapSubtitle: string;
}

export interface SiteAppearanceSettings {
  schoolLogoUrl: string;
  themeId: 'zamrud' | 'biru' | 'emas' | 'gelap';
  colorMode: 'light' | 'dark';
  wallpaperPreset: 'clean' | 'islamic-grid' | 'emerald-mist' | 'campus-photo' | 'custom-url';
  customWallpaperUrl: string;
  wallpaperOpacity: number;
  runningText: string;
  showRunningText: boolean;
  runningSpeed: 'slow' | 'normal' | 'fast';
  borderRadius: 'sharp' | 'balanced' | 'soft';
  showHeroImage: boolean;
  heroImageUrl: string;
  heroTagline: string;
  heroTitle: string;
  heroDescription: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  showProofStrip: boolean;
  proofStats: ProofStatItem[];
  modulesSectionTitle: string;
  modulesSectionSubtitle: string;
  showModulesSection: boolean;
  showTestimonialsSection: boolean;
  testimonialsSectionTitle: string;
  testimonialsSectionSubtitle: string;
  testimonialsAutoScroll: boolean;
  testimonials: TestimonialItem[];
  showNewsSection: boolean;
  newsSectionTitle: string;
  newsSectionSubtitle: string;
  showAssuranceBanner: boolean;
  assuranceBadge: string;
  assuranceTitle: string;
  assuranceDescription: string;
  assuranceCtaLabel: string;
  contactEmail: string;
  ppdbOpen: boolean;
  assessmentPortalUrl: string;
  assessmentIntegrationMode: 'embed' | 'external';
  campusLat?: number;
  campusLng?: number;
  profile: ProfilePageSettings;
  menus: MenuVisibilityConfig;
  updatedAt: string;
  updatedBy: string;
}


