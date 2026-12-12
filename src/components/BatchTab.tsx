import React, { useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  Check,
  CheckCheck,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Edit3,
  History,
  Info,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useBackGuard } from '../hooks/useBackGuard';
import { getT } from '../i18n/translations';
import {
  AttendanceStatus,
  BatchSubMode,
  FinanceEvent,
  Language,
  ProjectSubject,
  RecordStatus,
  Student,
  SubmissionStatus,
  TrackingMode,
  TrackingSession,
} from '../types/zimam';
import {
  formatTelHref,
  formatWhatsAppUrl,
  matchesSmartSearch,
} from '../utils/arabicNormalize';
import { ModalSheet } from './CustomUI';

interface BatchTabProps {
  language: Language;
  students: Student[];
  sessions: TrackingSession[];
  projectSubjects: ProjectSubject[];
  financeEvents: FinanceEvent[];
  onOpenImporter: () => void;
  onAddStudentClick: () => void;
  onEditStudentClick: (student: Student) => void;
  onCreateSession: (data: {
    mode: TrackingMode;
    title: string;
    subject: string;
    dateISO: string;
  }) => Promise<TrackingSession>;
  onUpdateSession: (session: TrackingSession) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning') => void;
}

type FilterChip = 'all' | 'incomplete' | 'absentOrPending';

export const BatchTab: React.FC<BatchTabProps> = ({
  language,
  students,
  sessions,
  projectSubjects,
  financeEvents,
  onOpenImporter,
  onAddStudentClick,
  onEditStudentClick,
  onCreateSession,
  onUpdateSession,
  onDeleteSession,
  onNotify,
}) => {
  const t = getT(language);

  const [subMode, setSubMode] = useState<BatchSubMode>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChip, setFilterChip] = useState<FilterChip>('all');

  // Strict Double-Tap Focus Halo & Single-Open Accordion State
  const [focusedStudentId, setFocusedStudentId] = useState<string | null>(null);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  // Android back guard collapses expanded card first, then clears focus
  useBackGuard(!!expandedStudentId, () => setExpandedStudentId(null));

  // Tracking mode state
  const [trackingType, setTrackingType] = useState<TrackingMode>('attendance');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);
  const [peekStudent, setPeekStudent] = useState<Student | null>(null);

  // New session form
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionSubject, setSessionSubject] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));

  const sessionsForType = useMemo(
    () => sessions.filter((s) => s.mode === trackingType),
    [sessions, trackingType]
  );

  const activeSession = useMemo(() => {
    if (selectedSessionId) {
      const found = sessionsForType.find((s) => s.id === selectedSessionId);
      if (found) return found;
    }
    return sessionsForType[0] || null;
  }, [sessionsForType, selectedSessionId]);

  // 360° live lookups per student from IndexedDB collections
  const studentSummaryMap = useMemo(() => {
    const map = new Map<
      string,
      {
        absences: number;
        groupLabel: string;
        isGroupLeader: boolean;
        financeLabel: string;
        hasFinanceDue: boolean;
      }
    >();

    for (const student of students) {
      const absences = sessions.filter(
        (ses) => ses.mode === 'attendance' && ses.records[student.id] === 'absent'
      ).length;

      const joinedGroups: { label: string; isLeader: boolean }[] = [];
      for (const proj of projectSubjects) {
        const grp = proj.groups.find(
          (g) => g.leaderId === student.id || g.memberIds.includes(student.id)
        );
        if (grp) {
          joinedGroups.push({
            label: grp.label || grp.projectName || proj.subjectName,
            isLeader: grp.leaderId === student.id,
          });
        }
      }

      const isGroupLeader = joinedGroups.some((g) => g.isLeader);
      let groupLabel = '—';
      if (joinedGroups.length > 0) {
        const primary = joinedGroups[0];
        const prefix = primary.isLeader ? '👑 ' : '';
        const extra = joinedGroups.length > 1 ? ` (+${joinedGroups.length - 1})` : '';
        groupLabel = `${prefix}${primary.label}${extra}`;
      }

      let financeLabel = '—';
      let hasFinanceDue = false;
      if (financeEvents.length > 0) {
        let owed = 0;
        let dueAmount = 0;
        let partialCount = 0;
        let unpaidCount = 0;
        for (const ev of financeEvents) {
          const rec = ev.payments[student.id];
          const paid = rec ? rec.paidAmount : 0;
          if (paid < ev.amountPerStudent) {
            dueAmount += ev.amountPerStudent - paid;
            if (paid > 0) partialCount += 1;
            else unpaidCount += 1;
          } else if (rec && rec.changeOwed > 0 && !rec.changeReturned) {
            owed += rec.changeOwed;
          }
        }
        if (owed > 0) {
          financeLabel =
            language === 'ar'
              ? `باقي له ${owed.toLocaleString('en-US')}`
              : `Change ${owed.toLocaleString('en-US')}`;
          hasFinanceDue = true;
        } else if (partialCount > 0) {
          financeLabel =
            language === 'ar'
              ? `جزئي (متبقي ${dueAmount.toLocaleString('en-US')})`
              : `Partial (${dueAmount.toLocaleString('en-US')} due)`;
          hasFinanceDue = true;
        } else if (unpaidCount > 0) {
          financeLabel =
            language === 'ar'
              ? `متبقي ${dueAmount.toLocaleString('en-US')}`
              : `${dueAmount.toLocaleString('en-US')} due`;
          hasFinanceDue = true;
        } else {
          financeLabel = language === 'ar' ? 'خالص ✓' : 'Cleared ✓';
        }
      }

      map.set(student.id, {
        absences,
        groupLabel,
        isGroupLeader,
        financeLabel,
        hasFinanceDue,
      });
    }
    return map;
  }, [students, sessions, projectSubjects, financeEvents, language]);

  // Filtered students list
  const filteredStudents = useMemo(() => {
    return students.filter((st) => {
      if (!matchesSmartSearch(st, searchQuery)) return false;
      if (filterChip === 'incomplete') {
        return !st.uniEmail || !st.phone;
      }
      if (filterChip === 'absentOrPending' && subMode === 'tracking' && activeSession) {
        const rec = activeSession.records[st.id];
        if (trackingType === 'attendance') {
          return rec === 'absent';
        }
        return rec !== 'submitted';
      }
      return true;
    });
  }, [students, searchQuery, filterChip, subMode, activeSession, trackingType]);

  // Tracking live counters
  const trackingStats = useMemo(() => {
    const total = students.length;
    if (!activeSession) {
      return { total, green: 0, red: 0, yellow: 0 };
    }
    let green = 0;
    let red = 0;
    let yellow = 0;
    for (const s of students) {
      const st = activeSession.records[s.id];
      if (trackingType === 'attendance') {
        if (st === 'present') green += 1;
        else if (st === 'absent') red += 1;
        else if (st === 'excused') yellow += 1;
      } else {
        if (st === 'submitted') green += 1;
        else red += 1;
      }
    }
    return { total, green, red, yellow };
  }, [students, activeSession, trackingType]);

  const copyText = async (value: string, label?: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      onNotify(label || t.batch.copiedText, 'success');
    } catch {
      onNotify(t.batch.copiedText, 'success');
    }
  };

  const handleCopyAllUniEmails = async () => {
    const emails = students.map((s) => s.uniEmail.trim()).filter(Boolean);
    if (emails.length === 0) {
      onNotify(t.batch.noUniEmails, 'warning');
      return;
    }
    await copyText(emails.join('\n'), `${t.batch.copiedUniEmails} (${emails.length})`);
  };

  // Double-tap focus halo & accordion handler
  const handleDirectoryCardTap = (studentId: string) => {
    if (focusedStudentId !== studentId) {
      // First tap on this student -> Focus Halo + close any previously expanded card
      setFocusedStudentId(studentId);
      setExpandedStudentId(null);
      return;
    }
    // Second tap on the SAME focused student -> Toggle smooth push accordion
    setExpandedStudentId((prev) => (prev === studentId ? null : studentId));
  };

  // Single-tap cycle status in Tracking Mode
  const handleTrackingTap = async (studentId: string) => {
    if (!activeSession) return;
    const current = activeSession.records[studentId];
    let next: RecordStatus;

    if (trackingType === 'attendance') {
      const order: AttendanceStatus[] = ['present', 'absent', 'excused'];
      const idx = order.indexOf(current as AttendanceStatus);
      next = order[(idx + 1) % order.length];
    } else {
      const order: SubmissionStatus[] = ['submitted', 'pending'];
      const idx = order.indexOf(current as SubmissionStatus);
      next = order[(idx + 1) % order.length];
    }

    const updated: TrackingSession = {
      ...activeSession,
      records: {
        ...activeSession.records,
        [studentId]: next,
      },
    };
    await onUpdateSession(updated);
  };

  const handleMarkAllGreen = async () => {
    if (!activeSession) return;
    const nextRecords: Record<string, RecordStatus> = { ...activeSession.records };
    const statusValue: RecordStatus =
      trackingType === 'attendance' ? 'present' : 'submitted';
    for (const s of students) {
      nextRecords[s.id] = statusValue;
    }
    await onUpdateSession({
      ...activeSession,
      records: nextRecords,
    });
    onNotify(
      trackingType === 'attendance'
        ? t.tracking.markAllPresent
        : t.tracking.markAllSubmitted,
      'success'
    );
  };

  const handleCopyTelegramList = async () => {
    if (!activeSession) return;
    const targets = students.filter((s) => {
      const st = activeSession.records[s.id];
      return trackingType === 'attendance' ? st === 'absent' : st !== 'submitted';
    });

    if (targets.length === 0) {
      onNotify(t.tracking.noAbsencesToCopy, 'warning');
      return;
    }

    const titleLine =
      trackingType === 'attendance'
        ? `📋 ${language === 'ar' ? 'قائمة الغائبين' : 'Absentees'}: ${activeSession.title}`
        : `📝 ${language === 'ar' ? 'المتبقون للتسليم' : 'Pending Submissions'}: ${activeSession.title}`;
    const metaLine = [activeSession.subject, activeSession.dateISO].filter(Boolean).join(' • ');
    const listLines = targets.map((s, i) => `${i + 1}. ${s.fullName}`);

    await copyText([titleLine, metaLine, '---', ...listLines].filter(Boolean).join('\n'), t.tracking.copiedList);
  };

  const handleCreateSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackTitle =
      trackingType === 'attendance'
        ? language === 'ar'
          ? `محاضرة ${sessionDate}`
          : `Lecture ${sessionDate}`
        : language === 'ar'
          ? `واجب / تقرير ${sessionDate}`
          : `Assignment ${sessionDate}`;

    const created = await onCreateSession({
      mode: trackingType,
      title: sessionTitle.trim() || fallbackTitle,
      subject: sessionSubject.trim(),
      dateISO: sessionDate,
    });
    setSelectedSessionId(created.id);
    setSessionTitle('');
    setSessionSubject('');
    setNewSessionOpen(false);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-3 pb-28 space-y-3.5">
      {/* 1. Segmented Switch: السجل | جرد الحضور والتسليم */}
      <div
        className="grid grid-cols-2 p-1 rounded-2xl border select-none"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setSubMode('directory');
            if (filterChip === 'absentOrPending') setFilterChip('all');
          }}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
            subMode === 'directory' ? 'text-white shadow-sm' : ''
          }`}
          style={{
            backgroundColor: subMode === 'directory' ? '#EA580C' : 'transparent',
            color: subMode === 'directory' ? '#FFFFFF' : 'var(--text-secondary)',
          }}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>{t.batch.directoryMode}</span>
        </button>

        <button
          type="button"
          onClick={() => setSubMode('tracking')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
            subMode === 'tracking' ? 'text-white shadow-sm' : ''
          }`}
          style={{
            backgroundColor: subMode === 'tracking' ? '#EA580C' : 'transparent',
            color: subMode === 'tracking' ? '#FFFFFF' : 'var(--text-secondary)',
          }}
        >
          <ClipboardCheck className="w-4 h-4 shrink-0" />
          <span>{t.batch.trackingMode}</span>
        </button>
      </div>

      {/* 2. Smart Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
          style={{ color: 'var(--text-muted)' }}
        />
        <input
          type="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.batch.searchPlaceholder}
          aria-label={t.batch.searchPlaceholder}
          className="w-full min-h-[46px] ps-10 pe-10 rounded-2xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="w-8 h-8 rounded-full flex items-center justify-center absolute top-1/2 -translate-y-1/2 end-1.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 3. Decluttered Filter Strip: 2 Clean Pills + Compact Tools Sheet Trigger */}
      <div className="flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setFilterChip('all')}
            className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 tabular-nums transition-colors whitespace-nowrap"
            style={{
              backgroundColor: filterChip === 'all' ? 'var(--accent-tint)' : 'var(--bg-card)',
              borderColor:
                filterChip === 'all' ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
              color: filterChip === 'all' ? '#FB923C' : 'var(--text-secondary)',
            }}
          >
            {t.batch.filterAll} ({students.length})
          </button>

          <button
            type="button"
            onClick={() => setFilterChip('incomplete')}
            className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                filterChip === 'incomplete' ? 'var(--accent-tint)' : 'var(--bg-card)',
              borderColor:
                filterChip === 'incomplete' ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
              color: filterChip === 'incomplete' ? '#FB923C' : 'var(--text-secondary)',
            }}
          >
            {t.batch.filterIncomplete}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setToolsSheetOpen(true)}
          className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 flex items-center gap-1.5 whitespace-nowrap transition-opacity hover:opacity-90"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <span>{language === 'ar' ? 'أدوات' : 'Tools'}</span>
          <MoreHorizontal className="w-4 h-4 text-[#EA580C]" />
        </button>
      </div>

      {/* EMPTY STATE when 0 students */}
      {students.length === 0 ? (
        <div
          className="p-7 rounded-3xl border text-center space-y-4 mt-2"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
          >
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-extrabold">{t.batch.emptyTitle}</h2>
            <p
              className="text-xs leading-relaxed max-w-sm mx-auto"
              style={{ color: 'var(--text-muted)' }}
            >
              {t.batch.emptyDesc}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenImporter}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2"
              style={{ backgroundColor: '#EA580C' }}
            >
              <Upload className="w-4 h-4" />
              <span>{t.batch.emptyImportBtn}</span>
            </button>
            <button
              type="button"
              onClick={onAddStudentClick}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl text-sm font-bold border flex items-center justify-center gap-2"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <UserPlus className="w-4 h-4 text-[#EA580C]" />
              <span>{t.batch.emptyAddBtn}</span>
            </button>
          </div>
        </div>
      ) : subMode === 'directory' ? (
        /* A) DIRECTORY MODE: Double-Tap Focus Halo -> Smooth Push Accordion */
        filteredStudents.length === 0 ? (
          <div
            className="p-6 rounded-2xl border text-center space-y-1"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="text-sm font-bold">{t.batch.noMatchTitle}</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.batch.noMatchDesc}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredStudents.map((student, idx) => {
              const isFocused = focusedStudentId === student.id;
              const isExpanded = expandedStudentId === student.id;
              const summary = studentSummaryMap.get(student.id) || {
                absences: 0,
                groupLabel: '—',
                isGroupLeader: false,
                financeLabel: '—',
                hasFinanceDue: false,
              };
              const isContactComplete = !!(student.uniEmail && student.phone);
              const waUrl = formatWhatsAppUrl(student.phone);
              const telHref = formatTelHref(student.phone);

              return (
                <div
                  key={student.id}
                  data-testid={`student-card-${student.id}`}
                  data-focused={isFocused ? 'true' : 'false'}
                  data-expanded={isExpanded ? 'true' : 'false'}
                  className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                    isFocused ? 'zimam-focus-halo' : ''
                  }`}
                  style={{
                    backgroundColor: isFocused ? 'var(--accent-tint)' : 'var(--bg-card)',
                    borderColor: isFocused ? '#EA580C' : 'var(--border-hairline)',
                  }}
                >
                  {/* Main Compact Student Card Row (~56px) */}
                  <button
                    type="button"
                    onClick={() => handleDirectoryCardTap(student.id)}
                    aria-expanded={isExpanded}
                    className="w-full min-h-[56px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-start select-none"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="w-7 h-7 rounded-xl text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isFocused ? '#EA580C' : 'var(--bg-elevated)',
                          color: isFocused ? '#FFFFFF' : 'var(--text-secondary)',
                        }}
                      >
                        {idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate">{student.fullName}</div>
                        {isFocused && !isExpanded && (
                          <div
                            className="text-[11px] font-semibold mt-0.5 flex items-center gap-1 animate-pulse"
                            style={{ color: '#FB923C' }}
                          >
                            <span>{t.batch.tapAgainHint}</span>
                            <ChevronDown className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Quiet Micro-Indicators */}
                    <div className="flex items-center gap-2 shrink-0">
                      {summary.absences > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-red-500/15 text-red-400 text-[10px] font-bold tabular-nums">
                          {summary.absences}
                        </span>
                      )}
                      {summary.hasFinanceDue && (
                        <span
                          className="w-2 h-2 rounded-full bg-amber-400"
                          title={summary.financeLabel}
                        />
                      )}
                      {isContactComplete && (
                        <span
                          className="w-2 h-2 rounded-full bg-emerald-500"
                          title="Contact complete"
                        />
                      )}
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-300 ${
                          isExpanded ? 'rotate-180 text-[#EA580C]' : ''
                        }`}
                        style={{ color: isExpanded ? '#EA580C' : 'var(--text-muted)' }}
                      />
                    </div>
                  </button>

                  {/* Smooth CSS Grid Push Accordion */}
                  <div className="accordion-grid" data-open={isExpanded ? 'true' : 'false'}>
                    <div className="accordion-inner">
                      <div
                        className="px-3.5 pb-3.5 pt-2.5 border-t space-y-3"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-card)',
                        }}
                      >
                        {/* University Email */}
                        <div
                          className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {t.batch.uniEmail}
                            </div>
                            <div
                              className="text-xs font-semibold truncate mt-0.5"
                              style={{
                                color: student.uniEmail
                                  ? 'var(--text-primary)'
                                  : 'var(--text-muted)',
                              }}
                            >
                              <span dir="ltr" className="inline-block">
                                {student.uniEmail || t.batch.notSet}
                              </span>
                            </div>
                          </div>
                          {student.uniEmail && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => copyText(student.uniEmail)}
                                className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1"
                                style={{
                                  backgroundColor: 'var(--accent-tint)',
                                  color: '#FB923C',
                                }}
                              >
                                <Copy className="w-3 h-3" />
                                <span>{t.batch.copy}</span>
                              </button>
                              <a
                                href={`mailto:${student.uniEmail}`}
                                className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1"
                                style={{
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                <Mail className="w-3 h-3" />
                                <span>{t.batch.mail}</span>
                              </a>
                            </div>
                          )}
                        </div>

                        {/* Personal Email */}
                        <div
                          className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {t.batch.personalEmail}
                            </div>
                            <div
                              className="text-xs font-semibold truncate mt-0.5"
                              style={{
                                color: student.personalEmail
                                  ? 'var(--text-primary)'
                                  : 'var(--text-muted)',
                              }}
                            >
                              <span dir="ltr" className="inline-block">
                                {student.personalEmail || t.batch.notSet}
                              </span>
                            </div>
                          </div>
                          {student.personalEmail && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => copyText(student.personalEmail)}
                                className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1"
                                style={{
                                  backgroundColor: 'var(--accent-tint)',
                                  color: '#FB923C',
                                }}
                              >
                                <Copy className="w-3 h-3" />
                                <span>{t.batch.copy}</span>
                              </button>
                              <a
                                href={`mailto:${student.personalEmail}`}
                                className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1"
                                style={{
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                <Mail className="w-3 h-3" />
                                <span>{t.batch.mail}</span>
                              </a>
                            </div>
                          )}
                        </div>

                        {/* Phone Number */}
                        <div
                          className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {t.batch.phone}
                            </div>
                            <div
                              className="text-xs font-bold tabular-nums mt-0.5"
                              style={{
                                color: student.phone ? 'var(--text-primary)' : 'var(--text-muted)',
                              }}
                            >
                              <span dir="ltr" className="inline-block">
                                {student.phone || t.batch.notSet}
                              </span>
                            </div>
                          </div>
                          {student.phone && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => copyText(student.phone)}
                                className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1"
                                style={{
                                  backgroundColor: 'var(--accent-tint)',
                                  color: '#FB923C',
                                }}
                              >
                                <Copy className="w-3 h-3" />
                                <span>{t.batch.copy}</span>
                              </button>
                              {telHref && (
                                <a
                                  href={telHref}
                                  className="min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1"
                                  style={{
                                    borderColor: 'var(--border-strong)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  <Phone className="w-3 h-3" />
                                  <span>{t.batch.call}</span>
                                </a>
                              )}
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-[11px] font-bold flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>{t.batch.whatsapp}</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 360° Live Summary Row + Edit Button */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-2 text-[11px] font-semibold tabular-nums flex-wrap">
                            <span
                              className="px-2.5 py-1 rounded-lg border"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--border-hairline)',
                              }}
                            >
                              {t.batch.absences}:{' '}
                              <strong className={summary.absences > 0 ? 'text-red-400' : ''}>
                                {summary.absences}
                              </strong>
                            </span>
                            <span
                              className="px-2.5 py-1 rounded-lg border"
                              style={{
                                backgroundColor: summary.isGroupLeader
                                  ? 'var(--accent-tint)'
                                  : 'var(--bg-elevated)',
                                borderColor: summary.isGroupLeader
                                  ? 'var(--accent-tint-border)'
                                  : 'var(--border-hairline)',
                              }}
                            >
                              {t.batch.group}:{' '}
                              <strong style={summary.isGroupLeader ? { color: '#FB923C' } : undefined}>
                                <bdi>{summary.groupLabel}</bdi>
                              </strong>
                            </span>
                            <span
                              className="px-2.5 py-1 rounded-lg border"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--border-hairline)',
                              }}
                            >
                              {t.batch.finance}:{' '}
                              <strong
                                className={
                                  summary.hasFinanceDue
                                    ? 'text-amber-400'
                                    : summary.financeLabel !== '—'
                                      ? 'text-emerald-400'
                                      : ''
                                }
                              >
                                {summary.financeLabel}
                              </strong>
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => onEditStudentClick(student)}
                            className="min-h-[36px] px-3 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
                            style={{ backgroundColor: '#EA580C' }}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t.batch.editData}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* C) TRACKING MODE (DUAL FAST TRACKER: ATTENDANCE & SUBMISSIONS) */
        <div className="space-y-3">
          {/* Sub-mode pill: Attendance vs Submissions */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div
              className="inline-flex p-1 rounded-xl border select-none"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setTrackingType('attendance');
                  setSelectedSessionId(null);
                }}
                className="min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors"
                style={{
                  backgroundColor:
                    trackingType === 'attendance' ? '#EA580C' : 'transparent',
                  color:
                    trackingType === 'attendance' ? '#FFFFFF' : 'var(--text-secondary)',
                }}
              >
                {t.tracking.attendanceType}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrackingType('submission');
                  setSelectedSessionId(null);
                }}
                className="min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors"
                style={{
                  backgroundColor:
                    trackingType === 'submission' ? '#EA580C' : 'transparent',
                  color:
                    trackingType === 'submission' ? '#FFFFFF' : 'var(--text-secondary)',
                }}
              >
                {t.tracking.submissionType}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setArchiveOpen(true)}
                className="min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Archive className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>
                  {t.tracking.archive} ({sessionsForType.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setNewSessionOpen(true)}
                className="min-h-[38px] px-3.5 rounded-xl text-xs font-bold text-white flex items-center gap-1"
                style={{ backgroundColor: '#EA580C' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.tracking.newSession.replace('+', '').trim()}</span>
              </button>
            </div>
          </div>

          {!activeSession ? (
            <div
              className="p-6 rounded-3xl border text-center space-y-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div
                className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Calendar className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold">{t.tracking.noSessionTitle}</h3>
                <p className="text-xs max-w-xs mx-auto" style={{ color: 'var(--text-muted)' }}>
                  {t.tracking.noSessionDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewSessionOpen(true)}
                className="min-h-[44px] px-5 rounded-2xl text-sm font-bold text-white"
                style={{ backgroundColor: '#EA580C' }}
              >
                {t.tracking.createSessionBtn}
              </button>
            </div>
          ) : (
            <>
              {/* Active Session Card + Speed Controls */}
              <div
                className="p-3.5 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold truncate">{activeSession.title}</div>
                    <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {[activeSession.subject, activeSession.dateISO].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold tabular-nums shrink-0">
                    <span className="text-emerald-400">
                      {trackingType === 'attendance' ? t.tracking.present : t.tracking.submitted}{' '}
                      {trackingStats.green}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>/</span>
                    <span className="text-red-400">
                      {trackingType === 'attendance' ? t.tracking.absent : t.tracking.pending}{' '}
                      {trackingStats.red}
                    </span>
                    {trackingType === 'attendance' && (
                      <>
                        <span style={{ color: 'var(--text-muted)' }}>/</span>
                        <span className="text-amber-400">
                          {t.tracking.excused} {trackingStats.yellow}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleMarkAllGreen}
                    className="flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
                    style={{ backgroundColor: '#16A34A' }}
                  >
                    <CheckCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {trackingType === 'attendance'
                        ? t.tracking.markAllPresent
                        : t.tracking.markAllSubmitted}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyTelegramList}
                    className="flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Send className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                    <span>
                      {trackingType === 'attendance'
                        ? t.tracking.copyTelegram
                        : t.tracking.copyPendingTelegram}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setFilterChip((prev) =>
                      prev === 'absentOrPending' ? 'all' : 'absentOrPending'
                    )
                  }
                  className="w-full min-h-[34px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  style={{
                    backgroundColor:
                      filterChip === 'absentOrPending' ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor:
                      filterChip === 'absentOrPending'
                        ? 'var(--accent-tint-border)'
                        : 'var(--border-hairline)',
                    color: filterChip === 'absentOrPending' ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  <span>{t.batch.filterAbsentOrPending}</span>
                </button>
              </div>

              {/* Single-Tap Student Tracking List */}
              <div className="space-y-1.5">
                {filteredStudents.map((student, idx) => {
                  const status = activeSession.records[student.id];

                  let badgeBg = 'rgba(128,128,128,0.12)';
                  let badgeColor = 'var(--text-muted)';
                  let badgeLabel: string =
                    trackingType === 'attendance' ? '—' : t.tracking.pending;

                  if (trackingType === 'attendance') {
                    if (status === 'present') {
                      badgeBg = 'rgba(22, 163, 74, 0.16)';
                      badgeColor = '#22C55E';
                      badgeLabel = t.tracking.present;
                    } else if (status === 'absent') {
                      badgeBg = 'rgba(220, 38, 38, 0.16)';
                      badgeColor = '#F87171';
                      badgeLabel = t.tracking.absent;
                    } else if (status === 'excused') {
                      badgeBg = 'rgba(217, 119, 6, 0.18)';
                      badgeColor = '#FBBF24';
                      badgeLabel = t.tracking.excused;
                    }
                  } else {
                    if (status === 'submitted') {
                      badgeBg = 'rgba(22, 163, 74, 0.16)';
                      badgeColor = '#22C55E';
                      badgeLabel = t.tracking.submitted;
                    } else {
                      badgeBg = 'rgba(220, 38, 38, 0.16)';
                      badgeColor = '#F87171';
                      badgeLabel = t.tracking.pending;
                    }
                  }

                  return (
                    <div
                      key={student.id}
                      className="rounded-2xl border flex items-center justify-between gap-2 overflow-hidden"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleTrackingTap(student.id)}
                        className="flex-1 min-h-[54px] px-3.5 py-2 flex items-center justify-between gap-2 text-start select-none"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-7 h-7 rounded-xl text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-sm font-bold truncate">{student.fullName}</span>
                        </div>

                        <span
                          className="px-3 py-1 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1"
                          style={{ backgroundColor: badgeBg, color: badgeColor }}
                        >
                          {(status === 'present' || status === 'submitted') && (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{badgeLabel}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPeekStudent(student)}
                        aria-label={`Info for ${student.fullName}`}
                        className="w-11 min-h-[54px] flex items-center justify-center border-s shrink-0"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal: Create Tracking Session */}
      <ModalSheet
        isOpen={newSessionOpen}
        onClose={() => setNewSessionOpen(false)}
        title={t.tracking.newSession.replace('+', '').trim()}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateSessionSubmit} className="p-5 space-y-3.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.tracking.sessionTitleLabel}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder={
                trackingType === 'attendance'
                  ? language === 'ar'
                    ? 'مثال: محاضرة الشبكات - الأسبوع 4'
                    : 'e.g. Networks Lecture 4'
                  : language === 'ar'
                    ? 'مثال: تسليم التقرير الأول'
                    : 'e.g. Lab Report 1'
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.tracking.sessionSubjectLabel}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={sessionSubject}
              onChange={(e) => setSessionSubject(e.target.value)}
              placeholder={language === 'ar' ? 'اسم المادة (اختياري)' : 'Subject (optional)'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.tracking.sessionDateLabel}
            </span>
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-2xl text-sm font-bold text-white"
            style={{ backgroundColor: '#EA580C' }}
          >
            {t.tracking.saveSession}
          </button>
        </form>
      </ModalSheet>

      {/* Modal: Past Sessions Archive */}
      <ModalSheet
        isOpen={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title={t.tracking.archiveTitle}
        maxWidthClass="max-w-md"
      >
        <div className="p-5 space-y-2.5">
          {sessionsForType.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <History className="w-7 h-7 mx-auto" style={{ color: 'var(--text-muted)' }} />
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {t.tracking.noArchive}
              </div>
            </div>
          ) : (
            sessionsForType.map((ses) => {
              const isSelected = activeSession?.id === ses.id;
              return (
                <div
                  key={ses.id}
                  className="p-3 rounded-2xl border flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor: isSelected ? '#EA580C' : 'var(--border-hairline)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSessionId(ses.id);
                      setArchiveOpen(false);
                    }}
                    className="flex-1 text-start min-w-0"
                  >
                    <div className="text-sm font-bold truncate">{ses.title}</div>
                    <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {[ses.subject, ses.dateISO].filter(Boolean).join(' · ')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteSession(ses.id);
                      if (selectedSessionId === ses.id) setSelectedSessionId(null);
                    }}
                    aria-label={t.tracking.deleteSession}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-red-400 hover:bg-red-500/10 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </ModalSheet>

      {/* Modal: Student Contact Peek inside Tracking Mode */}
      <ModalSheet
        isOpen={!!peekStudent}
        onClose={() => setPeekStudent(null)}
        title={peekStudent?.fullName}
        maxWidthClass="max-w-sm"
      >
        {peekStudent && (
          <div className="p-5 space-y-3 text-xs">
            <div>
              <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t.batch.uniEmail}
              </div>
              <div dir="ltr" className="font-bold mt-0.5 text-start">
                {peekStudent.uniEmail || t.batch.notSet}
              </div>
            </div>
            <div>
              <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t.batch.personalEmail}
              </div>
              <div dir="ltr" className="font-bold mt-0.5 text-start">
                {peekStudent.personalEmail || t.batch.notSet}
              </div>
            </div>
            <div>
              <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t.batch.phone}
              </div>
              <div dir="ltr" className="font-bold mt-0.5 text-start tabular-nums">
                {peekStudent.phone || t.batch.notSet}
              </div>
            </div>
            {peekStudent.phone && (
              <div className="flex items-center gap-2 pt-1">
                {formatTelHref(peekStudent.phone) && (
                  <a
                    href={formatTelHref(peekStudent.phone)}
                    className="flex-1 min-h-[40px] rounded-xl border font-bold flex items-center justify-center gap-1.5"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{t.batch.call}</span>
                  </a>
                )}
                {formatWhatsAppUrl(peekStudent.phone) && (
                  <a
                    href={formatWhatsAppUrl(peekStudent.phone)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[40px] rounded-xl bg-emerald-500/15 text-emerald-400 font-bold flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{t.batch.whatsapp}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </ModalSheet>
      {/* Modal: Batch Tools Sheet (Add Student / Copy University Emails) */}
      <ModalSheet
        isOpen={toolsSheetOpen}
        onClose={() => setToolsSheetOpen(false)}
        title={language === 'ar' ? 'أدوات سجل الدفعة' : 'Batch Directory Tools'}
        maxWidthClass="max-w-sm"
      >
        <div className="p-5 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setToolsSheetOpen(false);
              onAddStudentClick();
            }}
            className="w-full min-h-[48px] px-4 rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2"
            style={{ backgroundColor: '#EA580C' }}
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>{t.batch.emptyAddBtn}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              setToolsSheetOpen(false);
              await handleCopyAllUniEmails();
            }}
            className="w-full min-h-[48px] px-4 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Copy className="w-4 h-4 text-[#EA580C] shrink-0" />
            <span>{t.batch.copyUniEmails}</span>
          </button>
        </div>
      </ModalSheet>
    </div>
  );
};
