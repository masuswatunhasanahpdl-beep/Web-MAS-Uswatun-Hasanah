import { createElement } from 'react';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ActivityScheduleItem,
  AttendanceRecord,
  BkDiagnosticSubmission,
  BkMenteeRecord,
  BkPersonalitySubmission,
  ExtracurricularItem,
  GradeRecord,
  MonitoringStudentSummary,
  StudentDirectoryRecord,
  TeacherDirectoryRecord,
} from '../types/school.ts';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Access token stored strictly in JS memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onAuthSuccess?: (user: User, accessToken: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal memperoleh token akses Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function getCurrentGoogleUser(): User | null {
  return auth.currentUser;
}

export async function logoutGoogle(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export function GoogleSignInButton({
  onClick,
  disabled,
  label = 'Sign in with Google',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return createElement(
    'button',
    {
      type: 'button',
      onClick,
      disabled,
      className:
        'inline-flex min-h-[40px] items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
    },
    createElement(
      'svg',
      {
        version: '1.1',
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: '0 0 48 48',
        className: 'h-4 w-4 shrink-0',
        'aria-hidden': 'true',
      },
      createElement('path', {
        fill: '#EA4335',
        d: 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z',
      }),
      createElement('path', {
        fill: '#4285F4',
        d: 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z',
      }),
      createElement('path', {
        fill: '#FBBC05',
        d: 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z',
      }),
      createElement('path', {
        fill: '#34A853',
        d: 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z',
      })
    ),
    createElement('span', null, label)
  );
}

interface DriveFileResult {
  id: string;
  name: string;
  webViewLink?: string;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveJsonFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('Sesi akses Google Drive berakhir. Silakan klik Sign in with Google kembali.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data?.error?.message || `Permintaan Google Drive gagal (${res.status}).`);
  }
  return data;
}

export async function findOrCreateDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<DriveFileResult> {
  const qParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${escapeDriveQuery(folderName)}'`,
    `trashed = false`,
  ];
  if (parentId) {
    qParts.push(`'${escapeDriveQuery(parentId)}' in parents`);
  }
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(' and ')
  )}&fields=files(id,name,webViewLink)&pageSize=5`;
  const existing = await driveJsonFetch<{ files?: DriveFileResult[] }>(searchUrl, accessToken);
  if (existing.files && existing.files.length > 0) {
    return existing.files[0];
  }

  return driveJsonFetch<DriveFileResult>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
}

export async function uploadBlobToDrive(
  accessToken: string,
  opts: {
    name: string;
    mimeType: string;
    content: Blob | string;
    parentId?: string;
  }
): Promise<DriveFileResult> {
  const metadata = {
    name: opts.name,
    mimeType: opts.mimeType,
    ...(opts.parentId ? { parents: [opts.parentId] } : {}),
  };

  const formData = new FormData();
  formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  const fileBlob =
    opts.content instanceof Blob
      ? opts.content
      : new Blob([opts.content], { type: opts.mimeType });
  formData.append('file', fileBlob, opts.name);

  return driveJsonFetch<DriveFileResult>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      body: formData,
    }
  );
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    throw new Error('Format data foto selfie tidak valid.');
  }
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function safeFileNamePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export async function uploadSelfieToDrive(
  accessToken: string,
  opts: {
    studentName: string;
    className: string;
    date: string;
    time: string;
    status: string;
    dataUrl?: string;
    selfieUrl?: string;
  }
): Promise<DriveFileResult & { folderLink?: string }> {
  const rootFolder = await findOrCreateDriveFolder(accessToken, 'Rekap MAS Uswatun Hasanah');
  const selfieFolder = await findOrCreateDriveFolder(
    accessToken,
    'Foto Selfie Presensi',
    rootFolder.id
  );
  const src = opts.dataUrl || opts.selfieUrl || '';
  if (!src) {
    throw new Error('Data atau URL foto selfie tidak tersedia.');
  }
  let blob: Blob;
  if (src.startsWith('data:image/')) {
    blob = dataUrlToBlob(src);
  } else {
    const mediaRes = await fetch(src);
    if (!mediaRes.ok) {
      throw new Error('Gagal mengunduh foto selfie dari server.');
    }
    blob = await mediaRes.blob();
  }
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const fileName = `Selfie_${opts.date}_${opts.time.replace(':', '-')}_${safeFileNamePart(
    opts.className
  )}_${safeFileNamePart(opts.studentName)}_${opts.status}.${ext}`;
  const uploaded = await uploadBlobToDrive(accessToken, {
    name: fileName,
    mimeType: blob.type || 'image/jpeg',
    content: blob,
    parentId: selfieFolder.id,
  });
  return {
    ...uploaded,
    folderLink: selfieFolder.webViewLink || rootFolder.webViewLink,
  };
}

export interface FullRecapPayload {
  exportedAt: string;
  schoolName: string;
  monitoring: MonitoringStudentSummary[];
  attendance: AttendanceRecord[];
  students: StudentDirectoryRecord[];
  teachers: TeacherDirectoryRecord[];
  schedules: ActivityScheduleItem[];
  extracurriculars: ExtracurricularItem[];
  grades: GradeRecord[];
  bkDiagnostics: BkDiagnosticSubmission[];
  bkPersonality: BkPersonalitySubmission[];
  bkMentees: BkMenteeRecord[];
}

function csvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/"/g, '""');
  return `"${raw}"`;
}

export async function syncSchoolRecapToDrive(
  accessToken: string,
  recap: FullRecapPayload
): Promise<{
  folderId: string;
  folderUrl: string;
  uploadedFiles: DriveFileResult[];
  selfieCount: number;
}> {
  const rootFolder = await findOrCreateDriveFolder(accessToken, 'Rekap MAS Uswatun Hasanah');
  const selfieFolder = await findOrCreateDriveFolder(
    accessToken,
    'Foto Selfie Presensi',
    rootFolder.id
  );

  const dateTag = new Date().toISOString().slice(0, 10);
  const uploadedFiles: DriveFileResult[] = [];
  let selfieCount = 0;

  // 1. Upload attendance selfie images into "Foto Selfie Presensi"
  for (const att of recap.attendance) {
    if (!att.selfieUrl) continue;
    try {
      let blob: Blob;
      if (att.selfieUrl.startsWith('data:image/')) {
        blob = dataUrlToBlob(att.selfieUrl);
      } else {
        const mediaRes = await fetch(att.selfieUrl);
        if (!mediaRes.ok) continue;
        blob = await mediaRes.blob();
      }
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const fileName = `Selfie_${att.date}_${att.time.replace(':', '-')}_${safeFileNamePart(
        att.className
      )}_${safeFileNamePart(att.studentName)}_${att.status}_${att.id.slice(-4)}.${ext}`;
      const res = await uploadBlobToDrive(accessToken, {
        name: fileName,
        mimeType: blob.type || 'image/jpeg',
        content: blob,
        parentId: selfieFolder.id,
      });
      uploadedFiles.push(res);
      selfieCount += 1;
    } catch {
      // Skip unreadable media item while continuing full recap upload
    }
  }

  // 2. Upload Monitoring & Attendance Percentage CSV
  const monitoringHeader =
    'NIS,Nama Siswa,Kelas,Status Terakhir,Tanggal,Waktu,Jarak Kampus (m),Hadir,Izin,Sakit,Persentase Kehadiran (%)\n';
  const monitoringRows = recap.monitoring
    .map((m) =>
      [
        csvCell(m.nis),
        csvCell(m.name),
        csvCell(m.className),
        csvCell(m.latestStatus),
        csvCell(m.latestDate || '-'),
        csvCell(m.latestTime || '-'),
        csvCell(m.distanceMeters ?? '-'),
        csvCell(m.presentCount),
        csvCell(m.excusedCount),
        csvCell(m.absentCount),
        csvCell(`${m.attendancePercentage}%`),
      ].join(',')
    )
    .join('\n');
  uploadedFiles.push(
    await uploadBlobToDrive(accessToken, {
      name: `Rekap_Monitoring_Kehadiran_${dateTag}.csv`,
      mimeType: 'text/csv',
      content: `\uFEFF${monitoringHeader}${monitoringRows}`,
      parentId: rootFolder.id,
    })
  );

  // 3. Upload Detailed Attendance Log CSV
  const attHeader =
    'ID,Tanggal,Waktu,Nama Siswa,Kelas,Status,Metode,Jarak (m),Koordinat,URL Selfie,Link Drive,Catatan\n';
  const attRows = recap.attendance
    .map((a) =>
      [
        csvCell(a.id),
        csvCell(a.date),
        csvCell(a.time),
        csvCell(a.studentName),
        csvCell(a.className),
        csvCell(a.status),
        csvCell(a.method),
        csvCell(a.distanceMeters ?? '-'),
        csvCell(a.lat !== undefined && a.lng !== undefined ? `${a.lat},${a.lng}` : '-'),
        csvCell(a.selfieUrl || '-'),
        csvCell(a.driveWebViewLink || '-'),
        csvCell(a.note || '-'),
      ].join(',')
    )
    .join('\n');
  uploadedFiles.push(
    await uploadBlobToDrive(accessToken, {
      name: `Log_Presensi_Digital_${dateTag}.csv`,
      mimeType: 'text/csv',
      content: `\uFEFF${attHeader}${attRows}`,
      parentId: rootFolder.id,
    })
  );

  // 4. Upload Master Siswa, Guru & Jadwal CSV
  const dirHeader = 'Jenis,ID,Nama,NIS/NIP,Kelas/Mapel,Tanggal Lahir,Email\n';
  const studentCsv = recap.students.map((s) =>
    [
      csvCell('Siswa'),
      csvCell(s.id),
      csvCell(s.name),
      csvCell(s.nis),
      csvCell(s.className),
      csvCell(s.dateOfBirth),
      csvCell(s.email),
    ].join(',')
  );
  const teacherCsv = recap.teachers.map((t) =>
    [
      csvCell('Guru'),
      csvCell(t.id),
      csvCell(t.name),
      csvCell(t.nip),
      csvCell(`${t.subject}${t.isBkCounselor ? ' (Guru BK)' : ''}`),
      csvCell('-'),
      csvCell(t.email),
    ].join(',')
  );
  uploadedFiles.push(
    await uploadBlobToDrive(accessToken, {
      name: `Data_Siswa_dan_Guru_${dateTag}.csv`,
      mimeType: 'text/csv',
      content: `\uFEFF${dirHeader}${[...studentCsv, ...teacherCsv].join('\n')}`,
      parentId: rootFolder.id,
    })
  );

  // 5. Upload Complete JSON Archive
  uploadedFiles.push(
    await uploadBlobToDrive(accessToken, {
      name: `Arsip_Lengkap_MAS_Uswatun_Hasanah_${dateTag}.json`,
      mimeType: 'application/json',
      content: JSON.stringify(recap, null, 2),
      parentId: rootFolder.id,
    })
  );

  return {
    folderId: rootFolder.id,
    folderUrl: rootFolder.webViewLink || `https://drive.google.com/drive/folders/${rootFolder.id}`,
    uploadedFiles,
    selfieCount,
  };
}
