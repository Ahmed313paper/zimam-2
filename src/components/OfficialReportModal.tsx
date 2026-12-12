import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Disc3,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  Send,
  Share2,
  UserCheck,
} from 'lucide-react';
import {
  FinanceEvent,
  Language,
  OfficialHeader,
  ProjectSubject,
  Section,
  Student,
  TrackingSession,
  WalletTransaction,
} from '../types/zimam';
import {
  buildOfficialReportData,
  ReportStyleId,
  ReportTemplateId,
} from '../utils/officialReportData';
import {
  exportCanvasesToPDF,
  exportCanvasesToPNG,
  renderReportPagesToCanvases,
  shareReportCanvases,
} from '../utils/officialReportEngine';
import { ModalSheet } from './CustomUI';

interface OfficialReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  officialHeader: OfficialHeader;
  section: Section | undefined;
  students: Student[];
  sessions: TrackingSession[];
  projectSubjects: ProjectSubject[];
  financeEvents: FinanceEvent[];
  walletTransactions: WalletTransaction[];
  initialTemplate?: ReportTemplateId;
  initialSubjectId?: string | null;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning') => void;
}

export const OfficialReportModal: React.FC<OfficialReportModalProps> = ({
  isOpen,
  onClose,
  language,
  officialHeader,
  section,
  students,
  sessions,
  projectSubjects,
  financeEvents,
  walletTransactions,
  initialTemplate = 'attendance',
  initialSubjectId = null,
  onNotify,
}) => {
  const isAr = language === 'ar';

  // Template & Visual Style
  const [templateId, setTemplateId] = useState<ReportTemplateId>(initialTemplate);
  const [styleId, setStyleId] = useState<ReportStyleId>('academic');

  // Editable inline metadata before export
  const [subjectOverride, setSubjectOverride] = useState('');
  const [professorName, setProfessorName] = useState('');
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Template-specific controls
  const [selectedAttSessionId, setSelectedAttSessionId] = useState<string | null>(null);
  const [attendanceOnlyAbsent, setAttendanceOnlyAbsent] = useState(false);

  const [selectedSubSessionId, setSelectedSubSessionId] = useState<string | null>(null);
  const [submissionsOnlyPending, setSubmissionsOnlyPending] = useState(false);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(initialSubjectId);
  const [includeGradingColumn, setIncludeGradingColumn] = useState(false);
  const [wheelMinutesPerSlot, setWheelMinutesPerSlot] = useState(10);

  const [blankColCount, setBlankColCount] = useState<1 | 2 | 3>(3);
  const [blankColLabels, setBlankColLabels] = useState<string[]>(() =>
    isAr ? ['التوقيع', 'درجة السعي', 'ملاحظات'] : ['Signature', 'Grade', 'Notes']
  );

  const [selectedFinanceSource, setSelectedFinanceSource] = useState<string>('wallet');
  const [hideUnpaidNames, setHideUnpaidNames] = useState(true);

  // Rendered High-DPI pages & pagination preview state
  const canvasesRef = useRef<HTMLCanvasElement[]>([]);
  const [pagePreviewUrls, setPagePreviewUrls] = useState<string[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Sync defaults cleanly each time modal opens
  useEffect(() => {
    if (!isOpen) return;
    setTemplateId(initialTemplate);
    if (initialSubjectId) {
      setSelectedSubjectId(initialSubjectId);
    }
    setActivePageIndex(0);
    setSubjectOverride('');
  }, [isOpen, initialTemplate, initialSubjectId]);

  // Reset blank column defaults when language switches (if untouched/empty)
  useEffect(() => {
    setBlankColLabels((prev) => {
      if (prev.length === 3) return prev;
      return isAr ? ['التوقيع', 'درجة السعي', 'ملاحظات'] : ['Signature', 'Grade', 'Notes'];
    });
  }, [isAr]);

  const attSessions = useMemo(
    () => sessions.filter((s) => s.mode === 'attendance'),
    [sessions]
  );
  const subSessions = useMemo(
    () => sessions.filter((s) => s.mode === 'submission'),
    [sessions]
  );

  const activeSubjectIdResolved = useMemo(() => {
    if (selectedSubjectId && projectSubjects.some((s) => s.id === selectedSubjectId)) {
      return selectedSubjectId;
    }
    return projectSubjects[0]?.id || null;
  }, [selectedSubjectId, projectSubjects]);

  const activeBlankColumns = useMemo(
    () => blankColLabels.slice(0, blankColCount),
    [blankColLabels, blankColCount]
  );

  // Build document payload via pure data engine
  const doc = useMemo(() => {
    return buildOfficialReportData({
      language,
      templateId,
      section,
      students,
      sessions,
      projectSubjects,
      financeEvents,
      walletTransactions,
      selectedAttendanceSessionId: selectedAttSessionId,
      selectedSubmissionSessionId: selectedSubSessionId,
      selectedSubjectId: activeSubjectIdResolved,
      selectedFinanceSource,
      attendanceOnlyAbsent,
      submissionsOnlyPending,
      includeGradingColumn,
      wheelMinutesPerSlot,
      blankColumns: activeBlankColumns,
      hideUnpaidNames,
      subjectOverride,
      professorName,
      reportDate,
    });
  }, [
    language,
    templateId,
    section,
    students,
    sessions,
    projectSubjects,
    financeEvents,
    walletTransactions,
    selectedAttSessionId,
    selectedSubSessionId,
    activeSubjectIdResolved,
    selectedFinanceSource,
    attendanceOnlyAbsent,
    submissionsOnlyPending,
    includeGradingColumn,
    wheelMinutesPerSlot,
    activeBlankColumns,
    hideUnpaidNames,
    subjectOverride,
    professorName,
    reportDate,
  ]);

  // Render High-DPI canvases whenever doc, style, or header changes
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setRendering(true);

    renderReportPagesToCanvases({
      doc,
      styleId,
      officialHeader,
      section,
      language,
    })
      .then((canvases) => {
        if (cancelled) return;
        canvasesRef.current = canvases;
        const urls = canvases.map((c) => c.toDataURL('image/png'));
        setPagePreviewUrls(urls);
        setActivePageIndex((prev) => (prev >= urls.length ? 0 : prev));
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, doc, styleId, officialHeader, section, language]);

  const templates: {
    id: ReportTemplateId;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'attendance', label: isAr ? 'الحضور والغياب' : 'Attendance', Icon: UserCheck },
    { id: 'projects', label: isAr ? 'مجاميع المشاريع' : 'Project Groups', Icon: FolderKanban },
    { id: 'wheel', label: isAr ? 'ترتيب التقديم' : 'Presentation Order', Icon: Disc3 },
    { id: 'submissions', label: isAr ? 'التسليمات' : 'Submissions', Icon: FileCheck2 },
    { id: 'blankRoster', label: isAr ? 'قائمة فارغة' : 'Blank Roster', Icon: FileSpreadsheet },
    { id: 'finance', label: isAr ? 'الشفافية المالية' : 'Finance Card', Icon: Layers },
  ];

  const styles: { id: ReportStyleId; label: string }[] = [
    { id: 'classic', label: isAr ? 'رسمي طباعي' : 'Classic B&W' },
    { id: 'academic', label: isAr ? 'أكاديمي حديث' : 'Modern Academic' },
    { id: 'mobile', label: isAr ? 'نسخة الهاتف' : 'Mobile Card' },
  ];

  const baseFileName = `zimam-${templateId}-${reportDate || new Date().toISOString().slice(0, 10)}`;

  const handleExportPDF = async () => {
    if (canvasesRef.current.length === 0 || exporting) return;
    setExporting(true);
    try {
      exportCanvasesToPDF(canvasesRef.current, baseFileName);
      onNotify(
        isAr ? 'تم تصدير ملف PDF بصيغة A4 بنجاح' : 'A4 PDF exported successfully',
        'success'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportPNG = async () => {
    if (canvasesRef.current.length === 0 || exporting) return;
    setExporting(true);
    try {
      exportCanvasesToPNG(canvasesRef.current, baseFileName);
      onNotify(
        isAr ? 'تم حفظ صورة التقرير عالية الدقة' : 'High-DPI PNG image saved',
        'success'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    if (canvasesRef.current.length === 0 || exporting) return;
    setExporting(true);
    try {
      const result = await shareReportCanvases(canvasesRef.current, doc, baseFileName);
      onNotify(
        result === 'shared'
          ? isAr
            ? 'تمت مشاركة الكشف بنجاح'
            : 'Report shared'
          : isAr
            ? 'تم حفظ صور التقرير للمشاركة الفورية'
            : 'Report image saved for sharing',
        'success'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleCopyTelegram = async () => {
    await navigator.clipboard?.writeText(doc.telegramSummary);
    onNotify(
      isAr ? 'تم نسخ ملخص التقرير الجاهز لتليغرام' : 'Telegram summary copied',
      'success'
    );
  };

  const totalPages = pagePreviewUrls.length;
  const activePreviewUrl = pagePreviewUrls[activePageIndex] || '';

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isAr ? 'استوديو التقارير الرسمية' : 'Official Reports Studio'}
      subtitle={
        isAr
          ? 'توليد كشوفات رسمية عالية الدقة (PDF A4 / PNG / مشاركة)'
          : 'High-DPI Printable A4 PDF, PNG & Mobile Cards'
      }
      maxWidthClass="max-w-3xl"
    >
      <div className="p-4 sm:p-5 space-y-3.5">
        {/* 1. 6 Template Selector Pills */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
            {isAr ? 'اختر نموذج الكشف الرسمي:' : 'Select Official Template:'}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap no-scrollbar pb-0.5 select-none">
            {templates.map(({ id, label, Icon }) => {
              const active = templateId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTemplateId(id);
                    setActivePageIndex(0);
                  }}
                  className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 whitespace-nowrap flex items-center gap-1.5 transition-colors"
                  style={{
                    backgroundColor: active ? '#EA580C' : 'var(--bg-elevated)',
                    borderColor: active ? '#EA580C' : 'var(--border-hairline)',
                    color: active ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 3 Output Style Pills + Telegram Summary Button */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {styles.map((st) => {
              const active = styleId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStyleId(st.id)}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor: active ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                    color: active ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  {st.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCopyTelegram}
            className="min-h-[34px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Send className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>{isAr ? 'نسخ نص ملخص لتليغرام' : 'Copy Telegram Text'}</span>
          </button>
        </div>

        {/* 3. Editable Metadata Strip (Subject, Professor, Date) */}
        <div
          className="p-3 rounded-2xl border grid grid-cols-1 sm:grid-cols-3 gap-2"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <label className="block space-y-1">
            <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'المادة (في الترويسة)' : 'Subject (Header)'}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={subjectOverride}
              onChange={(e) => setSubjectOverride(e.target.value)}
              placeholder={doc.metaSubject === '—' ? (isAr ? 'اكتب اسم المادة...' : 'Subject...') : doc.metaSubject}
              className="w-full min-h-[36px] px-2.5 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'اسم أستاذ المادة' : 'Instructor Name'}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={professorName}
              onChange={(e) => setProfessorName(e.target.value)}
              placeholder={isAr ? 'د. / أ. ...' : 'Prof. ...'}
              className="w-full min-h-[36px] px-2.5 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'التاريخ' : 'Report Date'}
            </span>
            <input
              type="text"
              autoComplete="off"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="w-full min-h-[36px] px-2.5 rounded-xl border text-xs tabular-nums outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>
        </div>

        {/* 4. Template-Specific Contextual Controls (Custom Pickers — NO native <select>) */}
        <div
          className="p-3 rounded-2xl border space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {templateId === 'attendance' && (
            <>
              {attSessions.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'الجلسة:' : 'Session:'}
                  </span>
                  {attSessions.map((ses) => {
                    const active = (selectedAttSessionId || attSessions[0]?.id) === ses.id;
                    return (
                      <button
                        key={ses.id}
                        type="button"
                        onClick={() => setSelectedAttSessionId(ses.id)}
                        className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-card)',
                          borderColor: active ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                          color: active ? '#FB923C' : 'var(--text-secondary)',
                        }}
                      >
                        {ses.title}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setAttendanceOnlyAbsent(false)}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: !attendanceOnlyAbsent ? '#EA580C' : 'var(--bg-card)',
                    borderColor: !attendanceOnlyAbsent ? '#EA580C' : 'var(--border-hairline)',
                    color: !attendanceOnlyAbsent ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isAr ? 'الكشف الكامل للدفعة' : 'Full Batch Roster'}
                </button>
                <button
                  type="button"
                  onClick={() => setAttendanceOnlyAbsent(true)}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: attendanceOnlyAbsent ? '#EA580C' : 'var(--bg-card)',
                    borderColor: attendanceOnlyAbsent ? '#EA580C' : 'var(--border-hairline)',
                    color: attendanceOnlyAbsent ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isAr ? 'الغائبون والمجازون فقط' : 'Absent & Excused Only'}
                </button>
              </div>
            </>
          )}

          {templateId === 'projects' && (
            <>
              {projectSubjects.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'المادة:' : 'Subject:'}
                  </span>
                  {projectSubjects.map((subj) => {
                    const active = activeSubjectIdResolved === subj.id;
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => setSelectedSubjectId(subj.id)}
                        className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-card)',
                          borderColor: active ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                          color: active ? '#FB923C' : 'var(--text-secondary)',
                        }}
                      >
                        {subj.subjectName}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setIncludeGradingColumn((v) => !v)}
                className="min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2"
                style={{
                  backgroundColor: includeGradingColumn ? 'var(--accent-tint)' : 'var(--bg-card)',
                  borderColor: includeGradingColumn ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                  color: includeGradingColumn ? '#FB923C' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="w-4 h-4 rounded-sm border flex items-center justify-center text-[10px]"
                  style={{
                    backgroundColor: includeGradingColumn ? '#EA580C' : 'transparent',
                    borderColor: includeGradingColumn ? '#EA580C' : 'var(--border-strong)',
                    color: '#FFFFFF',
                  }}
                >
                  {includeGradingColumn ? '✓' : ''}
                </span>
                <span>
                  {isAr
                    ? 'إضافة عمود الدرجة والملاحظات للأستاذ'
                    : 'Include Grade & Instructor Notes Columns'}
                </span>
              </button>
            </>
          )}

          {templateId === 'wheel' && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {projectSubjects.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'المادة:' : 'Subject:'}
                  </span>
                  {projectSubjects.map((subj) => {
                    const active = activeSubjectIdResolved === subj.id;
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => setSelectedSubjectId(subj.id)}
                        className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-card)',
                          borderColor: active ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                          color: active ? '#FB923C' : 'var(--text-secondary)',
                        }}
                      >
                        {subj.subjectName}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? 'الوقت للعرض:' : 'Slot:'}
                </span>
                {[5, 10, 15, 20].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setWheelMinutesPerSlot(m)}
                    className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: wheelMinutesPerSlot === m ? '#EA580C' : 'var(--bg-card)',
                      borderColor: wheelMinutesPerSlot === m ? '#EA580C' : 'var(--border-hairline)',
                      color: wheelMinutesPerSlot === m ? '#FFFFFF' : 'var(--text-secondary)',
                    }}
                  >
                    {isAr ? `${m} د` : `${m}m`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {templateId === 'submissions' && (
            <>
              {subSessions.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="text-[11px] font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'الواجب / التقرير:' : 'Assignment:'}
                  </span>
                  {subSessions.map((ses) => {
                    const active = (selectedSubSessionId || subSessions[0]?.id) === ses.id;
                    return (
                      <button
                        key={ses.id}
                        type="button"
                        onClick={() => setSelectedSubSessionId(ses.id)}
                        className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-card)',
                          borderColor: active ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                          color: active ? '#FB923C' : 'var(--text-secondary)',
                        }}
                      >
                        {ses.title}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSubmissionsOnlyPending(false)}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: !submissionsOnlyPending ? '#EA580C' : 'var(--bg-card)',
                    borderColor: !submissionsOnlyPending ? '#EA580C' : 'var(--border-hairline)',
                    color: !submissionsOnlyPending ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isAr ? 'الكشف الكامل' : 'Full Roster'}
                </button>
                <button
                  type="button"
                  onClick={() => setSubmissionsOnlyPending(true)}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: submissionsOnlyPending ? '#EA580C' : 'var(--bg-card)',
                    borderColor: submissionsOnlyPending ? '#EA580C' : 'var(--border-hairline)',
                    color: submissionsOnlyPending ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isAr ? 'المتأخرون فقط' : 'Pending Only'}
                </button>
              </div>
            </>
          )}

          {templateId === 'blankRoster' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? 'عدد الأعمدة الفارغة:' : 'Blank Columns:'}
                </span>
                {([1, 2, 3] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setBlankColCount(cnt)}
                    className="min-h-[30px] px-3 rounded-lg border text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: blankColCount === cnt ? '#EA580C' : 'var(--bg-card)',
                      borderColor: blankColCount === cnt ? '#EA580C' : 'var(--border-hairline)',
                      color: blankColCount === cnt ? '#FFFFFF' : 'var(--text-secondary)',
                    }}
                  >
                    {cnt}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {Array.from({ length: blankColCount }).map((_, idx) => (
                  <input
                    key={idx}
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={blankColLabels[idx] || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBlankColLabels((prev) => {
                        const next = [...prev];
                        next[idx] = val;
                        return next;
                      });
                    }}
                    placeholder={`${isAr ? 'عنوان العمود' : 'Column'} ${idx + 1}`}
                    className="w-full min-h-[34px] px-2.5 rounded-xl border text-xs font-semibold outline-none focus:ring-2 focus:ring-[#EA580C]"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {templateId === 'finance' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedFinanceSource('wallet')}
                  className="min-h-[32px] px-3 rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor:
                      selectedFinanceSource === 'wallet' ? '#EA580C' : 'var(--bg-card)',
                    borderColor:
                      selectedFinanceSource === 'wallet' ? '#EA580C' : 'var(--border-hairline)',
                    color: selectedFinanceSource === 'wallet' ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {isAr ? 'صندوق الدفعة الكامل' : 'Full Class Wallet'}
                </button>
                {financeEvents.map((ev) => {
                  const active = selectedFinanceSource === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedFinanceSource(ev.id)}
                      className="min-h-[32px] px-3 rounded-lg border text-[11px] font-bold shrink-0 whitespace-nowrap"
                      style={{
                        backgroundColor: active ? '#EA580C' : 'var(--bg-card)',
                        borderColor: active ? '#EA580C' : 'var(--border-hairline)',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      {ev.title}
                    </button>
                  );
                })}
              </div>

              {selectedFinanceSource !== 'wallet' && (
                <button
                  type="button"
                  onClick={() => setHideUnpaidNames((v) => !v)}
                  className="min-h-[36px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2"
                  style={{
                    backgroundColor: hideUnpaidNames ? 'var(--accent-tint)' : 'var(--bg-card)',
                    borderColor: hideUnpaidNames
                      ? 'var(--accent-tint-border)'
                      : 'var(--border-hairline)',
                    color: hideUnpaidNames ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  {hideUnpaidNames ? (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {isAr
                      ? 'إخفاء أسماء غير الدافعين (للنشر العام)'
                      : 'Hide Unpaid Student Names (Public Safe)'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        {/* 5. High-DPI Live Canvas Preview Viewport (Pure Crisp #FFFFFF Paper) */}
        <div
          className="rounded-2xl border p-3 sm:p-4 space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <FileText className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>
                {isAr
                  ? styleId === 'mobile'
                    ? 'معاينة بطاقة الهاتف عالية الدقة'
                    : 'معاينة وثيقة A4 الطباعية'
                  : styleId === 'mobile'
                    ? 'Mobile Card High-DPI Preview'
                    : 'A4 Document High-DPI Preview'}
              </span>
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activePageIndex <= 0}
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous page"
                  className="w-7 h-7 rounded-lg border flex items-center justify-center disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {isAr ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                </button>
                <span className="font-bold tabular-nums text-[11px]" style={{ color: '#FB923C' }}>
                  {isAr
                    ? `صفحة ${activePageIndex + 1} من ${totalPages}`
                    : `Page ${activePageIndex + 1} of ${totalPages}`}
                </span>
                <button
                  type="button"
                  disabled={activePageIndex >= totalPages - 1}
                  onClick={() => setActivePageIndex((i) => Math.min(totalPages - 1, i + 1))}
                  aria-label="Next page"
                  className="w-7 h-7 rounded-lg border flex items-center justify-center disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {isAr ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
          </div>

          <div
            data-testid="report-preview-frame"
            className="w-full max-h-[34dvh] overflow-y-auto rounded-xl bg-zinc-200/80 p-2 sm:p-3 flex justify-center items-start"
          >
            {rendering && !activePreviewUrl ? (
              <div className="w-full h-56 rounded-lg bg-white animate-pulse flex items-center justify-center text-xs font-bold text-zinc-500">
                {isAr ? 'جاري رسم الكشف بدقة عالية...' : 'Rendering High-DPI sheet...'}
              </div>
            ) : activePreviewUrl ? (
              <img
                src={activePreviewUrl}
                alt={doc.title}
                data-testid="report-preview-image"
                className={`bg-white shadow-lg rounded-md h-auto ${
                  styleId === 'mobile' ? 'max-w-[380px] w-full' : 'max-w-[540px] w-full'
                }`}
              />
            ) : null}
          </div>
        </div>

        {/* 6. 3 Primary Export Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            disabled={exporting || pagePreviewUrls.length === 0}
            onClick={handleExportPDF}
            className="min-h-[46px] px-3 rounded-2xl text-xs sm:text-sm font-extrabold text-white flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
            style={{ backgroundColor: '#EA580C' }}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{isAr ? 'تصدير PDF (A4)' : 'Export PDF (A4)'}</span>
          </button>

          <button
            type="button"
            disabled={exporting || pagePreviewUrls.length === 0}
            onClick={handleExportPNG}
            className="min-h-[46px] px-3 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <ImageIcon className="w-4 h-4 text-[#EA580C] shrink-0" />
            <span>{isAr ? 'حفظ كصورة PNG' : 'Save PNG'}</span>
          </button>

          <button
            type="button"
            disabled={exporting || pagePreviewUrls.length === 0}
            onClick={handleShare}
            className="min-h-[46px] px-3 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Share2 className="w-4 h-4 text-[#EA580C] shrink-0" />
            <span>{isAr ? 'مشاركة فورية' : 'Share Now'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <Copy className="w-3.5 h-3.5 shrink-0 text-[#EA580C]" />
          <span>
            {isAr
              ? 'يمكنك تعديل اسم الجامعة والشعار الدائم من تبويب الإعدادات ← ترويسة التقارير الرسمية.'
              : 'Configure permanent University Name & Logo in Settings → Official Reports Header.'}
          </span>
        </div>
      </div>
    </ModalSheet>
  );
};
