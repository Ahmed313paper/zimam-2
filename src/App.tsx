import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Scale,
  Send,
  Settings as SettingsIcon,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { BatchTab } from './components/BatchTab';
import { ZimamIcon } from './components/BrandIcons';
import { CashDrawerModal } from './components/CashDrawerModal';
import { ToastContainer } from './components/CustomUI';
import { FinanceTab } from './components/FinanceTab';
import { OfficialReportModal } from './components/OfficialReportModal';
import { ProjectsTab } from './components/ProjectsTab';
import { SettingsTab } from './components/SettingsTab';
import { SmartDownloadModal } from './components/SmartDownloadModal';
import { SmartImporterModal } from './components/SmartImporterModal';
import { SplashScreen } from './components/SplashScreen';
import { StudentEditorModal } from './components/StudentEditorModal';
import {
  clearSectionData,
  DEFAULT_APP_PREFS,
  DEFAULT_OFFICIAL_HEADER,
  deleteFinanceEvent,
  deleteProjectSubject,
  deleteSectionAndContents,
  deleteStudent,
  deleteTrackingSession,
  deleteWalletTransaction,
  exportFullBackup,
  hydrateZimamDB,
  importFullBackup,
  saveAppPrefs,
  saveFinanceEvent,
  saveOfficialHeader,
  saveProjectSubject,
  saveSection,
  saveStudent,
  saveStudentsBatch,
  saveTrackingSession,
  saveWalletTransaction,
  sweepEventToWalletAtomic,
} from './db/zimamDB';
import { formatProjectGroupsForTelegram } from './utils/projectsLogic';
import { useBackGuard } from './hooks/useBackGuard';
import { useInstallDetector } from './hooks/useInstallDetector';
import { useToast } from './hooks/useToast';
import { getT } from './i18n/translations';
import {
  AppPrefs,
  FinanceEvent,
  MainTab,
  OfficialHeader,
  ProjectSubject,
  RecordStatus,
  Section,
  Student,
  TrackingMode,
  TrackingSession,
  WalletTransaction,
  ZimamBackupBundle,
} from './types/zimam';
import { normalizeArabic } from './utils/arabicNormalize';
import { ReportTemplateId } from './utils/officialReportData';
import { ParsedRosterEntry } from './utils/rosterParser';

export default function App() {
  const [hydrated, setHydrated] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [trackingSessions, setTrackingSessions] = useState<TrackingSession[]>([]);
  const [projectSubjects, setProjectSubjects] = useState<ProjectSubject[]>([]);
  const [financeEvents, setFinanceEvents] = useState<FinanceEvent[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [officialHeader, setOfficialHeader] = useState<OfficialHeader>(DEFAULT_OFFICIAL_HEADER);
  const [prefs, setPrefs] = useState<AppPrefs>(DEFAULT_APP_PREFS);

  const [activeTab, setActiveTab] = useState<MainTab>('batch');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);

  // Global Modals
  const [importerOpen, setImporterOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [reportInitialTemplate, setReportInitialTemplate] =
    useState<ReportTemplateId>('attendance');
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [cashDrawerOpen, setCashDrawerOpen] = useState(false);
  const [financeTransparencyOpen, setFinanceTransparencyOpen] = useState(false);

  const openOfficialReport = useCallback((tpl: ReportTemplateId) => {
    setReportInitialTemplate(tpl);
    setReportsOpen(true);
  }, []);

  const { toasts, showToast, dismissToast } = useToast();
  const {
    isInstalledApp,
    detectedOS,
    canPromptPWA,
    promptPWAInstall,
    checkSwUpdate,
    forceRefreshAppCache,
  } = useInstallDetector();

  // Android Back Guard: pressing Back from another tab returns to Batch tab
  useBackGuard(activeTab !== 'batch', () => setActiveTab('batch'));

  const reloadFromDB = useCallback(async () => {
    const data = await hydrateZimamDB();
    setSections(data.sections);
    setStudents(data.students);
    setTrackingSessions(data.trackingSessions);
    setProjectSubjects(data.projectSubjects);
    setFinanceEvents(data.financeEvents);
    setWalletTransactions(data.walletTransactions);
    setOfficialHeader(data.officialHeader);
    setPrefs(data.appPrefs);
    setHydrated(true);
  }, []);

  useEffect(() => {
    reloadFromDB();
  }, [reloadFromDB]);

  // Sync theme, language, and direction on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.lang = prefs.language;
    root.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';
    root.setAttribute('data-theme', prefs.theme);
    if (prefs.theme === 'paper-light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = prefs.theme === 'paper-light' ? '#F8F6F4' : '#EA580C';
    }
  }, [prefs.language, prefs.theme]);

  const t = getT(prefs.language);

  const activeSection = useMemo(
    () => sections.find((s) => s.id === prefs.activeSectionId) || sections[0],
    [sections, prefs.activeSectionId]
  );

  const sectionStudents = useMemo(
    () => students.filter((s) => s.sectionId === prefs.activeSectionId),
    [students, prefs.activeSectionId]
  );

  const sectionSessions = useMemo(
    () => trackingSessions.filter((s) => s.sectionId === prefs.activeSectionId),
    [trackingSessions, prefs.activeSectionId]
  );

  const sectionProjects = useMemo(
    () => projectSubjects.filter((p) => p.sectionId === prefs.activeSectionId),
    [projectSubjects, prefs.activeSectionId]
  );

  const sectionFinance = useMemo(
    () => financeEvents.filter((f) => f.sectionId === prefs.activeSectionId),
    [financeEvents, prefs.activeSectionId]
  );

  const sectionWalletTransactions = useMemo(
    () => walletTransactions.filter((w) => w.sectionId === prefs.activeSectionId),
    [walletTransactions, prefs.activeSectionId]
  );

  // Handlers
  const handleUpdatePrefs = async (patch: Partial<AppPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    await saveAppPrefs(next);
  };

  const handleSaveHeader = async (header: OfficialHeader) => {
    setOfficialHeader(header);
    await saveOfficialHeader(header);
  };

  const handleCreateSection = async (name: string) => {
    const sec: Section = {
      id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      createdAt: Date.now(),
    };
    await saveSection(sec);
    setSections((prev) => [...prev, sec]);
    await handleUpdatePrefs({ activeSectionId: sec.id });
    showToast(
      prefs.language === 'ar' ? `تم إنشاء "${name}"` : `Created "${name}"`,
      'success'
    );
  };

  const handleRenameSection = async (id: string, name: string) => {
    const target = sections.find((s) => s.id === id);
    if (!target) return;
    const updated = { ...target, name };
    await saveSection(updated);
    setSections((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleDeleteSection = async (id: string) => {
    if (sections.length <= 1) return;
    await deleteSectionAndContents(id);
    const remaining = sections.filter((s) => s.id !== id);
    setSections(remaining);
    setStudents((prev) => prev.filter((s) => s.sectionId !== id));
    setTrackingSessions((prev) => prev.filter((s) => s.sectionId !== id));
    setProjectSubjects((prev) => prev.filter((p) => p.sectionId !== id));
    setFinanceEvents((prev) => prev.filter((f) => f.sectionId !== id));
    setWalletTransactions((prev) => prev.filter((w) => w.sectionId !== id));
    if (prefs.activeSectionId === id && remaining[0]) {
      await handleUpdatePrefs({ activeSectionId: remaining[0].id });
    }
  };

  const handleSaveStudent = async (data: {
    id?: string;
    fullName: string;
    uniEmail: string;
    personalEmail: string;
    phone: string;
    notes: string;
  }) => {
    if (data.id) {
      const existing = students.find((s) => s.id === data.id);
      if (!existing) return;
      const updated: Student = {
        ...existing,
        fullName: data.fullName,
        normalizedName: normalizeArabic(data.fullName),
        uniEmail: data.uniEmail,
        personalEmail: data.personalEmail,
        phone: data.phone,
        notes: data.notes,
      };
      await saveStudent(updated);
      setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } else {
      const maxOrder = sectionStudents.reduce((m, s) => Math.max(m, s.orderIndex), -1);
      const created: Student = {
        id: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        sectionId: prefs.activeSectionId,
        fullName: data.fullName,
        normalizedName: normalizeArabic(data.fullName),
        uniEmail: data.uniEmail,
        personalEmail: data.personalEmail,
        phone: data.phone,
        notes: data.notes,
        orderIndex: maxOrder + 1,
        createdAt: Date.now(),
      };
      await saveStudent(created);
      setStudents((prev) => [...prev, created]);
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    await deleteStudent(studentId);
    setStudents((prev) => prev.filter((s) => s.id !== studentId));
  };

  const handleCommitImportedEntries = async (entries: ParsedRosterEntry[]) => {
    const now = Date.now();
    let maxOrder = sectionStudents.reduce((m, s) => Math.max(m, s.orderIndex), -1);
    const toPersist: Student[] = [];
    const updatedMap = new Map<string, Student>();
    const newlyCreated: Student[] = [];

    for (const entry of entries) {
      if (entry.action === 'merge' && entry.matchedStudentId) {
        const existing = students.find((s) => s.id === entry.matchedStudentId);
        if (existing) {
          const merged: Student = {
            ...existing,
            uniEmail: entry.uniEmail || existing.uniEmail,
            personalEmail: entry.personalEmail || existing.personalEmail,
            phone: entry.phone || existing.phone,
          };
          toPersist.push(merged);
          updatedMap.set(merged.id, merged);
          continue;
        }
      }

      maxOrder += 1;
      const created: Student = {
        id: `stu_${now}_${Math.random().toString(36).slice(2, 8)}`,
        sectionId: prefs.activeSectionId,
        fullName: entry.fullName.trim(),
        normalizedName: normalizeArabic(entry.fullName),
        uniEmail: entry.uniEmail.trim().toLowerCase(),
        personalEmail: entry.personalEmail.trim().toLowerCase(),
        phone: entry.phone.trim(),
        notes: '',
        orderIndex: maxOrder,
        createdAt: now,
      };
      toPersist.push(created);
      newlyCreated.push(created);
    }

    await saveStudentsBatch(toPersist);
    setStudents((prev) => [
      ...prev.map((s) => updatedMap.get(s.id) || s),
      ...newlyCreated,
    ]);
  };

  const handleCreateSession = async (data: {
    mode: TrackingMode;
    title: string;
    subject: string;
    dateISO: string;
  }): Promise<TrackingSession> => {
    const initialRecords: Record<string, RecordStatus> = {};
    const defaultStatus: RecordStatus = data.mode === 'attendance' ? 'present' : 'pending';
    for (const s of sectionStudents) {
      initialRecords[s.id] = defaultStatus;
    }

    const session: TrackingSession = {
      id: `ses_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId: prefs.activeSectionId,
      mode: data.mode,
      title: data.title,
      subject: data.subject,
      dateISO: data.dateISO,
      records: initialRecords,
      createdAt: Date.now(),
    };

    await saveTrackingSession(session);
    setTrackingSessions((prev) => [session, ...prev]);
    return session;
  };

  const handleUpdateSession = async (session: TrackingSession) => {
    await saveTrackingSession(session);
    setTrackingSessions((prev) => prev.map((s) => (s.id === session.id ? session : s)));
  };

  const handleDeleteSession = async (sessionId: string) => {
    await deleteTrackingSession(sessionId);
    setTrackingSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const handleExportBackup = async () => {
    const bundle = await exportFullBackup();
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zimam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      prefs.language === 'ar' ? 'تم تصدير النسخة الاحتياطية' : 'Backup exported',
      'success'
    );
  };

  const handleImportBackup = async (bundle: ZimamBackupBundle) => {
    await importFullBackup(bundle);
    await reloadFromDB();
  };

  const handleClearActiveSection = async () => {
    await clearSectionData(prefs.activeSectionId);
    setStudents((prev) => prev.filter((s) => s.sectionId !== prefs.activeSectionId));
    setTrackingSessions((prev) => prev.filter((s) => s.sectionId !== prefs.activeSectionId));
    setProjectSubjects((prev) => prev.filter((p) => p.sectionId !== prefs.activeSectionId));
    setFinanceEvents((prev) => prev.filter((f) => f.sectionId !== prefs.activeSectionId));
    setWalletTransactions((prev) => prev.filter((w) => w.sectionId !== prefs.activeSectionId));
    showToast(
      prefs.language === 'ar' ? 'تم مسح بيانات الشعبة' : 'Section data cleared',
      'success'
    );
  };

  // Part 2: Projects & Finance Handlers (instant optimistic UI + IndexedDB persistence)
  const handleSaveProjectSubject = async (subject: ProjectSubject) => {
    setProjectSubjects((prev) => {
      const exists = prev.some((s) => s.id === subject.id);
      return exists ? prev.map((s) => (s.id === subject.id ? subject : s)) : [...prev, subject];
    });
    await saveProjectSubject(subject);
  };

  const handleDeleteProjectSubject = async (subjectId: string) => {
    setProjectSubjects((prev) => prev.filter((s) => s.id !== subjectId));
    if (selectedSubjectId === subjectId) setSelectedSubjectId(null);
    await deleteProjectSubject(subjectId);
  };

  const handleCopyActiveSubjectTelegram = async () => {
    const activeSubj =
      sectionProjects.find((s) => s.id === selectedSubjectId) || sectionProjects[0];
    if (!activeSubj || activeSubj.groups.length === 0) {
      showToast(
        prefs.language === 'ar'
          ? 'أنشئ مادة ووزّع المجاميع أولاً'
          : 'Create a subject and groups first',
        'warning'
      );
      return;
    }
    const formatted = formatProjectGroupsForTelegram(activeSubj, sectionStudents, prefs.language);
    await navigator.clipboard?.writeText(formatted);
    showToast(
      prefs.language === 'ar'
        ? `تم نسخ كروبات "${activeSubj.subjectName}" لتليغرام`
        : `Copied "${activeSubj.subjectName}" groups for Telegram`,
      'success'
    );
  };

  const handleSaveFinanceEvent = async (event: FinanceEvent) => {
    setFinanceEvents((prev) => {
      const exists = prev.some((e) => e.id === event.id);
      return exists ? prev.map((e) => (e.id === event.id ? event : e)) : [event, ...prev];
    });
    await saveFinanceEvent(event);
  };

  const handleDeleteFinanceEvent = async (eventId: string) => {
    setFinanceEvents((prev) => prev.filter((e) => e.id !== eventId));
    await deleteFinanceEvent(eventId);
  };

  const handleSaveWalletTransaction = async (tx: WalletTransaction) => {
    setWalletTransactions((prev) => [...prev, tx]);
    await saveWalletTransaction(tx);
  };

  const handleDeleteWalletTransaction = async (txId: string) => {
    setWalletTransactions((prev) => prev.filter((w) => w.id !== txId));
    await deleteWalletTransaction(txId);
  };

  const handleSweepEventToWallet = async (
    updatedEvent: FinanceEvent,
    sweepTx: WalletTransaction
  ) => {
    setFinanceEvents((prev) =>
      prev.map((e) => (e.id === updatedEvent.id ? updatedEvent : e))
    );
    setWalletTransactions((prev) => [...prev, sweepTx]);
    await sweepEventToWalletAtomic(updatedEvent, sweepTx);
  };

  const headerTitle =
    activeTab === 'batch'
      ? t.tabs.batch
      : activeTab === 'projects'
        ? t.tabs.projects
        : t.tabs.finance;

  return (
    <div
      className="min-h-[100dvh] flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {!splashDone && (
        <SplashScreen
          language={prefs.language}
          onFinish={() => setSplashDone(true)}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Top Header Bar: COMPLETELY HIDDEN in Settings Tab (Rule 4 & Rule 10) */}
      {activeTab !== 'settings' && (
        <header
          className="sticky top-0 z-30 h-[56px] border-b backdrop-blur-md select-none"
          style={{
            backgroundColor: 'var(--bg-header)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="max-w-3xl mx-auto h-full px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ZimamIcon size={32} roundedClassName="rounded-lg" />
              <div className="min-w-0">
                <h1 className="text-base font-extrabold leading-tight truncate">
                  {headerTitle}
                </h1>
                {sections.length > 1 && activeSection && (
                  <p className="text-[11px] font-semibold truncate" style={{ color: '#FB923C' }}>
                    {activeSection.name}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeTab === 'batch' && (
                <>
                  <button
                    type="button"
                    onClick={() => setImporterOpen(true)}
                    title={t.batch.importTooltip}
                    aria-label={t.batch.importTooltip}
                    className="w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Upload className="w-4 h-4 text-[#EA580C]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openOfficialReport('attendance')}
                    title={t.batch.reportsTooltip}
                    aria-label={t.batch.reportsTooltip}
                    className="w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <FileText className="w-4 h-4" />
                  </button>

                  {!isInstalledApp && (
                    <button
                      type="button"
                      onClick={() => setDownloadModalOpen(true)}
                      title={t.batch.downloadTooltip}
                      aria-label={t.batch.downloadTooltip}
                      className="relative w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Download className="w-4 h-4" />
                      <span
                        className="w-2 h-2 rounded-full absolute top-1.5 end-1.5"
                        style={{ backgroundColor: '#EA580C' }}
                      />
                    </button>
                  )}
                </>
              )}

              {activeTab === 'projects' && (
                <>
                  <button
                    type="button"
                    onClick={() => openOfficialReport('projects')}
                    title={t.batch.reportsTooltip}
                    aria-label={t.batch.reportsTooltip}
                    className="w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <FileText className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyActiveSubjectTelegram}
                    title={prefs.language === 'ar' ? 'نسخ لتليغرام' : 'Copy for Telegram'}
                    aria-label={prefs.language === 'ar' ? 'نسخ لتليغرام' : 'Copy for Telegram'}
                    className="h-10 px-3 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Send className="w-3.5 h-3.5 text-[#EA580C]" />
                    <span className="hidden sm:inline">
                      {prefs.language === 'ar' ? 'نسخ لتليغرام' : 'Telegram'}
                    </span>
                  </button>
                </>
              )}

              {activeTab === 'finance' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdatePrefs({ privacyHidden: !prefs.privacyHidden })
                    }
                    title={
                      prefs.language === 'ar'
                        ? prefs.privacyHidden
                          ? 'إظهار المبالغ'
                          : 'إخفاء المبالغ'
                        : prefs.privacyHidden
                          ? 'Show Amounts'
                          : 'Hide Amounts'
                    }
                    aria-label={
                      prefs.language === 'ar'
                        ? prefs.privacyHidden
                          ? 'إظهار المبالغ'
                          : 'إخفاء المبالغ'
                        : prefs.privacyHidden
                          ? 'Show Amounts'
                          : 'Hide Amounts'
                    }
                    className="w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: prefs.privacyHidden
                        ? 'var(--accent-tint)'
                        : 'var(--bg-card)',
                      borderColor: prefs.privacyHidden
                        ? 'var(--accent-tint-border)'
                        : 'var(--border-hairline)',
                      color: prefs.privacyHidden ? '#FB923C' : 'var(--text-primary)',
                    }}
                  >
                    {prefs.privacyHidden ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setCashDrawerOpen(true)}
                    title={
                      prefs.language === 'ar'
                        ? 'مطابقة الكاش بيدك'
                        : 'Cash Drawer Check'
                    }
                    aria-label={
                      prefs.language === 'ar'
                        ? 'مطابقة الكاش بيدك'
                        : 'Cash Drawer Check'
                    }
                    className="w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Scale className="w-4 h-4 text-[#EA580C]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openOfficialReport('finance')}
                    title={
                      prefs.language === 'ar'
                        ? 'استوديو التقارير الرسمية — المالية'
                        : 'Official Financial Reports'
                    }
                    aria-label={
                      prefs.language === 'ar'
                        ? 'استوديو التقارير الرسمية — المالية'
                        : 'Official Financial Reports'
                    }
                    className="w-10 h-10 rounded-xl border flex items-center justify-center transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {!hydrated ? (
          <div className="max-w-3xl mx-auto px-4 pt-6 space-y-3">
            <div
              className="h-12 rounded-2xl animate-pulse"
              style={{ backgroundColor: 'var(--bg-card)' }}
            />
            <div
              className="h-24 rounded-2xl animate-pulse"
              style={{ backgroundColor: 'var(--bg-card)' }}
            />
          </div>
        ) : activeTab === 'batch' ? (
          <BatchTab
            language={prefs.language}
            students={sectionStudents}
            sessions={sectionSessions}
            projectSubjects={sectionProjects}
            financeEvents={sectionFinance}
            onOpenImporter={() => setImporterOpen(true)}
            onAddStudentClick={() => {
              setEditingStudent(null);
              setStudentModalOpen(true);
            }}
            onEditStudentClick={(st) => {
              setEditingStudent(st);
              setStudentModalOpen(true);
            }}
            onCreateSession={handleCreateSession}
            onUpdateSession={handleUpdateSession}
            onDeleteSession={handleDeleteSession}
            onNotify={showToast}
          />
        ) : activeTab === 'projects' ? (
          <ProjectsTab
            language={prefs.language}
            activeSectionId={prefs.activeSectionId}
            students={sectionStudents}
            sessions={sectionSessions}
            subjects={sectionProjects}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={setSelectedSubjectId}
            onSaveSubject={handleSaveProjectSubject}
            onDeleteSubject={handleDeleteProjectSubject}
            onExportWheelOrder={() => openOfficialReport('wheel')}
            onNotify={showToast}
          />
        ) : activeTab === 'finance' ? (
          <FinanceTab
            language={prefs.language}
            activeSectionId={prefs.activeSectionId}
            students={sectionStudents}
            events={sectionFinance}
            walletTransactions={sectionWalletTransactions}
            privacyHidden={prefs.privacyHidden}
            onSaveEvent={handleSaveFinanceEvent}
            onDeleteEvent={handleDeleteFinanceEvent}
            onSaveTransaction={handleSaveWalletTransaction}
            onDeleteTransaction={handleDeleteWalletTransaction}
            onSweepEventToWallet={handleSweepEventToWallet}
            onNotify={showToast}
            transparencyOpen={financeTransparencyOpen}
            onTransparencyOpenChange={setFinanceTransparencyOpen}
            onOpenOfficialFinanceReport={() => openOfficialReport('finance')}
          />
        ) : (
          <SettingsTab
            prefs={prefs}
            officialHeader={officialHeader}
            sections={sections}
            stats={{
              studentsCount: sectionStudents.length,
              sessionsCount: sectionSessions.length,
              financeCount: sectionFinance.length,
            }}
            onUpdatePrefs={handleUpdatePrefs}
            onSaveHeader={handleSaveHeader}
            onCreateSection={handleCreateSection}
            onRenameSection={handleRenameSection}
            onDeleteSection={handleDeleteSection}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearActiveSection={handleClearActiveSection}
            onOpenDownloadModal={() => setDownloadModalOpen(true)}
            onForceRefreshCache={forceRefreshAppCache}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Bottom 4-Tab Navigation Bar */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 inset-x-0 z-40 h-16 border-t backdrop-blur-md select-none"
        style={{
          backgroundColor: 'var(--bg-nav)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="max-w-3xl mx-auto h-full grid grid-cols-4 items-center px-1">
          {(
            [
              { id: 'batch' as const, label: t.tabs.batch, Icon: Users },
              { id: 'projects' as const, label: t.tabs.projects, Icon: FolderKanban },
              { id: 'finance' as const, label: t.tabs.finance, Icon: Wallet },
              { id: 'settings' as const, label: t.tabs.settings, Icon: SettingsIcon },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className="h-full flex flex-col items-center justify-center gap-1 transition-colors"
                style={{ color: active ? '#EA580C' : 'var(--text-muted)' }}
              >
                <div
                  className="px-3.5 py-1 rounded-xl transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-tint)' : 'transparent',
                  }}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                </div>
                <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <SmartImporterModal
        isOpen={importerOpen}
        onClose={() => setImporterOpen(false)}
        language={prefs.language}
        existingStudents={sectionStudents}
        officialHeader={officialHeader}
        onCommitEntries={handleCommitImportedEntries}
        onUpdateOfficialHeader={handleSaveHeader}
        onNotify={showToast}
      />

      <StudentEditorModal
        isOpen={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        language={prefs.language}
        student={editingStudent}
        onSave={handleSaveStudent}
        onDelete={handleDeleteStudent}
      />

      <OfficialReportModal
        isOpen={reportsOpen}
        onClose={() => setReportsOpen(false)}
        language={prefs.language}
        officialHeader={officialHeader}
        section={activeSection}
        students={sectionStudents}
        sessions={sectionSessions}
        projectSubjects={sectionProjects}
        financeEvents={sectionFinance}
        walletTransactions={sectionWalletTransactions}
        initialTemplate={reportInitialTemplate}
        initialSubjectId={selectedSubjectId}
        onNotify={showToast}
      />

      <SmartDownloadModal
        isOpen={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        language={prefs.language}
        detectedOS={detectedOS}
        canPromptPWA={canPromptPWA}
        onPromptPWA={promptPWAInstall}
        onCheckSwUpdate={checkSwUpdate}
        onForceRefreshCache={forceRefreshAppCache}
        onNotify={showToast}
      />

      <CashDrawerModal
        isOpen={cashDrawerOpen}
        onClose={() => setCashDrawerOpen(false)}
        language={prefs.language}
        walletTransactions={sectionWalletTransactions}
        financeEvents={sectionFinance}
        students={sectionStudents}
      />
    </div>
  );
}
