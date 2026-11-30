import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  MessageSquareQuote,
  Palette,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatIndonesianDate, formatTimeAgo } from '../lib/api.ts';
import {
  ASSESSMENT_PORTAL_URL,
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  getRadiusClass,
  getThemeTokens,
  isSafeHttpUrl,
} from '../lib/theme.ts';
import type {
  AssessmentDetail,
  AssessmentSubmissionResult,
  AssessmentSummary,
  AttendanceRecord,
  AuthUser,
  CounselingRequest,
  DashboardPayload,
  GradeRecord,
  LibraryBook,
  LibraryLoan,
  NewsItem,
  PpdbApplicant,
  RealtimeNotification,
  SiteAppearanceSettings,
} from '../types/school.ts';
import type { PortalTab } from './PublicPages.tsx';

function GradeTrendChart({ points }: { points: Array<{ label: string; value: number }> }) {
  if (points.length === 0) return null;
  const width = 460;
  const height = 150;
  const padX = 32;
  const padY = 20;
  const minVal = 75;
  const maxVal = 100;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const ratio = (Math.min(maxVal, Math.max(minVal, p.value)) - minVal) / (maxVal - minVal);
    const y = height - padY - ratio * (height - padY * 2);
    return { ...p, x, y };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-40 w-full"
      role="img"
      aria-label="Grafik tren rata-rata nilai semester"
    >
      {[80, 90, 100].map((tick) => {
        const y = height - padY - ((tick - minVal) / (maxVal - minVal)) * (height - padY * 2);
        return (
          <g key={tick}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-700"
              strokeDasharray="3 3"
            />
            <text x={4} y={y + 4} fontSize="10" fill="currentColor" className="font-mono text-slate-500">
              {tick}
            </text>
          </g>
        );
      })}
      <polyline
        fill="none"
        stroke="#15803D"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
      {coords.map((c) => (
        <g key={c.label}>
          <circle cx={c.x} cy={c.y} r="4" fill="#FFFFFF" stroke="#15803D" strokeWidth="2.5" />
          <text x={c.x} y={height - 2} textAnchor="middle" fontSize="10" fill="currentColor" className="text-slate-500">
            {c.label}
          </text>
          <text
            x={c.x}
            y={c.y - 10}
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fill="currentColor"
            className="font-mono text-slate-900 dark:text-white"
          >
            {c.value.toFixed(1)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function ImagePickerField({
  label,
  value,
  onChange,
  token,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  token: string;
  placeholder?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 3.5 * 1024 * 1024) {
      setUploadError('Ukuran foto maksimal 3,5 MB.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const res = await apiRequest<{ url: string }>('/api/media', {
          method: 'POST',
          token,
          body: { dataUrl, filename: file.name },
        });
        onChange(res.url);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setUploading(false);
      setUploadError('Gagal membaca berkas gambar.');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{label}</label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {value && (
          <img
            src={value}
            alt={label}
            referrerPolicy="no-referrer"
            className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover dark:border-slate-700 dark:bg-slate-800"
          />
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setUploadError(null);
            onChange(e.target.value);
          }}
          placeholder={placeholder || 'https://... atau klik Upload Foto'}
          className="min-h-[40px] min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
          <Upload className="h-3.5 w-3.5" />
          <span>{uploading ? 'Mengunggah...' : 'Upload Foto'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={uploading}
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>
      {uploadError && <p className="mt-1 text-[11px] font-medium text-red-600">{uploadError}</p>}
    </div>
  );
}

export function PortalAuthGate({
  onAuthenticated,
}: {
  onAuthenticated: (token: string, user: AuthUser) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>('login');
  const [adminStatus, setAdminStatus] = useState<{ adminClaimed: boolean; hasEnvAdminPasscode: boolean }>({
    adminClaimed: false,
    hasEnvAdminPasscode: false,
  });

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [nisOrNip, setNisOrNip] = useState('');
  const [className, setClassName] = useState('XI IPA 1');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ adminClaimed: boolean; hasEnvAdminPasscode: boolean }>('/api/auth/status')
      .then(setAdminStatus)
      .catch(() => {});
  }, []);

  const handleDemoStudent = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/demo-student', {
        method: 'POST',
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka pratinjau siswa.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'register') {
        const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: { name, email, password, role, nisOrNip, className },
        });
        onAuthenticated(data.token, data.user);
      } else if (mode === 'admin') {
        if (!adminStatus.adminClaimed && !adminStatus.hasEnvAdminPasscode) {
          try {
            const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/claim-admin', {
              method: 'POST',
              body: { name: name || `Administrator ${SCHOOL_NAME}`, password },
            });
            onAuthenticated(data.token, data.user);
          } catch (claimErr) {
            const msg = claimErr instanceof Error ? claimErr.message : '';
            if (msg.includes('sudah diklaim') || msg.includes('environment')) {
              setAdminStatus((prev) => ({ ...prev, adminClaimed: true }));
              const loginData = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
                method: 'POST',
                body: { mode: 'admin', password },
              });
              onAuthenticated(loginData.token, loginData.user);
              return;
            }
            throw claimErr;
          }
        } else {
          try {
            const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
              method: 'POST',
              body: { mode: 'admin', password },
            });
            onAuthenticated(data.token, data.user);
          } catch (loginErr) {
            const msg = loginErr instanceof Error ? loginErr.message : '';
            if (msg.includes('Belum ada kata sandi Admin')) {
              setAdminStatus({ adminClaimed: false, hasEnvAdminPasscode: false });
            }
            throw loginErr;
          }
        }
      } else {
        const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: { mode: 'user', email, password },
        });
        onAuthenticated(data.token, data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi gagal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="grid gap-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <img
                src={SCHOOL_LOGO_PATH}
                alt={`Logo ${SCHOOL_NAME}`}
                className="h-11 w-11 rounded-lg border border-slate-200 bg-white object-contain p-0.5 dark:border-slate-700"
              />
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Akses Portal Terlindungi</span>
              </div>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Masuk ke Sistem {SCHOOL_NAME}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Akses Dashboard Siswa, Presensi Digital, Rapor Nilai, Perpustakaan, Bimbingan Konseling, Assessment, Notifikasi Real-Time, serta Pengaturan Tampilan Admin.
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Pratinjau Instan Akun Siswa
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Jelajahi fitur siswa menggunakan profil contoh terisolasi (Nadia Putri Pratama · XI IPA 1). Untuk mengedit tema & wallpaper, pilih tab <strong>Portal Admin</strong>.
            </p>
            <button
              type="button"
              onClick={handleDemoStudent}
              disabled={loading}
              className="mt-3 min-h-[42px] w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              Masuk Cepat Sebagai Siswa
            </button>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Masuk Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Daftar Siswa / Guru
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setError(null);
              }}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                mode === 'admin'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Portal Admin
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama sesuai data madrasah"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Peran Akun
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as 'student' | 'teacher')}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="student">Siswa</option>
                      <option value="teacher">Guru / Konselor</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {role === 'student' ? 'NIS' : 'NIP / NUPTK'}
                    </label>
                    <input
                      type="text"
                      value={nisOrNip}
                      onChange={(e) => setNisOrNip(e.target.value)}
                      placeholder={role === 'student' ? '20261045' : '19880412...'}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {role === 'student' ? 'Kelas' : 'Mata Pelajaran'}
                    </label>
                    <input
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === 'admin' && !adminStatus.adminClaimed && !adminStatus.hasEnvAdminPasscode && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Belum ada kata sandi Admin madrasah yang ditetapkan. Buat kata sandi Admin utama pertama kali di bawah ini untuk mengakses menu <strong>Edit Tampilan, Tema & Wallpaper</strong> serta verifikasi PPDB.
              </div>
            )}

            {mode === 'admin' && !adminStatus.adminClaimed && !adminStatus.hasEnvAdminPasscode && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Pengelola Admin
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={`Administrator ${SCHOOL_NAME}`}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            {mode !== 'admin' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Madrasah
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@masuswatunhasanah.sch.id"
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {mode === 'admin' && !adminStatus.adminClaimed && !adminStatus.hasEnvAdminPasscode
                  ? 'Tetapkan Kata Sandi Admin (Min. 8 Karakter)'
                  : 'Kata Sandi'}
              </label>
              <input
                type="password"
                required
                minLength={
                  mode === 'register' || (mode === 'admin' && !adminStatus.adminClaimed) ? 8 : 1
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-700 dark:hover:bg-emerald-800"
            >
              {loading
                ? 'Memproses...'
                : mode === 'register'
                  ? 'Buat Akun & Masuk'
                  : mode === 'admin' && !adminStatus.adminClaimed && !adminStatus.hasEnvAdminPasscode
                    ? 'Klaim & Aktifkan Akses Admin'
                    : 'Masuk ke Portal'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function AcademicPortal({
  activeTab,
  onSelectTab,
  authUser,
  token,
  notifications,
  wsConnected,
  appearance,
  onAppearanceUpdated,
  onContentChanged,
  onLogout,
  onMarkAllRead,
}: {
  activeTab: PortalTab;
  onSelectTab: (tab: PortalTab) => void;
  authUser: AuthUser;
  token: string;
  notifications: RealtimeNotification[];
  wsConnected: boolean;
  appearance: SiteAppearanceSettings;
  onAppearanceUpdated: (next: SiteAppearanceSettings) => void;
  onContentChanged?: () => void;
  onLogout: () => void;
  onMarkAllRead: () => void;
}) {
  const unreadCount = notifications.filter((n) => !n.read).length;
  const tokens = getThemeTokens(appearance.themeId);
  const cardRadius = getRadiusClass(appearance.borderRadius);

  const moduleNavItems: Array<{
    id: PortalTab;
    menuKey?: keyof SiteAppearanceSettings['menus'];
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'presensi', menuKey: 'presensi', label: appearance.menus.presensi.label, icon: UserCheck },
    { id: 'nilai', menuKey: 'nilai', label: appearance.menus.nilai.label, icon: Award },
    {
      id: 'perpustakaan',
      menuKey: 'perpustakaan',
      label: appearance.menus.perpustakaan.label,
      icon: BookOpen,
    },
    { id: 'bk', menuKey: 'bk', label: appearance.menus.bk.label, icon: HeartHandshake },
    {
      id: 'assessment',
      menuKey: 'assessment',
      label: appearance.menus.assessment.label,
      icon: ClipboardCheck,
    },
    {
      id: 'notifikasi',
      menuKey: 'notifikasi',
      label: appearance.menus.notifikasi.label,
      icon: Bell,
    },
  ];

  const navItems = [
    ...moduleNavItems.filter((item) => {
      if (authUser.role === 'admin') return true;
      if (!item.menuKey) return true;
      return appearance.menus[item.menuKey].visible;
    }),
    ...(authUser.role === 'admin'
      ? [{ id: 'tampilan' as PortalTab, label: 'Kontrol Admin', icon: SlidersHorizontal }]
      : []),
  ];

  // Shared Portal State
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [counseling, setCounseling] = useState<CounselingRequest[]>([]);
  const [assessments, setAssessments] = useState<AssessmentSummary[]>([]);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    const data = await apiRequest<DashboardPayload>('/api/dashboard', { token });
    setDashboard(data);
  }, [token]);

  const loadAttendance = useCallback(async () => {
    const data = await apiRequest<{ items: AttendanceRecord[] }>('/api/attendance', { token });
    setAttendance(data.items);
  }, [token]);

  const loadGrades = useCallback(async () => {
    const data = await apiRequest<{ items: GradeRecord[] }>('/api/grades', { token });
    setGrades(data.items);
  }, [token]);

  const loadLibrary = useCallback(async () => {
    const data = await apiRequest<{ books: LibraryBook[]; loans: LibraryLoan[] }>('/api/library', { token });
    setBooks(data.books);
    setLoans(data.loans);
  }, [token]);

  const loadCounseling = useCallback(async () => {
    const data = await apiRequest<{ items: CounselingRequest[] }>('/api/counseling', { token });
    setCounseling(data.items);
  }, [token]);

  const loadAssessments = useCallback(async () => {
    const data = await apiRequest<{ items: AssessmentSummary[] }>('/api/assessments', { token });
    setAssessments(data.items);
  }, [token]);

  useEffect(() => {
    setFeedback(null);
    if (activeTab === 'dashboard') void loadDashboard();
    if (activeTab === 'presensi') void loadAttendance();
    if (activeTab === 'nilai') void loadGrades();
    if (activeTab === 'perpustakaan') void loadLibrary();
    if (activeTab === 'bk') void loadCounseling();
    if (activeTab === 'assessment') void loadAssessments();
  }, [
    activeTab,
    loadDashboard,
    loadAttendance,
    loadGrades,
    loadLibrary,
    loadCounseling,
    loadAssessments,
  ]);

  // --- Admin Master Control State ---
  const [draftAppearance, setDraftAppearance] = useState<SiteAppearanceSettings>(appearance);
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [adminSubTab, setAdminSubTab] = useState<
    'tema' | 'beranda' | 'profil' | 'testimoni' | 'menu' | 'data'
  >('tema');

  // Admin Operations State (PPDB, News, Books)
  const [adminPpdbList, setAdminPpdbList] = useState<PpdbApplicant[]>([]);
  const [adminNewsList, setAdminNewsList] = useState<NewsItem[]>([]);
  const [newNewsTitle, setNewNewsTitle] = useState('');
  const [newNewsCategory, setNewNewsCategory] = useState<NewsItem['category']>('Pengumuman');
  const [newNewsContent, setNewNewsContent] = useState('');
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookAuthor, setNewBookAuthor] = useState('');
  const [newBookCategory, setNewBookCategory] = useState<LibraryBook['category']>('Sains & Matematika');
  const [newBookCopies, setNewBookCopies] = useState('5');
  const [assessmentViewMode, setAssessmentViewMode] = useState<'integrated' | 'internal'>('integrated');

  const loadAdminOperations = useCallback(async () => {
    if (authUser.role !== 'admin') return;
    try {
      const [ppdbRes, newsRes, libRes] = await Promise.all([
        apiRequest<{ applicants: PpdbApplicant[] }>('/api/ppdb/all', { token }),
        apiRequest<{ items: NewsItem[] }>('/api/news'),
        apiRequest<{ books: LibraryBook[]; loans: LibraryLoan[] }>('/api/library', { token }),
      ]);
      setAdminPpdbList(ppdbRes.applicants);
      setAdminNewsList(newsRes.items);
      setBooks(libRes.books);
      setLoans(libRes.loans);
    } catch {
      // ignore
    }
  }, [authUser.role, token]);

  useEffect(() => {
    if (activeTab === 'tampilan' && authUser.role === 'admin') {
      void loadAdminOperations();
    }
  }, [activeTab, authUser.role, loadAdminOperations]);

  useEffect(() => {
    setDraftAppearance(appearance);
  }, [appearance]);

  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAppearance(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ appearance: SiteAppearanceSettings }>('/api/appearance', {
        method: 'PUT',
        token,
        body: draftAppearance,
      });
      onAppearanceUpdated(data.appearance);
      setFeedback({
        type: 'ok',
        text: 'Seluruh pengaturan tampilan, beranda, menu, running text, dan integrasi portal berhasil disimpan & disinkronkan secara real-time.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan tampilan.',
      });
    } finally {
      setSavingAppearance(false);
    }
  };

  const handleResetAppearance = async () => {
    setSavingAppearance(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ appearance: SiteAppearanceSettings }>('/api/appearance/reset', {
        method: 'POST',
        token,
      });
      onAppearanceUpdated(data.appearance);
      setDraftAppearance(data.appearance);
      setFeedback({ type: 'ok', text: 'Seluruh pengaturan dikembalikan ke bawaan madrasah.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mereset pengaturan.',
      });
    } finally {
      setSavingAppearance(false);
    }
  };

  const handleAdminVerifyPpdb = async (id: string, status: PpdbApplicant['status']) => {
    try {
      await apiRequest(`/api/ppdb/${id}/verify`, { method: 'PATCH', token, body: { status } });
      await loadAdminOperations();
      onContentChanged?.();
      setFeedback({ type: 'ok', text: `Status PPDB diperbarui menjadi ${status}.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memperbarui PPDB.' });
    }
  };

  const handleAdminCreateNews = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/news', {
        method: 'POST',
        token,
        body: { title: newNewsTitle, category: newNewsCategory, content: newNewsContent },
      });
      setNewNewsTitle('');
      setNewNewsContent('');
      await loadAdminOperations();
      onContentChanged?.();
      setFeedback({ type: 'ok', text: 'Berita baru berhasil diterbitkan dan disiarkan.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah berita.' });
    }
  };

  const handleAdminDeleteNews = async (id: string) => {
    try {
      await apiRequest(`/api/news/${id}`, { method: 'DELETE', token });
      await loadAdminOperations();
      onContentChanged?.();
      setFeedback({ type: 'ok', text: 'Berita berhasil dihapus.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus berita.' });
    }
  };

  const handleAdminAddBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/library/books', {
        method: 'POST',
        token,
        body: {
          title: newBookTitle,
          author: newBookAuthor,
          category: newBookCategory,
          totalCopies: Number(newBookCopies) || 5,
        },
      });
      setNewBookTitle('');
      setNewBookAuthor('');
      await loadAdminOperations();
      setFeedback({ type: 'ok', text: 'Buku baru berhasil ditambahkan ke katalog perpustakaan.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah buku.' });
    }
  };

  const handleAdminDeleteBook = async (id: string) => {
    try {
      await apiRequest(`/api/library/books/${id}`, { method: 'DELETE', token });
      await loadAdminOperations();
      setFeedback({ type: 'ok', text: 'Buku berhasil dihapus dari katalog.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus buku.' });
    }
  };

  // --- Module 2: Presensi Digital State ---
  const [attStatus, setAttStatus] = useState<'Hadir' | 'Izin' | 'Sakit'>('Hadir');
  const [attMethod, setAttMethod] = useState<'GPS Kampus' | 'Kode Kelas'>('Kode Kelas');
  const [classCode, setClassCode] = useState('USWAH-2026');
  const [attNote, setAttNote] = useState('');
  const [attLoading, setAttLoading] = useState(false);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttLoading(true);
    setFeedback(null);
    try {
      let lat: number | undefined;
      let lng: number | undefined;

      if (attMethod === 'GPS Kampus') {
        if (!navigator.geolocation) {
          throw new Error('Perangkat tidak mendukung GPS browser. Gunakan metode Kode Kelas.');
        }
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 8000,
          });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }

      await apiRequest('/api/attendance/checkin', {
        method: 'POST',
        token,
        body: { status: attStatus, method: attMethod, classCode, note: attNote, lat, lng },
      });
      setAttNote('');
      setFeedback({ type: 'ok', text: `Presensi ${attStatus} berhasil dicatat dan disinkronkan.` });
      await loadAttendance();
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal mencatat presensi. Coba metode Kode Kelas (USWAH-2026).',
      });
    } finally {
      setAttLoading(false);
    }
  };

  const exportAttendanceCsv = () => {
    const header = 'Tanggal,Waktu,Nama,Kelas,Status,Metode,Catatan\n';
    const rows = attendance
      .map(
        (r) =>
          `"${r.date}","${r.time}","${r.studentName}","${r.className}","${r.status}","${r.method}","${r.note || ''}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `presensi-${authUser.nisOrNip}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- Module 3: Manajemen Nilai State ---
  const [gradeSubject, setGradeSubject] = useState('Matematika Tingkat Lanjut');
  const [gradeStudentName, setGradeStudentName] = useState('Nadia Putri Pratama');
  const [assignmentScore, setAssignmentScore] = useState('90');
  const [midtermScore, setMidtermScore] = useState('88');
  const [finalExamScore, setFinalExamScore] = useState('92');
  const [competencyNote, setCompetencyNote] = useState('');
  const [gradeSaving, setGradeSaving] = useState(false);

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setGradeSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/grades', {
        method: 'POST',
        token,
        body: {
          subject: gradeSubject,
          studentName: gradeStudentName,
          assignmentScore: Number(assignmentScore),
          midtermScore: Number(midtermScore),
          finalExamScore: Number(finalExamScore),
          competencyNote,
        },
      });
      setCompetencyNote('');
      setFeedback({ type: 'ok', text: 'Nilai akademik berhasil disimpan & notifikasi real-time dikirim.' });
      await loadGrades();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan nilai.' });
    } finally {
      setGradeSaving(false);
    }
  };

  // --- Module 4: Perpustakaan State ---
  const [bookSearch, setBookSearch] = useState('');
  const [bookCategory, setBookCategory] = useState<'Semua' | LibraryBook['category']>('Semua');
  const filteredBooks = useMemo(() => {
    return books.filter((b) => {
      const catMatch = bookCategory === 'Semua' || b.category === bookCategory;
      const q = bookSearch.trim().toLowerCase();
      const textMatch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [books, bookCategory, bookSearch]);

  const handleBorrowBook = async (bookId: string) => {
    setFeedback(null);
    try {
      await apiRequest('/api/library/borrow', { method: 'POST', token, body: { bookId } });
      setFeedback({ type: 'ok', text: 'Peminjaman buku berhasil dicatat (durasi 14 hari).' });
      await loadLibrary();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal meminjam buku.' });
    }
  };

  const handleReturnBook = async (loanId: string) => {
    setFeedback(null);
    try {
      await apiRequest('/api/library/return', { method: 'POST', token, body: { loanId } });
      setFeedback({ type: 'ok', text: 'Buku berhasil dikembalikan ke stok perpustakaan.' });
      await loadLibrary();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mengembalikan buku.' });
    }
  };

  // --- Module 5: Bimbingan Konseling State ---
  const [counselorName, setCounselorName] = useState('Ayu Lestari, M.Pd. (Konselor Karir, PTN & PTKIN)');
  const [bkCategory, setBkCategory] = useState<CounselingRequest['category']>('Karir & PTN');
  const [bkDate, setBkDate] = useState('2026-12-05');
  const [bkSlot, setBkSlot] = useState('10:00 – 10:45 WIB');
  const [bkTopic, setBkTopic] = useState('');
  const [bkConfidential, setBkConfidential] = useState(true);
  const [bkSaving, setBkSaving] = useState(false);

  const handleBookCounseling = async (e: React.FormEvent) => {
    e.preventDefault();
    setBkSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/counseling/book', {
        method: 'POST',
        token,
        body: {
          counselorName,
          category: bkCategory,
          preferredDate: bkDate,
          preferredSlot: bkSlot,
          topic: bkTopic,
          isConfidential: bkConfidential,
        },
      });
      setBkTopic('');
      setFeedback({ type: 'ok', text: 'Jadwal Bimbingan Konseling berhasil diajukan.' });
      await loadCounseling();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mengajukan konseling.' });
    } finally {
      setBkSaving(false);
    }
  };

  const handleApproveCounseling = async (id: string, status: CounselingRequest['status']) => {
    try {
      await apiRequest(`/api/counseling/${id}/status`, {
        method: 'PATCH',
        token,
        body: { status, counselorNote: 'Jadwal telah dikonfirmasi oleh Guru BK.' },
      });
      await loadCounseling();
    } catch {
      // ignore
    }
  };

  // --- Module 6: Assessment State ---
  const [activeAssessment, setActiveAssessment] = useState<AssessmentDetail | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [assessmentResult, setAssessmentResult] = useState<AssessmentSubmissionResult | null>(null);
  const [submittingAssessment, setSubmittingAssessment] = useState(false);

  const handleStartAssessment = async (id: string) => {
    setFeedback(null);
    try {
      const data = await apiRequest<{
        assessment: AssessmentDetail;
        previousResult: AssessmentSubmissionResult | null;
      }>(`/api/assessments/${id}`, { token });
      setActiveAssessment(data.assessment);
      setAnswers({});
      setAssessmentResult(data.previousResult);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat asesmen.' });
    }
  };

  const handleSubmitAssessment = async () => {
    if (!activeAssessment) return;
    setSubmittingAssessment(true);
    setFeedback(null);
    try {
      const data = await apiRequest<{ result: AssessmentSubmissionResult }>(
        `/api/assessments/${activeAssessment.id}/submit`,
        { method: 'POST', token, body: { answers } }
      );
      setAssessmentResult(data.result);
      setFeedback({ type: 'ok', text: `Asesmen selesai! Skor Anda: ${data.result.score}/100.` });
      await loadAssessments();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mengirim jawaban.' });
    } finally {
      setSubmittingAssessment(false);
    }
  };

  // --- Module 7: Live Announcement (Teacher/Admin) ---
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceMessage, setAnnounceMessage] = useState('');
  const [sendingAnnounce, setSendingAnnounce] = useState(false);

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingAnnounce(true);
    setFeedback(null);
    try {
      await apiRequest('/api/notifications/announce', {
        method: 'POST',
        token,
        body: { title: announceTitle, message: announceMessage },
      });
      setAnnounceTitle('');
      setAnnounceMessage('');
      setFeedback({ type: 'ok', text: 'Notifikasi pengumuman disiarkan secara real-time.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyiarkan notifikasi.' });
    } finally {
      setSendingAnnounce(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="lg:col-span-3">
          <div
            className={`border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
          >
            <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
              <p className={`text-xs font-medium ${tokens.primaryText}`}>
                {authUser.role === 'admin'
                  ? 'Administrator Madrasah'
                  : authUser.role === 'teacher'
                    ? 'Guru & Pengampu'
                    : 'Akun Siswa Aktif'}
              </p>
              <p className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                {authUser.name}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                {authUser.nisOrNip} · {authUser.className}
              </p>
            </div>

            <nav className="mt-3 flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`flex min-h-[42px] shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? tokens.primaryBtn
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'notifikasi' && unreadCount > 0 && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          active ? 'text-white/90' : `${tokens.primaryText} font-semibold`
                        }`}
                      >
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Radio
                    className={`h-3.5 w-3.5 ${wsConnected ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}`}
                  />
                  <span>{wsConnected ? 'WebSocket Terhubung' : 'Menghubungkan ulang...'}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar Sesi</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <div className="space-y-6 lg:col-span-9">
          {feedback && (
            <div
              className={`border px-4 py-3 text-xs font-medium ${cardRadius} ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && dashboard && (
            <div className="space-y-6">
              <div
                className={`flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Portal Akademik {SCHOOL_NAME} / Ringkasan
                  </p>
                  <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                    Selamat datang, {dashboard.user.name}
                  </h1>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectTab('presensi')}
                    className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-semibold ${tokens.primaryBtn}`}
                  >
                    Catat Presensi Hari Ini
                  </button>
                  {authUser.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('tampilan')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span>Edit Tema & Wallpaper</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectTab('notifikasi')}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    Notifikasi ({unreadCount})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div
                  className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">Rata-rata Nilai</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                    {dashboard.stats.averageGrade.toFixed(1)}
                  </p>
                </div>
                <div
                  className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">Kehadiran</p>
                  <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${tokens.primaryText}`}>
                    {dashboard.stats.attendanceRate}%
                  </p>
                </div>
                <div
                  className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">Buku Dipinjam</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                    {dashboard.stats.activeLoans}
                  </p>
                </div>
                <div
                  className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">Asesmen Selesai</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                    {dashboard.stats.completedAssessments}
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div
                  className={`border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Tren Nilai Semester
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Perkembangan rata-rata evaluasi bulanan
                  </p>
                  <div className="mt-4">
                    <GradeTrendChart points={dashboard.gradeTrend} />
                  </div>
                </div>

                <div
                  className={`border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Jadwal Pelajaran Hari Ini
                  </h2>
                  <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {dashboard.todaySchedule.map((item) => (
                      <div key={item.time} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {item.subject}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.teacher} · {item.room}
                          </p>
                        </div>
                        <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                          {item.time}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRESENSI DIGITAL */}
          {activeTab === 'presensi' && (
            <div className="space-y-6">
              <div
                className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Presensi Digital Siswa
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Catat kehadiran harian menggunakan kode sesi kelas dari wali kelas atau verifikasi GPS area madrasah.
                </p>

                <form onSubmit={handleCheckIn} className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Status Kehadiran
                    </label>
                    <select
                      value={attStatus}
                      onChange={(e) => setAttStatus(e.target.value as 'Hadir' | 'Izin' | 'Sakit')}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="Hadir">Hadir</option>
                      <option value="Izin">Izin</option>
                      <option value="Sakit">Sakit</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Metode Verifikasi
                    </label>
                    <select
                      value={attMethod}
                      onChange={(e) => setAttMethod(e.target.value as 'GPS Kampus' | 'Kode Kelas')}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="Kode Kelas">Kode Sesi Kelas (USWAH-2026)</option>
                      <option value="GPS Kampus">Lokasi GPS Perangkat</option>
                    </select>
                  </div>

                  {attMethod === 'Kode Kelas' ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Kode Kelas Hari Ini
                      </label>
                      <input
                        type="text"
                        value={classCode}
                        onChange={(e) => setClassCode(e.target.value)}
                        placeholder="USWAH-2026"
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                      <MapPin className={`h-4 w-4 shrink-0 ${tokens.primaryText}`} />
                      <span>Browser akan meminta izin lokasi saat tombol kirim ditekan.</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Keterangan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={attNote}
                      onChange={(e) => setAttNote(e.target.value)}
                      placeholder="Contoh: Hadir apel pagi"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={attLoading}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-60 ${tokens.primaryBtn}`}
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>{attLoading ? 'Mencatat Presensi...' : 'Kirim Presensi Sekarang'}</span>
                    </button>
                  </div>
                </form>
              </div>

              <div
                className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Riwayat Presensi
                  </h3>
                  <button
                    type="button"
                    onClick={exportAttendanceCsv}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh CSV</span>
                  </button>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Tanggal</th>
                        <th className="py-2.5 pr-4 font-medium">Waktu</th>
                        <th className="py-2.5 pr-4 font-medium">Status</th>
                        <th className="py-2.5 pr-4 font-medium">Metode</th>
                        <th className="py-2.5 font-medium">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {attendance.map((row) => (
                        <tr key={row.id}>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-800 tabular-nums dark:text-slate-200">
                            {formatIndonesianDate(row.date)}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                            {row.time} WIB
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`text-xs font-semibold ${
                                row.status === 'Hadir'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : row.status === 'Izin'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-red-600'
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                            {row.method}
                          </td>
                          <td className="py-3 text-xs text-slate-500 dark:text-slate-400">
                            {row.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MANAJEMEN NILAI */}
          {activeTab === 'nilai' && (
            <div className="space-y-6">
              {(authUser.role === 'teacher' || authUser.role === 'admin') && (
                <form
                  onSubmit={handleSaveGrade}
                  className={`space-y-4 border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Input / Perbarui Nilai Siswa
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Nama Siswa
                      </label>
                      <input
                        type="text"
                        required
                        value={gradeStudentName}
                        onChange={(e) => setGradeStudentName(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Mata Pelajaran
                      </label>
                      <input
                        type="text"
                        required
                        value={gradeSubject}
                        onChange={(e) => setGradeSubject(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Nilai Tugas (30%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={assignmentScore}
                        onChange={(e) => setAssignmentScore(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Nilai UTS (35%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={midtermScore}
                        onChange={(e) => setMidtermScore(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Nilai UAS (35%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={finalExamScore}
                        onChange={(e) => setFinalExamScore(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Catatan Capaian Kompetensi
                    </label>
                    <input
                      type="text"
                      value={competencyNote}
                      onChange={(e) => setCompetencyNote(e.target.value)}
                      placeholder="Ringkasan capaian pembelajaran siswa"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={gradeSaving}
                    className={`min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold ${tokens.primaryBtn}`}
                  >
                    {gradeSaving ? 'Menyimpan...' : 'Simpan Nilai & Kirim Notifikasi'}
                  </button>
                </form>
              )}

              <div
                className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      Manajemen Nilai & Rapor Semester
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Semester Ganjil 2026/2027 · Kurikulum Merdeka Madrasah
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[38px] rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cetak Rapor
                  </button>
                </div>

                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Mata Pelajaran</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Tugas</th>
                        <th className="py-2.5 pr-3 text-right font-medium">UTS</th>
                        <th className="py-2.5 pr-3 text-right font-medium">UAS</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Akhir</th>
                        <th className="py-2.5 pr-4 font-medium">Predikat</th>
                        <th className="py-2.5 font-medium">Capaian Kompetensi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {grades.map((g) => (
                        <tr key={g.id}>
                          <td className="py-3.5 pr-4">
                            <p className="font-medium text-slate-900 dark:text-white">{g.subject}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{g.teacherName}</p>
                          </td>
                          <td className="py-3.5 pr-3 text-right font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                            {g.assignmentScore}
                          </td>
                          <td className="py-3.5 pr-3 text-right font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                            {g.midtermScore}
                          </td>
                          <td className="py-3.5 pr-3 text-right font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                            {g.finalExamScore}
                          </td>
                          <td className="py-3.5 pr-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                            {g.finalScore.toFixed(1)}
                          </td>
                          <td className={`py-3.5 pr-4 font-mono text-xs font-bold ${tokens.primaryText}`}>
                            {g.predicate}
                          </td>
                          <td className="py-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {g.competencyNote}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PORTAL PERPUSTAKAAN */}
          {activeTab === 'perpustakaan' && (
            <div className="space-y-6">
              <div
                className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      Portal Perpustakaan Digital
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      Cari koleksi buku cetak & e-book, periksa stok tersedia, dan pinjam secara mandiri.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={bookSearch}
                      onChange={(e) => setBookSearch(e.target.value)}
                      placeholder="Cari judul, penulis, ISBN..."
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  {(
                    ['Semua', 'Sains & Matematika', 'Teknologi', 'Sastra & Bahasa', 'Sejarah & Sosial'] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setBookCategory(cat)}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        bookCategory === cat
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  {filteredBooks.map((book) => (
                    <div
                      key={book.id}
                      className={`flex gap-4 border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 ${cardRadius}`}
                    >
                      {book.coverUrl ? (
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          referrerPolicy="no-referrer"
                          className="h-32 w-24 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                        />
                      ) : (
                        <div className="flex h-32 w-24 shrink-0 flex-col justify-between rounded-lg bg-slate-900 p-3 text-white">
                          <BookOpen className="h-4 w-4 text-emerald-400" />
                          <p className="line-clamp-3 text-[11px] font-semibold leading-tight">
                            {book.title}
                          </p>
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {book.category} · {book.format}
                          </p>
                          <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                            {book.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{book.author}</p>
                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {book.synopsis}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                            Tersedia {book.availableCopies}/{book.totalCopies}
                          </span>
                          <button
                            type="button"
                            disabled={book.availableCopies <= 0}
                            onClick={() => handleBorrowBook(book.id)}
                            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold disabled:bg-slate-300 dark:disabled:bg-slate-700 ${tokens.primaryBtn}`}
                          >
                            {book.availableCopies > 0 ? 'Pinjam Buku' : 'Stok Habis'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Daftar Peminjaman Aktif & Riwayat
                </h3>
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {loans.map((loan) => (
                    <div key={loan.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {loan.bookTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Peminjam: {loan.borrowerName} · Pinjam {formatIndonesianDate(loan.borrowedAt)} ·
                          Jatuh tempo <span className="font-mono">{formatIndonesianDate(loan.dueDate)}</span>
                        </p>
                      </div>
                      {loan.status === 'Dipinjam' ? (
                        <button
                          type="button"
                          onClick={() => handleReturnBook(loan.id)}
                          className="min-h-[36px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Kembalikan
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          Dikembalikan
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: BIMBINGAN KONSELING */}
          {activeTab === 'bk' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleBookCounseling}
                className={`space-y-4 border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div className={`flex items-center gap-2 text-xs font-semibold ${tokens.primaryText}`}>
                  <Lock className="h-4 w-4" />
                  <span>Layanan Konseling Terjamin Kerahasiaannya</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Ajukan Jadwal Bimbingan Konseling
                </h2>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pilih Guru Konselor (BK)
                  </label>
                  <select
                    value={counselorName}
                    onChange={(e) => setCounselorName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="Ayu Lestari, M.Pd. (Konselor Karir, PTN & PTKIN)">
                      Ayu Lestari, M.Pd. (Konselor Karir, PTN & PTKIN)
                    </option>
                    <option value="Drs. Hendra Wijaya (Konselor Akademik)">
                      Drs. Hendra Wijaya (Konselor Akademik)
                    </option>
                    <option value="Nadia Kusuma, S.Psi. (Konselor Psikososial)">
                      Nadia Kusuma, S.Psi. (Konselor Psikososial)
                    </option>
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Bidang Konseling
                    </label>
                    <select
                      value={bkCategory}
                      onChange={(e) => setBkCategory(e.target.value as CounselingRequest['category'])}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="Karir & PTN">Karir & PTN/PTKIN</option>
                      <option value="Akademik">Akademik</option>
                      <option value="Sosial & Pribadi">Sosial & Pribadi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Tanggal Pilihan
                    </label>
                    <input
                      type="date"
                      required
                      value={bkDate}
                      onChange={(e) => setBkDate(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sesi Waktu
                  </label>
                  <select
                    value={bkSlot}
                    onChange={(e) => setBkSlot(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="08:30 – 09:15 WIB">08:30 – 09:15 WIB</option>
                    <option value="10:00 – 10:45 WIB">10:00 – 10:45 WIB</option>
                    <option value="13:30 – 14:15 WIB">13:30 – 14:15 WIB</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Topik / Kebutuhan Konsultasi
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={bkTopic}
                    onChange={(e) => setBkTopic(e.target.value)}
                    placeholder="Tuliskan hal yang ingin dikonsultasikan..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={bkConfidential}
                    onChange={(e) => setBkConfidential(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                  />
                  <span>Sembunyikan nama dari ringkasan notifikasi publik (Sesi Privat)</span>
                </label>

                <button
                  type="submit"
                  disabled={bkSaving}
                  className={`min-h-[44px] w-full rounded-lg px-4 py-2.5 text-sm font-semibold ${tokens.primaryBtn}`}
                >
                  {bkSaving ? 'Mengirim Pengajuan...' : 'Ajukan Jadwal Konseling'}
                </button>
              </form>

              <div
                className={`border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Riwayat & Status Pengajuan BK
                </h3>
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {counseling.map((item) => (
                    <div key={item.id} className="py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.category} · {formatIndonesianDate(item.preferredDate)} ·{' '}
                            {item.preferredSlot}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                            {item.counselorName}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            item.status === 'Disetujui' || item.status === 'Selesai'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.topic}
                      </p>
                      {item.counselorNote && (
                        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                          Catatan Konselor: {item.counselorNote}
                        </p>
                      )}
                      {(authUser.role === 'teacher' || authUser.role === 'admin') &&
                        item.status === 'Menunggu Jadwal' && (
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleApproveCounseling(item.id, 'Disetujui')}
                              className={`rounded-md px-3 py-1.5 text-xs font-medium ${tokens.primaryBtn}`}
                            >
                              Setujui Jadwal
                            </button>
                          </div>
                        )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: PORTAL ASSESSMENT SISWA (TERINTEGRASI DENGAN PORTAL RESMI VERCEL) */}
          {activeTab === 'assessment' && (
            <div className="space-y-6">
              {(() => {
                const safeAssessmentUrl = isSafeHttpUrl(appearance.assessmentPortalUrl)
                  ? appearance.assessmentPortalUrl
                  : ASSESSMENT_PORTAL_URL;
                return (
                  <>
                    <div
                      className={`border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className={`text-xs font-semibold ${tokens.primaryText}`}>
                            Integrasi Portal Assessment Resmi · {SCHOOL_NAME}
                          </p>
                          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                            {appearance.menus.assessment.label}
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            Terhubung langsung ke sistem asesmen daring:{' '}
                            <span className="font-mono text-slate-800 dark:text-slate-200">
                              {safeAssessmentUrl}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={safeAssessmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${tokens.primaryBtn}`}
                          >
                            <span>Buka Portal Assessment</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setAssessmentViewMode('integrated')}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            assessmentViewMode === 'integrated'
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Portal Assessment Terintegrasi
                        </button>
                        <button
                          type="button"
                          onClick={() => setAssessmentViewMode('internal')}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            assessmentViewMode === 'internal'
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Simulasi & Latihan Diagnostik
                        </button>
                      </div>
                    </div>

                    {assessmentViewMode === 'integrated' ? (
                      <div
                        className={`overflow-hidden border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                      >
                        {appearance.assessmentIntegrationMode === 'embed' ? (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                              <span>Tampilan terintegrasi: {safeAssessmentUrl}</span>
                              <a
                                href={safeAssessmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 font-semibold hover:underline ${tokens.primaryText}`}
                              >
                                <span>Buka layar penuh jika tampilan tidak muncul</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                            <iframe
                              src={safeAssessmentUrl}
                              title={`Portal Assessment ${SCHOOL_NAME}`}
                              className="h-[72vh] min-h-[540px] w-full border-0 bg-white"
                              loading="lazy"
                              referrerPolicy="no-referrer-when-downgrade"
                              allow="clipboard-read; clipboard-write"
                            />
                          </>
                        ) : (
                          <div className="p-8 text-center">
                            <ClipboardCheck className={`mx-auto h-10 w-10 ${tokens.primaryText}`} />
                            <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
                              Akses Langsung Portal Assessment {SCHOOL_NAME}
                            </h3>
                            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-300">
                              Portal asesmen berjalan pada layanan khusus untuk performa ujian optimal di seluruh perangkat.
                            </p>
                            <a
                              href={safeAssessmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold ${tokens.primaryBtn}`}
                            >
                              <span>Masuk ke Portal Assessment</span>
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </div>
                        )}
                      </div>
                    ) : !activeAssessment ? (
                      <div
                        className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                      >
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                          Simulasi & Latihan Diagnostik Internal
                        </h3>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          Kunci jawaban diamankan di server. Skor akhir dan pembahasan muncul otomatis setelah pengiriman jawaban.
                        </p>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    {assessments.map((asm) => (
                      <div
                        key={asm.id}
                        className={`flex flex-col justify-between border border-slate-200 p-5 dark:border-slate-800 ${cardRadius}`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className={`font-semibold ${tokens.primaryText}`}>
                              {asm.subject} · {asm.gradeLevel}
                            </span>
                            <span className="font-mono tabular-nums">
                              {asm.questionCount} soal · {asm.durationMinutes} mnt
                            </span>
                          </div>
                          <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                            {asm.title}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Batas pengerjaan: {formatIndonesianDate(asm.dueDate)}
                          </p>
                        </div>

                        <div className="mt-5 flex items-center justify-between gap-3">
                          {asm.status === 'Selesai' && asm.lastScore !== undefined ? (
                            <span className={`font-mono text-sm font-semibold tabular-nums ${tokens.primaryText}`}>
                              Skor: {asm.lastScore}/100
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                              <CalendarClock className="h-3.5 w-3.5" />
                              Siap dikerjakan
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartAssessment(asm.id)}
                            className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-800"
                          >
                            {asm.status === 'Selesai' ? 'Lihat Pembahasan / Ulangi' : 'Mulai Assessment'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <div>
                      <p className={`text-xs font-medium ${tokens.primaryText}`}>
                        {activeAssessment.subject} · {activeAssessment.gradeLevel}
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                        {activeAssessment.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveAssessment(null);
                        setAssessmentResult(null);
                      }}
                      className="min-h-[38px] rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      Kembali ke Daftar
                    </button>
                  </div>

                  {assessmentResult ? (
                    <div className="mt-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950/50">
                        <div>
                          <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                            Hasil Penilaian Otomatis
                          </p>
                          <p className="mt-1 font-mono text-3xl font-bold text-emerald-950 tabular-nums dark:text-white">
                            {assessmentResult.score} / 100
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-emerald-900 dark:text-emerald-200">
                            Jawaban Benar: {assessmentResult.correctCount} dari{' '}
                            {assessmentResult.totalQuestions} soal
                          </p>
                          <button
                            type="button"
                            onClick={() => setAssessmentResult(null)}
                            className={`mt-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${tokens.primaryBtn}`}
                          >
                            Kerjakan Ulang
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {assessmentResult.review.map((rev, index) => (
                          <div
                            key={rev.questionId}
                            className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                          >
                            <div className="flex items-start gap-2.5">
                              {rev.isCorrect ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                              )}
                              <div>
                                <p className="text-sm font-medium text-slate-900 dark:text-white">
                                  {index + 1}. {rev.prompt}
                                </p>
                                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                  Pembahasan: {rev.explanation}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 space-y-6">
                      {activeAssessment.questions.map((q, idx) => (
                        <div key={q.id} className="rounded-xl border border-slate-200 p-5 dark:border-slate-800">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {idx + 1}. {q.prompt}
                          </p>
                          <div className="mt-3 space-y-2">
                            {q.options.map((opt, optIdx) => {
                              const selected = answers[q.id] === optIdx;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                  className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg border px-4 py-2 text-left text-sm transition-colors ${
                                    selected
                                      ? 'border-emerald-700 bg-emerald-50 font-medium text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                                  }`}
                                >
                                  <span className="font-mono text-xs text-slate-500">
                                    {String.fromCharCode(65 + optIdx)}.
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        disabled={submittingAssessment}
                        onClick={handleSubmitAssessment}
                        className={`min-h-[44px] rounded-lg px-6 py-2.5 text-sm font-semibold disabled:opacity-60 ${tokens.primaryBtn}`}
                      >
                        {submittingAssessment ? 'Menilai Jawaban...' : 'Kirim Jawaban Assessment'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </div>
    )}

          {/* TAB 7: NOTIFIKASI REAL-TIME */}
          {activeTab === 'notifikasi' && (
            <div className="space-y-6">
              {(authUser.role === 'teacher' || authUser.role === 'admin') && (
                <form
                  onSubmit={handleSendAnnouncement}
                  className={`space-y-4 border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Siarkan Pengumuman Real-Time (WebSocket)
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={announceTitle}
                      onChange={(e) => setAnnounceTitle(e.target.value)}
                      placeholder="Judul pengumuman singkat"
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <input
                      type="text"
                      required
                      value={announceMessage}
                      onChange={(e) => setAnnounceMessage(e.target.value)}
                      placeholder="Isi pesan untuk seluruh perangkat terhubung"
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingAnnounce}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${tokens.primaryBtn}`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{sendingAnnounce ? 'Mengirim...' : 'Siarkan Sekarang'}</span>
                  </button>
                </form>
              )}

              <div
                className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      Pusat Notifikasi Real-Time
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Seluruh aktivitas PPDB, presensi, nilai, perpustakaan, BK, asesmen, dan pembaruan tema muncul seketika melalui WebSocket.
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Tandai Semua Terbaca</span>
                    </button>
                  )}
                </div>

                <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">Belum ada notifikasi aktivitas.</p>
                  ) : (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        className={`py-4 ${
                          notif.read
                            ? 'opacity-80'
                            : '-mx-3 rounded-lg bg-emerald-50/50 px-3 dark:bg-emerald-950/30'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className={`font-semibold ${tokens.primaryText}`}>
                            {notif.category} · {notif.actor}
                          </span>
                          <span className="font-mono tabular-nums">{formatTimeAgo(notif.timestamp)}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                          {notif.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {notif.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 8 (ADMIN ONLY): PUSAT KONTROL ADMIN LENGKAP */}
          {activeTab === 'tampilan' && authUser.role === 'admin' && (
            <div className="space-y-6">
              {/* Sub-tab Switcher */}
              <div
                className={`border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <p className={`text-xs font-semibold ${tokens.primaryText}`}>Pusat Kendali Penuh Administrator</p>
                    <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                      Pengaturan Situs, Beranda, Tema, Menu & Data Sekolah
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      Admin mengontrol seluruh tampilan beranda, tema, wallpaper, running text, visibilitas & nama menu, integrasi portal asesmen, serta data PPDB, berita, dan perpustakaan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetAppearance}
                    disabled={savingAppearance}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Bawaan</span>
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'tema', label: 'Tema, Wallpaper & Running Text', icon: Palette },
                      { id: 'beranda', label: 'Edit Beranda', icon: Home },
                      { id: 'profil', label: 'Edit Profil', icon: Building2 },
                      { id: 'testimoni', label: 'Testimoni & Alumni', icon: MessageSquareQuote },
                      { id: 'menu', label: 'Kontrol Menu', icon: SlidersHorizontal },
                      { id: 'data', label: 'PPDB, Berita & Buku', icon: BookOpen },
                    ] as const
                  ).map((sub) => {
                    const Icon = sub.icon;
                    const active = adminSubTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setAdminSubTab(sub.id)}
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? tokens.primaryBtn
                            : 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {adminSubTab !== 'data' ? (
                <form
                  onSubmit={handleSaveAppearance}
                  className={`space-y-8 border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                >
                  {adminSubTab === 'tema' && (
                    <>
                      {/* 1. Theme Color & Mode */}
                      <div className="space-y-4">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          1. Tema Warna & Mode Tampilan
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {(
                            [
                              { id: 'zamrud', label: 'Zamrud Madrasah', swatch: 'bg-emerald-700', mode: 'light' },
                              { id: 'biru', label: 'Biru Akademik', swatch: 'bg-blue-700', mode: 'light' },
                              { id: 'emas', label: 'Emas Klasik', swatch: 'bg-amber-700', mode: 'light' },
                              { id: 'gelap', label: 'Mode Gelap Elegan', swatch: 'bg-slate-900', mode: 'dark' },
                            ] as const
                          ).map((item) => {
                            const active = draftAppearance.themeId === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    themeId: item.id,
                                    colorMode: item.mode,
                                  }))
                                }
                                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                                  active
                                    ? 'border-emerald-700 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/50'
                                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                                }`}
                              >
                                <span className={`h-6 w-6 shrink-0 rounded-md ${item.swatch}`} />
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {item.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 pt-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            Mode Latar:
                          </span>
                          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  colorMode: 'light',
                                  themeId: prev.themeId === 'gelap' ? 'zamrud' : prev.themeId,
                                }))
                              }
                              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                                draftAppearance.colorMode === 'light'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Terang (Light)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftAppearance((prev) => ({ ...prev, colorMode: 'dark' }))
                              }
                              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                                draftAppearance.colorMode === 'dark'
                                  ? 'bg-slate-900 text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Gelap (Dark)
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 2. Wallpaper */}
                      <div className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          2. Wallpaper & Latar Belakang Situs
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                          {(
                            [
                              { id: 'clean', label: 'Polos Bersih' },
                              { id: 'islamic-grid', label: 'Pola Geometris Halus' },
                              { id: 'emerald-mist', label: 'Gradasi Zamrud' },
                              { id: 'campus-photo', label: 'Foto Kampus' },
                              { id: 'custom-url', label: 'URL Kustom' },
                            ] as const
                          ).map((wp) => {
                            const active = draftAppearance.wallpaperPreset === wp.id;
                            return (
                              <button
                                key={wp.id}
                                type="button"
                                onClick={() =>
                                  setDraftAppearance((prev) => ({ ...prev, wallpaperPreset: wp.id }))
                                }
                                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-white'
                                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                              >
                                {wp.label}
                              </button>
                            );
                          })}
                        </div>

                        {draftAppearance.wallpaperPreset === 'custom-url' && (
                          <ImagePickerField
                            label="Gambar Wallpaper Kustom (URL atau Upload dari Perangkat)"
                            value={draftAppearance.customWallpaperUrl}
                            onChange={(nextUrl) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                customWallpaperUrl: nextUrl,
                              }))
                            }
                            token={token}
                            placeholder="https://example.com/wallpaper-madrasah.jpg"
                          />
                        )}

                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <label className="font-medium text-slate-700 dark:text-slate-300">
                              Intensitas / Opasitas Wallpaper
                            </label>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                              {draftAppearance.wallpaperOpacity}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={90}
                            step={5}
                            value={draftAppearance.wallpaperOpacity}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                wallpaperOpacity: Number(e.target.value),
                              }))
                            }
                            className="mt-2 w-full accent-emerald-700"
                          />
                        </div>
                      </div>

                      {/* 3. Running Text (Strict Verbatim) & Sudut Kartu */}
                      <div className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          3. Running Text & Gaya Kartu
                        </h3>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Isi Running Text (Ditampilkan persis sesuai teks yang Anda ketik)
                          </label>
                          <input
                            type="text"
                            maxLength={300}
                            value={draftAppearance.runningText}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({ ...prev, runningText: e.target.value }))
                            }
                            placeholder="Selamat Datang Di Website Resmi MAS Uswatun Hasanah"
                            className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Pratinjau persis: <span className="font-medium text-slate-800 dark:text-slate-200">{draftAppearance.runningText || '(Kosong)'}</span>
                          </p>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Kecepatan Running Text
                            </label>
                            <select
                              value={draftAppearance.runningSpeed}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  runningSpeed: e.target.value as SiteAppearanceSettings['runningSpeed'],
                                }))
                              }
                              className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                              <option value="slow">Pelan</option>
                              <option value="normal">Normal</option>
                              <option value="fast">Cepat</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Gaya Sudut Kartu
                            </label>
                            <select
                              value={draftAppearance.borderRadius}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  borderRadius: e.target.value as SiteAppearanceSettings['borderRadius'],
                                }))
                              }
                              className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                              <option value="sharp">Tegas (Minimal)</option>
                              <option value="balanced">Seimbang (Standar)</option>
                              <option value="soft">Lembut (Melengkung)</option>
                            </select>
                          </div>
                        </div>

                        <label className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={draftAppearance.showRunningText}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                showRunningText: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                          />
                          <span>Tampilkan Running Text di bagian atas website</span>
                        </label>
                      </div>
                    </>
                  )}

                  {adminSubTab === 'beranda' && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          1. Edit Logo, Foto Hero & Konten Utama Beranda
                        </h3>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <ImagePickerField
                            label="Logo Madrasah (Header, Beranda, Profil & Footer)"
                            value={draftAppearance.schoolLogoUrl}
                            onChange={(nextUrl) =>
                              setDraftAppearance((prev) => ({ ...prev, schoolLogoUrl: nextUrl }))
                            }
                            token={token}
                          />
                          <ImagePickerField
                            label="Foto Utama Hero Beranda"
                            value={draftAppearance.heroImageUrl}
                            onChange={(nextUrl) =>
                              setDraftAppearance((prev) => ({ ...prev, heroImageUrl: nextUrl }))
                            }
                            token={token}
                          />
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Tagline Atas Hero
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.heroTagline}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({ ...prev, heroTagline: e.target.value }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Utama Beranda
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.heroTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({ ...prev, heroTitle: e.target.value }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Deskripsi Hero Beranda
                            </label>
                            <textarea
                              rows={2}
                              value={draftAppearance.heroDescription}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  heroDescription: e.target.value,
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Teks Tombol Utama (PPDB)
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.heroPrimaryCta}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({ ...prev, heroPrimaryCta: e.target.value }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Teks Tombol Kedua (Portal)
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.heroSecondaryCta}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  heroSecondaryCta: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          2. Statistik Keunggulan & Akreditasi Beranda (4 Kolom)
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Ubah angka statistik, predikat akreditasi (misalnya Akreditasi A / BAN-SM), dan keterangan di strip bawah hero.
                        </p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          {draftAppearance.proofStats.map((stat, idx) => (
                            <div
                              key={idx}
                              className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                            >
                              <input
                                type="text"
                                value={stat.value}
                                onChange={(e) =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    proofStats: prev.proofStats.map((s, i) =>
                                      i === idx ? { ...s, value: e.target.value } : s
                                    ),
                                  }))
                                }
                                placeholder="Angka / Akreditasi"
                                className="min-h-[38px] rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                              <input
                                type="text"
                                value={stat.label}
                                onChange={(e) =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    proofStats: prev.proofStats.map((s, i) =>
                                      i === idx ? { ...s, label: e.target.value } : s
                                    ),
                                  }))
                                }
                                placeholder="Keterangan"
                                className="min-h-[38px] rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          3. Seksi Modul, Berita, Banner Keamanan & Kontak
                        </h3>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Seksi Modul Layanan
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.modulesSectionTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  modulesSectionTitle: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Subjudul Seksi Modul Layanan
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.modulesSectionSubtitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  modulesSectionSubtitle: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Seksi Berita Terbaru
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.newsSectionTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  newsSectionTitle: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Subjudul Seksi Berita Terbaru
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.newsSectionSubtitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  newsSectionSubtitle: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Label Atas Banner Keamanan
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.assuranceBadge}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  assuranceBadge: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Teks Tombol Banner Keamanan
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.assuranceCtaLabel}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  assuranceCtaLabel: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Banner Keamanan
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.assuranceTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  assuranceTitle: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Email Kontak Madrasah (Profil & Footer)
                            </label>
                            <input
                              type="email"
                              value={draftAppearance.contactEmail}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({ ...prev, contactEmail: e.target.value }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Deskripsi Banner Keamanan
                            </label>
                            <textarea
                              rows={2}
                              value={draftAppearance.assuranceDescription}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  assuranceDescription: e.target.value,
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {(
                            [
                              { key: 'showHeroImage', label: 'Foto Hero Beranda' },
                              { key: 'showProofStrip', label: 'Strip 4 Statistik & Akreditasi' },
                              { key: 'showModulesSection', label: 'Grid Modul Layanan' },
                              { key: 'showNewsSection', label: 'Seksi Berita Terbaru' },
                              { key: 'showTestimonialsSection', label: 'Carousel Testimoni & Alumni' },
                              { key: 'showAssuranceBanner', label: 'Banner Keamanan Perangkat' },
                              { key: 'ppdbOpen', label: 'Buka Pendaftaran PPDB Online' },
                            ] as const
                          ).map((toggle) => (
                            <label
                              key={toggle.key}
                              className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300"
                            >
                              <input
                                type="checkbox"
                                checked={draftAppearance[toggle.key]}
                                onChange={(e) =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    [toggle.key]: e.target.checked,
                                  }))
                                }
                                className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                              />
                              <span>{toggle.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          4. Integrasi Portal Assessment Siswa
                        </h3>
                        <div className="mt-3 grid gap-4 sm:grid-cols-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Alamat URL Portal Assessment
                            </label>
                            <input
                              type="url"
                              required
                              value={draftAppearance.assessmentPortalUrl}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  assessmentPortalUrl: e.target.value,
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Mode Tampilan
                            </label>
                            <select
                              value={draftAppearance.assessmentIntegrationMode}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  assessmentIntegrationMode: e.target.value as 'embed' | 'external',
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                              <option value="embed">Terintegrasi di Dalam Web + Link</option>
                              <option value="external">Kartu Akses Tab Baru</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {adminSubTab === 'profil' && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          1. Header Halaman Profil Madrasah
                        </h3>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Tagline Atas Profil
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.tagline}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, tagline: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Madrasah di Profil
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.schoolTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, schoolTitle: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Deskripsi Pengantar Profil
                            </label>
                            <textarea
                              rows={2}
                              value={draftAppearance.profile.introDescription}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, introDescription: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            2. Sambutan Kepala Madrasah & Akreditasi Profil
                          </h3>
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={draftAppearance.profile.showPrincipalSection}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, showPrincipalSection: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                            />
                            <span>Tampilkan bagian sambutan</span>
                          </label>
                        </div>

                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Label Jabatan / Bagian
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.principalSectionLabel}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, principalSectionLabel: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Nama Kepala Madrasah
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.principalName}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, principalName: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <ImagePickerField
                              label="Foto Kepala Madrasah"
                              value={draftAppearance.profile.principalPhotoUrl}
                              onChange={(nextUrl) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, principalPhotoUrl: nextUrl },
                                }))
                              }
                              token={token}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Teks Sambutan Kepala Madrasah
                            </label>
                            <textarea
                              rows={3}
                              value={draftAppearance.profile.principalQuote}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, principalQuote: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Wilayah
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.regionLabel}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, regionLabel: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Status & Akreditasi
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.accreditationLabel}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, accreditationLabel: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            3. Visi & Misi Madrasah
                          </h3>
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={draftAppearance.profile.showVisionMission}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, showVisionMission: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                            />
                            <span>Tampilkan Visi & Misi</span>
                          </label>
                        </div>

                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Kartu Visi
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.visionTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, visionTitle: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Kartu Misi
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.missionTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, missionTitle: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Isi Visi Madrasah
                            </label>
                            <textarea
                              rows={2}
                              value={draftAppearance.profile.visionText}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, visionText: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div className="space-y-2 sm:col-span-2">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                Daftar Poin Misi
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    profile: {
                                      ...prev.profile,
                                      missions: [
                                        ...prev.profile.missions,
                                        `0${prev.profile.missions.length + 1}. Poin misi baru`,
                                      ],
                                    },
                                  }))
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Tambah Misi</span>
                              </button>
                            </div>
                            {draftAppearance.profile.missions.map((mission, idx) => (
                              <div key={idx} className="flex gap-2">
                                <input
                                  type="text"
                                  value={mission}
                                  onChange={(e) =>
                                    setDraftAppearance((prev) => ({
                                      ...prev,
                                      profile: {
                                        ...prev.profile,
                                        missions: prev.profile.missions.map((m, i) =>
                                          i === idx ? e.target.value : m
                                        ),
                                      },
                                    }))
                                  }
                                  className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                                {draftAppearance.profile.missions.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftAppearance((prev) => ({
                                        ...prev,
                                        profile: {
                                          ...prev.profile,
                                          missions: prev.profile.missions.filter((_, i) => i !== idx),
                                        },
                                      }))
                                    }
                                    aria-label="Hapus misi"
                                    className="rounded-lg border border-red-200 px-2.5 text-xs text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            4. Peta Lokasi Kampus
                          </h3>
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={draftAppearance.profile.showMapSection}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, showMapSection: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                            />
                            <span>Tampilkan Peta Google Maps di Profil</span>
                          </label>
                        </div>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Judul Seksi Peta
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.mapTitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, mapTitle: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                              Alamat / Subjudul Peta
                            </label>
                            <input
                              type="text"
                              value={draftAppearance.profile.mapSubtitle}
                              onChange={(e) =>
                                setDraftAppearance((prev) => ({
                                  ...prev,
                                  profile: { ...prev.profile, mapSubtitle: e.target.value },
                                }))
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {adminSubTab === 'testimoni' && (
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Kelola Testimoni & Alumni (Carousel Foto Bergerak)
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Tambah, ubah foto, nama, angkatan, atau teks testimoni alumni & wali murid yang tampil di Beranda dan halaman Testimoni.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftAppearance((prev) => ({
                              ...prev,
                              testimonials: [
                                ...prev.testimonials,
                                {
                                  id: `testi-${Date.now()}`,
                                  name: 'Nama Alumni / Wali Murid',
                                  roleOrBatch: 'Alumni Angkatan 2025',
                                  quote: 'Tuliskan kesan dan pesan selama menempuh pendidikan di MAS Uswatun Hasanah.',
                                  photoUrl: '/src/assets/images/avatar_principal_portrait_1796032732611.jpg',
                                },
                              ],
                            }))
                          }
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${tokens.primaryBtn}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Tambah Testimoni</span>
                        </button>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Judul Seksi Testimoni
                          </label>
                          <input
                            type="text"
                            value={draftAppearance.testimonialsSectionTitle}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                testimonialsSectionTitle: e.target.value,
                              }))
                            }
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Subjudul Seksi Testimoni
                          </label>
                          <input
                            type="text"
                            value={draftAppearance.testimonialsSectionSubtitle}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                testimonialsSectionSubtitle: e.target.value,
                              }))
                            }
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>
                        <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={draftAppearance.showTestimonialsSection}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                showTestimonialsSection: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                          />
                          <span>Tampilkan Carousel Testimoni di Beranda</span>
                        </label>
                        <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-800 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={draftAppearance.testimonialsAutoScroll}
                            onChange={(e) =>
                              setDraftAppearance((prev) => ({
                                ...prev,
                                testimonialsAutoScroll: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                          />
                          <span>Aktifkan Gerakan Carousel Otomatis</span>
                        </label>
                      </div>

                      <div className="space-y-4">
                        {draftAppearance.testimonials.map((item, idx) => (
                          <div
                            key={item.id}
                            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                Testimoni #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    testimonials: prev.testimonials.filter((t) => t.id !== item.id),
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Nama Lengkap
                                </label>
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(e) =>
                                    setDraftAppearance((prev) => ({
                                      ...prev,
                                      testimonials: prev.testimonials.map((t) =>
                                        t.id === item.id ? { ...t, name: e.target.value } : t
                                      ),
                                    }))
                                  }
                                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Angkatan / Peran
                                </label>
                                <input
                                  type="text"
                                  value={item.roleOrBatch}
                                  onChange={(e) =>
                                    setDraftAppearance((prev) => ({
                                      ...prev,
                                      testimonials: prev.testimonials.map((t) =>
                                        t.id === item.id ? { ...t, roleOrBatch: e.target.value } : t
                                      ),
                                    }))
                                  }
                                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <ImagePickerField
                                  label="Foto Alumni / Pemberi Testimoni"
                                  value={item.photoUrl}
                                  onChange={(nextUrl) =>
                                    setDraftAppearance((prev) => ({
                                      ...prev,
                                      testimonials: prev.testimonials.map((t) =>
                                        t.id === item.id ? { ...t, photoUrl: nextUrl } : t
                                      ),
                                    }))
                                  }
                                  token={token}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Teks Testimoni
                                </label>
                                <textarea
                                  rows={2}
                                  value={item.quote}
                                  onChange={(e) =>
                                    setDraftAppearance((prev) => ({
                                      ...prev,
                                      testimonials: prev.testimonials.map((t) =>
                                        t.id === item.id ? { ...t, quote: e.target.value } : t
                                      ),
                                    }))
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {adminSubTab === 'menu' && (
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Kontrol Visibilitas & Nama Menu / Fitur Website
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Admin dapat mengaktifkan, menyembunyikan, atau mengganti label setiap menu publik dan modul portal akademik secara real-time.
                        </p>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        {(
                          [
                            { key: 'profil', group: 'Menu Publik' },
                            { key: 'ppdb', group: 'Menu Publik' },
                            { key: 'berita', group: 'Menu Publik' },
                            { key: 'testimoni', group: 'Menu Publik' },
                            { key: 'presensi', group: 'Portal Akademik' },
                            { key: 'nilai', group: 'Portal Akademik' },
                            { key: 'perpustakaan', group: 'Portal Akademik' },
                            { key: 'bk', group: 'Portal Akademik' },
                            { key: 'assessment', group: 'Portal Akademik' },
                            { key: 'notifikasi', group: 'Portal Akademik' },
                          ] as const
                        ).map((item) => {
                          const cfg = draftAppearance.menus[item.key];
                          return (
                            <div
                              key={item.key}
                              className="flex flex-col gap-2.5 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                  {item.group}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftAppearance((prev) => ({
                                      ...prev,
                                      menus: {
                                        ...prev.menus,
                                        [item.key]: { ...cfg, visible: !cfg.visible },
                                      },
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
                                    cfg.visible
                                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                  }`}
                                >
                                  {cfg.visible ? (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      <span>Aktif</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      <span>Disembunyikan</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <input
                                type="text"
                                maxLength={36}
                                value={cfg.label}
                                onChange={(e) =>
                                  setDraftAppearance((prev) => ({
                                    ...prev,
                                    menus: {
                                      ...prev.menus,
                                      [item.key]: { ...cfg, label: e.target.value },
                                    },
                                  }))
                                }
                                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Terakhir diperbarui: {formatTimeAgo(appearance.updatedAt)} oleh {appearance.updatedBy}
                    </p>
                    <button
                      type="submit"
                      disabled={savingAppearance}
                      className={`min-h-[44px] rounded-lg px-6 py-2.5 text-sm font-semibold disabled:opacity-60 ${tokens.primaryBtn}`}
                    >
                      {savingAppearance ? 'Menyimpan...' : 'Simpan & Terapkan Semua Perubahan'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-6">
                  {/* Akses Cepat Modul Akademik untuk Admin */}
                  <div
                    className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                  >
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Akses Kendali Modul Akademik
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectTab('nilai')}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Input & Kelola Nilai
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTab('presensi')}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Rekap Presensi Digital
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTab('bk')}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Persetujuan Konseling BK
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTab('notifikasi')}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Siarkan Pengumuman Live
                      </button>
                    </div>
                  </div>

                  {/* Manajemen Pendaftar PPDB */}
                  <div
                    className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                  >
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Verifikasi & Status Pendaftar PPDB ({adminPpdbList.length})
                    </h3>
                    <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                      {adminPpdbList.map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {app.fullName}{' '}
                              <span className="font-mono text-slate-500">({app.registrationCode})</span>
                            </p>
                            <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                              {app.originSchool} · {app.pathway} · {app.majorChoice} · Rata-rata:{' '}
                              {app.averageScore}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-semibold ${tokens.primaryText}`}>{app.status}</span>
                            <button
                              type="button"
                              onClick={() => handleAdminVerifyPpdb(app.id, 'Terverifikasi')}
                              className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                            >
                              Verifikasi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdminVerifyPpdb(app.id, 'Diterima')}
                              className={`rounded px-2.5 py-1 font-medium ${tokens.primaryBtn}`}
                            >
                              Terima
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Manajemen Berita & Agenda */}
                  <div
                    className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                  >
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Kelola Berita & Pengumuman ({adminNewsList.length})
                    </h3>
                    <form onSubmit={handleAdminCreateNews} className="mt-4 grid gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={newNewsTitle}
                        onChange={(e) => setNewNewsTitle(e.target.value)}
                        placeholder="Judul berita baru"
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 sm:col-span-2 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <select
                        value={newNewsCategory}
                        onChange={(e) => setNewNewsCategory(e.target.value as NewsItem['category'])}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        <option value="Pengumuman">Pengumuman</option>
                        <option value="Akademik">Akademik</option>
                        <option value="Prestasi">Prestasi</option>
                        <option value="Kegiatan">Kegiatan</option>
                      </select>
                      <textarea
                        rows={2}
                        required
                        value={newNewsContent}
                        onChange={(e) => setNewNewsContent(e.target.value)}
                        placeholder="Isi ringkas / lengkap berita..."
                        className="rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 sm:col-span-3 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <div>
                        <button
                          type="submit"
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold ${tokens.primaryBtn}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Terbitkan Berita</span>
                        </button>
                      </div>
                    </form>

                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                      {adminNewsList.map((n) => (
                        <div key={n.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                            <p className="text-slate-500 dark:text-slate-400">
                              {n.category} · {formatIndonesianDate(n.date)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAdminDeleteNews(n.id)}
                            className="inline-flex items-center gap-1 text-red-600 hover:underline dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Manajemen Katalog Perpustakaan */}
                  <div
                    className={`border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 ${cardRadius}`}
                  >
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Kelola Katalog Perpustakaan ({books.length} Judul)
                    </h3>
                    <form onSubmit={handleAdminAddBook} className="mt-4 grid gap-3 sm:grid-cols-4">
                      <input
                        type="text"
                        required
                        value={newBookTitle}
                        onChange={(e) => setNewBookTitle(e.target.value)}
                        placeholder="Judul buku"
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <input
                        type="text"
                        required
                        value={newBookAuthor}
                        onChange={(e) => setNewBookAuthor(e.target.value)}
                        placeholder="Penulis"
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <select
                        value={newBookCategory}
                        onChange={(e) => setNewBookCategory(e.target.value as LibraryBook['category'])}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        <option value="Sains & Matematika">Sains & Matematika</option>
                        <option value="Sastra & Bahasa">Sastra & Bahasa</option>
                        <option value="Sejarah & Sosial">Sejarah & Sosial</option>
                        <option value="Teknologi">Teknologi</option>
                      </select>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={newBookCopies}
                          onChange={(e) => setNewBookCopies(e.target.value)}
                          className="min-h-[38px] w-16 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                        />
                        <button
                          type="submit"
                          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg px-3 text-xs font-semibold ${tokens.primaryBtn}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Tambah</span>
                        </button>
                      </div>
                    </form>

                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                      {books.map((b) => (
                        <div key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{b.title}</p>
                            <p className="text-slate-500 dark:text-slate-400">
                              {b.author} · {b.category} · Stok {b.availableCopies}/{b.totalCopies}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAdminDeleteBook(b.id)}
                            className="inline-flex items-center gap-1 text-red-600 hover:underline dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
