/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  Layers,
  LogOut,
  Menu,
  Printer,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { ClassLedgerView } from './components/ClassLedgerView';
import { ClassMenuView } from './components/ClassMenuView';
import { ImportStudentsView } from './components/ImportStudentsView';
import { LoginScreen } from './components/LoginScreen';
import { PrintPreviewView } from './components/PrintPreviewView';
import { SettingsView } from './components/SettingsView';
import { StudentEditorView } from './components/StudentEditorView';
import { SubjectMergeView } from './components/SubjectMergeView';
import { TeacherAccountsView } from './components/TeacherAccountsView';
import { TeacherPortalView } from './components/TeacherPortalView';
import { WaliKelasAccountsView } from './components/WaliKelasAccountsView';
import { WaliKelasPortalView } from './components/WaliKelasPortalView';
import { DEFAULT_DATABASE } from './constants/defaultData';
import { auth } from './firebase';
import {
  addStudentApi,
  batchSaveTeacherSubjectScoresApi,
  bulkProvisionTeacherAccountsApi,
  bulkProvisionWaliKelasAccountsApi,
  deleteStudentApi,
  fetchAdminBootstrap,
  fetchTeacherWorkspace,
  fetchWaliKelasWorkspace,
  ImportStudentPayloadItem,
  importStudentsApi,
  resetDatabaseApi,
  restoreDatabaseApi,
  saveSchoolConfigApi,
  saveSubjectsListApi,
  saveTeacherAccountApi,
  saveTeacherSubjectScoreApi,
  saveWaliKelasAccountApi,
  setAuthToken,
  updateStudentApi,
  updateWaliKelasStudentNotesApi,
} from './services/apiClient';
import {
  ActiveTab,
  AuthUser,
  PrintOptions,
  ProvisionedCredential,
  ProvisionedWaliCredential,
  SasDatabase,
  SchoolConfig,
  Student,
  Subject,
  WaliKelasAccount,
} from './types/sas';

const ADMIN_NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof Users }> = [
  { id: 'kelas', label: 'Menu Kelas', icon: GraduationCap },
  { id: 'rekap', label: 'Daftar & Rekap Siswa', icon: Users },
  { id: 'import', label: 'Import Siswa', icon: FileUp },
  { id: 'siswa', label: 'Input Nilai per Siswa', icon: UserCheck },
  { id: 'gabung', label: 'Gabung Nilai Mapel', icon: Layers },
  { id: 'guru', label: 'Akun Guru Mapel', icon: UserCog },
  { id: 'walikelas', label: 'Akun Wali Kelas', icon: ShieldCheck },
  { id: 'cetak', label: 'Pratinjau & Cetak', icon: Printer },
  { id: 'pengaturan', label: 'Sekolah & Mapel', icon: Settings },
];

const TAB_DESCRIPTIONS: Record<ActiveTab, string> = {
  kelas: 'Kelola daftar kelas, pantau statistik per kelas, dan buka rekap atau cetak per kelas.',
  rekap: 'Rekapitulasi nilai seluruh siswa, peringkat kelas, dan rata-rata akhir otomatis.',
  import: 'Impor data identitas siswa massal menggunakan templat Nama, NIS, NISN, Sekolah, Alamat, Kelas, Fase, Semester & Tahun.',
  siswa: 'Kelola identitas, nilai sumatif tiap mata pelajaran, absensi, dan catatan wali kelas.',
  gabung: 'Gabungkan nilai per mata pelajaran untuk seluruh kelas atau tempel langsung dari Excel.',
  guru: 'Buat dan kelola username serta password akun login guru untuk setiap mata pelajaran.',
  walikelas: 'Buat username dan password akun Wali Kelas agar dapat mengecek kelas asuhannya.',
  cetak: 'Pratinjau dokumen Laporan Hasil Penilaian Sumatif Siswa siap cetak.',
  pengaturan: 'Atur profil sekolah, wali kelas, kepala sekolah, daftar mapel, dan cadangan data.',
};

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [dataReady, setDataReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [database, setDatabase] = useState<SasDatabase>(DEFAULT_DATABASE);
  const [activeTab, setActiveTab] = useState<ActiveTab>('rekap');
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [waliManagedClasses, setWaliManagedClasses] = useState<string[]>([]);
  const [waliProfiles, setWaliProfiles] = useState<WaliKelasAccount[]>([]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    if (database.school.kelas?.trim()) set.add(database.school.kelas.trim());
    for (const c of database.school.classes ?? []) {
      if (c.trim()) set.add(c.trim());
    }
    for (const st of database.students) {
      if (st.kelas?.trim()) set.add(st.kelas.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [database.school.kelas, database.school.classes, database.students]);

  const debounceTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!authUser) {
      setDataReady(false);
      setWaliManagedClasses([]);
      setWaliProfiles([]);
      return;
    }

    let cancelled = false;
    setLoadError(null);

    async function loadWorkspace() {
      try {
        if (authUser?.role === 'admin') {
          const data = await fetchAdminBootstrap();
          if (cancelled) return;
          setDatabase(data);
          setSelectedStudentId((curr) =>
            curr && data.students.some((s) => s.id === curr) ? curr : (data.students[0]?.id ?? '')
          );
        } else if (authUser?.role === 'walikelas') {
          const data = await fetchWaliKelasWorkspace();
          if (cancelled) return;
          setDatabase({
            school: data.school,
            subjects: data.subjects,
            students: data.students,
            printOptions: data.printOptions,
          });
          setWaliManagedClasses(data.managedClasses);
          setWaliProfiles(data.waliProfiles);
          setSelectedStudentId(data.students[0]?.id ?? '');
        } else {
          const data = await fetchTeacherWorkspace();
          if (cancelled) return;
          setDatabase({
            school: data.school,
            subjects: data.subjects,
            students: data.students,
            printOptions: DEFAULT_DATABASE.printOptions,
          });
        }
        setDataReady(true);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Gagal memuat data.');
        }
      }
    }

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  const selectedStudent =
    database.students.find((s) => s.id === selectedStudentId) ?? database.students[0];

  function scheduleDebouncedTask(key: string, task: () => Promise<void>) {
    if (debounceTimersRef.current[key]) {
      window.clearTimeout(debounceTimersRef.current[key]);
    }
    debounceTimersRef.current[key] = window.setTimeout(() => {
      void task();
    }, 350);
  }

  function handleUpdateStudent(updated: Student) {
    setDatabase((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === updated.id ? updated : s)),
    }));
    scheduleDebouncedTask(`student_${updated.id}`, async () => {
      await updateStudentApi(updated);
    });
  }

  async function handleAddStudent(studentData: Omit<Student, 'id'>) {
    const res = await addStudentApi(studentData);
    setDatabase((prev) => {
      const nextClasses = Array.from(
        new Set([
          ...(prev.school.classes ?? [prev.school.kelas]),
          res.student.kelas,
        ].filter(Boolean))
      ).sort((a, b) => a.localeCompare(b));
      return {
        ...prev,
        school: { ...prev.school, classes: nextClasses },
        students: [...prev.students, res.student],
      };
    });
    setSelectedStudentId(res.student.id);
    setActiveTab('siswa');
  }

  async function handleDeleteStudent(studentId: string) {
    await deleteStudentApi(studentId);
    setDatabase((prev) => {
      const remaining = prev.students.filter((s) => s.id !== studentId);
      if (selectedStudentId === studentId) {
        setSelectedStudentId(remaining[0]?.id ?? '');
      }
      return { ...prev, students: remaining };
    });
  }

  function handleUpdateStudents(updatedStudents: Student[]) {
    const prevStudents = database.students;
    setDatabase((prev) => ({ ...prev, students: updatedStudents }));

    for (const nextStudent of updatedStudents) {
      const oldStudent = prevStudents.find((s) => s.id === nextStudent.id);
      if (!oldStudent) continue;
      for (const subj of database.subjects) {
        const oldArr = oldStudent.scores[subj.id] ?? [];
        const nextArr = nextStudent.scores[subj.id] ?? [];
        if (JSON.stringify(oldArr) !== JSON.stringify(nextArr)) {
          scheduleDebouncedTask(`score_${nextStudent.id}_${subj.id}`, async () => {
            await saveTeacherSubjectScoreApi(nextStudent.id, subj.id, nextArr);
          });
        }
      }
    }
  }

  function handleUpdateSchool(nextSchool: SchoolConfig) {
    setDatabase((prev) => ({ ...prev, school: nextSchool }));
    scheduleDebouncedTask('school_settings', async () => {
      await saveSchoolConfigApi(nextSchool, database.printOptions);
    });
  }

  function handleUpdatePrintOptions(nextPrint: PrintOptions) {
    setDatabase((prev) => ({ ...prev, printOptions: nextPrint }));
    scheduleDebouncedTask('school_settings', async () => {
      await saveSchoolConfigApi(database.school, nextPrint);
    });
  }

  function handleUpdateSubjects(nextSubjects: Subject[]) {
    setDatabase((prev) => ({ ...prev, subjects: nextSubjects }));
    scheduleDebouncedTask('subjects_list', async () => {
      const res = await saveSubjectsListApi(nextSubjects);
      setDatabase((prev) => ({ ...prev, subjects: res.subjects }));
    });
  }

  async function handleSaveSubjectAccount(
    subjectId: string,
    payload: {
      teacherUsername: string;
      teacherName: string;
      teacherNip: string;
      newPassword?: string;
    }
  ) {
    const res = await saveTeacherAccountApi(subjectId, payload);
    setDatabase((prev) => ({ ...prev, subjects: res.subjects }));
  }

  async function handleBulkProvision(payload: {
    mode: 'random' | 'uniform';
    password?: string;
    overwriteExisting: boolean;
  }): Promise<ProvisionedCredential[]> {
    const res = await bulkProvisionTeacherAccountsApi(payload);
    setDatabase((prev) => ({ ...prev, subjects: res.subjects }));
    return res.credentials;
  }

  async function handleSaveWaliAccount(
    className: string,
    payload: {
      username: string;
      fullName: string;
      nip: string;
      newPassword?: string;
    }
  ) {
    const res = await saveWaliKelasAccountApi(className, payload);
    setDatabase((prev) => ({
      ...prev,
      waliKelasAccounts: res.waliKelasAccounts,
      school: res.school ?? prev.school,
    }));
  }

  async function handleBulkProvisionWali(payload: {
    mode: 'random' | 'uniform';
    password?: string;
    overwriteExisting: boolean;
  }): Promise<ProvisionedWaliCredential[]> {
    const res = await bulkProvisionWaliKelasAccountsApi(payload);
    setDatabase((prev) => ({ ...prev, waliKelasAccounts: res.waliKelasAccounts }));
    return res.credentials;
  }

  async function handleSaveWaliStudentNotes(
    studentId: string,
    payload: {
      attendance: { sakit: number; izin: number; tanpaKeterangan: number };
      catatan: string;
    }
  ) {
    const res = await updateWaliKelasStudentNotesApi(studentId, payload);
    setDatabase((prev) => ({
      ...prev,
      students: prev.students.map((st) => (st.id === studentId ? res.student : st)),
    }));
  }

  async function handleSaveTeacherScore(studentId: string, subjectId: string, scores: number[]) {
    const res = await saveTeacherSubjectScoreApi(studentId, subjectId, scores);
    setDatabase((prev) => ({
      ...prev,
      students: prev.students.map((st) =>
        st.id === studentId
          ? { ...st, scores: { ...st.scores, [subjectId]: res.scores } }
          : st
      ),
    }));
  }

  async function handleBatchSaveTeacherScores(
    subjectId: string,
    updates: Array<{ studentId: string; scores: number[] }>
  ) {
    await batchSaveTeacherSubjectScoresApi(subjectId, updates);
    const updateMap = new Map(updates.map((u) => [u.studentId, u.scores]));
    setDatabase((prev) => ({
      ...prev,
      students: prev.students.map((st) => {
        const nextArr = updateMap.get(st.id);
        if (!nextArr) return st;
        return { ...st, scores: { ...st.scores, [subjectId]: nextArr } };
      }),
    }));
  }

  async function handleImportStudents(payload: {
    students: ImportStudentPayloadItem[];
    duplicateMode: 'skip' | 'update' | 'add';
    applySchoolFromFirst: boolean;
  }) {
    const res = await importStudentsApi(payload);
    setDatabase((prev) => ({
      ...prev,
      students: res.students,
      school: res.school,
    }));
    if (!selectedStudentId && res.students[0]?.id) {
      setSelectedStudentId(res.students[0].id);
    }
    return {
      importedCount: res.importedCount,
      updatedCount: res.updatedCount,
      skippedCount: res.skippedCount,
    };
  }

  function handleCreateClass(className: string) {
    const cleaned = className.trim().toUpperCase();
    if (!cleaned) return;
    const nextClasses = Array.from(new Set([...availableClasses, cleaned])).sort((a, b) =>
      a.localeCompare(b)
    );
    handleUpdateSchool({
      ...database.school,
      classes: nextClasses,
    });
  }

  async function handleResetDefault() {
    const res = await resetDatabaseApi();
    setDatabase(res);
    setSelectedStudentId(res.students[0]?.id ?? '');
  }

  async function handleRestoreDatabase(restored: SasDatabase) {
    const res = await restoreDatabaseApi(restored);
    setDatabase(res);
    setSelectedStudentId(res.students[0]?.id ?? '');
  }

  async function handleSignOut() {
    setAuthToken(null);
    setAuthUser(null);
    setActiveTab('rekap');
    setSelectedClass('ALL');
    await signOut(auth).catch(() => {});
  }

  function handleSelectClassAndNavigate(className: string, targetTab: ActiveTab) {
    setSelectedClass(className);
    if (className !== 'ALL') {
      const firstStudent = database.students.find(
        (s) => (s.kelas || database.school.kelas || '').trim() === className
      );
      if (firstStudent) {
        setSelectedStudentId(firstStudent.id);
      }
    }
    setActiveTab(targetTab);
    setMobileMenuOpen(false);
  }

  function navigateTab(tab: ActiveTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  if (!authUser) {
    return <LoginScreen onAuthenticated={(user) => setAuthUser(user)} />;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-sm font-semibold text-red-700">{loadError}</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-md hover:bg-blue-900"
          >
            Kembali ke Halaman Login
          </button>
        </div>
      </div>
    );
  }

  if (!dataReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Memuat data penilaian...</p>
      </div>
    );
  }

  // --- Wali Kelas Portal View ---
  if (authUser.role === 'walikelas') {
    return (
      <WaliKelasPortalView
        username={authUser.username}
        displayName={authUser.displayName}
        nip={authUser.nip}
        managedClasses={waliManagedClasses.length > 0 ? waliManagedClasses : (authUser.managedClasses ?? [])}
        waliProfiles={waliProfiles}
        school={database.school}
        printOptions={database.printOptions}
        subjects={database.subjects}
        students={database.students}
        onSaveStudentNotes={handleSaveWaliStudentNotes}
        onSignOut={handleSignOut}
      />
    );
  }

  // --- Teacher Portal View (Guru Mata Pelajaran) ---
  if (authUser.role !== 'admin') {
    return (
      <TeacherPortalView
        teacherUsername={authUser.username}
        teacherDisplayName={authUser.displayName}
        subjects={database.subjects}
        students={database.students}
        school={database.school}
        onSaveStudentSubjectScores={handleSaveTeacherScore}
        onBatchSaveSubjectScores={handleBatchSaveTeacherScores}
        onSignOut={handleSignOut}
      />
    );
  }

  // --- Admin / Wali Kelas Full Workspace ---
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      <aside className="no-print lg:w-64 lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-blue-800 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
              RaporSAS
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        <nav className={`${mobileMenuOpen ? 'block' : 'hidden'} lg:block p-3 space-y-1 flex-1`}>
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-800' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block p-4 border-t border-slate-200 text-xs text-slate-500 space-y-3">
          <div className="space-y-0.5">
            <p className="font-medium text-slate-800 truncate">{database.school.namaSekolah}</p>
            <p>
              Kelas {database.school.kelas} · Semester {database.school.semester}
            </p>
            <p>{database.school.tahunPelajaran}</p>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium text-slate-800 truncate">{authUser.displayName}</p>
              <p className="text-[11px] font-mono-num text-slate-500 truncate">
                @{authUser.username}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Keluar"
              className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-slate-100 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print bg-white border-b border-slate-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold text-slate-900 truncate">
              {ADMIN_NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </h1>
            <p className="text-xs text-slate-500 truncate">{TAB_DESCRIPTIONS[activeTab]}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
            {activeTab !== 'cetak' && (
              <button
                type="button"
                onClick={() => setActiveTab('cetak')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-800 rounded-md hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Laporan
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 print:p-0 max-w-[1400px] w-full mx-auto">
          {activeTab === 'kelas' && (
            <ClassMenuView
              students={database.students}
              subjects={database.subjects}
              school={database.school}
              selectedClass={selectedClass}
              waliKelasAccounts={database.waliKelasAccounts ?? []}
              onSelectClassAndNavigate={handleSelectClassAndNavigate}
              onUpdateSchool={handleUpdateSchool}
            />
          )}

          {activeTab === 'rekap' && (
            <ClassLedgerView
              students={database.students}
              subjects={database.subjects}
              school={database.school}
              selectedStudentId={selectedStudent?.id ?? ''}
              selectedClass={selectedClass}
              availableClasses={availableClasses}
              onSelectClass={setSelectedClass}
              onSelectAndEdit={(id) => {
                setSelectedStudentId(id);
                setActiveTab('siswa');
              }}
              onSelectAndPrint={(id) => {
                setSelectedStudentId(id);
                setActiveTab('cetak');
              }}
              onAddStudent={handleAddStudent}
              onDeleteStudent={handleDeleteStudent}
            />
          )}

          {activeTab === 'import' && (
            <ImportStudentsView
              students={database.students}
              school={database.school}
              availableClasses={availableClasses}
              selectedClass={selectedClass}
              onImportStudents={handleImportStudents}
              onCreateClass={handleCreateClass}
              onGoToLedger={() => setActiveTab('rekap')}
            />
          )}

          {activeTab === 'siswa' && (
            <StudentEditorView
              students={database.students}
              selectedStudent={selectedStudent}
              subjects={database.subjects}
              school={database.school}
              selectedClass={selectedClass}
              availableClasses={availableClasses}
              onSelectClass={setSelectedClass}
              onSelectStudent={setSelectedStudentId}
              onUpdateStudent={handleUpdateStudent}
              onPrintStudent={(id) => {
                setSelectedStudentId(id);
                setActiveTab('cetak');
              }}
            />
          )}

          {activeTab === 'gabung' && (
            <SubjectMergeView
              students={database.students}
              subjects={database.subjects}
              school={database.school}
              selectedClass={selectedClass}
              availableClasses={availableClasses}
              onSelectClass={setSelectedClass}
              onUpdateStudents={handleUpdateStudents}
            />
          )}

          {activeTab === 'guru' && (
            <TeacherAccountsView
              subjects={database.subjects}
              students={database.students}
              onSaveSubjectAccount={handleSaveSubjectAccount}
              onBulkProvision={handleBulkProvision}
            />
          )}

          {activeTab === 'walikelas' && (
            <WaliKelasAccountsView
              accounts={database.waliKelasAccounts ?? []}
              availableClasses={availableClasses}
              students={database.students}
              school={database.school}
              onSaveWaliAccount={handleSaveWaliAccount}
              onBulkProvision={handleBulkProvisionWali}
            />
          )}

          {activeTab === 'cetak' && (
            <PrintPreviewView
              students={database.students}
              selectedStudentId={selectedStudent?.id ?? ''}
              school={database.school}
              subjects={database.subjects}
              printOptions={database.printOptions}
              selectedClass={selectedClass}
              availableClasses={availableClasses}
              waliKelasAccounts={database.waliKelasAccounts ?? []}
              onSelectClass={setSelectedClass}
              onSelectStudent={setSelectedStudentId}
              onUpdatePrintOptions={handleUpdatePrintOptions}
            />
          )}

          {activeTab === 'pengaturan' && (
            <SettingsView
              database={database}
              onUpdateSchool={handleUpdateSchool}
              onUpdateSubjects={handleUpdateSubjects}
              onRestoreDatabase={handleRestoreDatabase}
              onResetDefault={handleResetDefault}
            />
          )}
        </main>
      </div>
    </div>
  );
}
