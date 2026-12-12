import {
  FinanceEvent,
  Language,
  ProjectSubject,
  Section,
  Student,
  TrackingSession,
  WalletTransaction,
} from '../types/zimam';
import {
  computeEventStats,
  computeWalletBalance,
  formatCurrencyIQD,
} from './financeLogic';
import { getUnassignedStudents } from './projectsLogic';

export type ReportTemplateId =
  | 'attendance'
  | 'projects'
  | 'wheel'
  | 'submissions'
  | 'blankRoster'
  | 'finance';

export type ReportStyleId = 'classic' | 'academic' | 'mobile';

export interface ReportTableColumn {
  key: string;
  label: string;
  widthWeight: number;
  align?: 'start' | 'center' | 'end';
}

export interface ReportKpiItem {
  label: string;
  value: string;
  tone?: 'neutral' | 'green' | 'red' | 'amber' | 'orange';
}

export interface ReportCell {
  text: string;
  badgeTone?: 'green' | 'red' | 'amber' | 'orange' | 'neutral';
  bold?: boolean;
}

export type ReportTableRow = Record<string, ReportCell>;

export interface ReportBuildOptions {
  language: Language;
  templateId: ReportTemplateId;
  section?: Section;
  students: Student[];
  sessions: TrackingSession[];
  projectSubjects: ProjectSubject[];
  financeEvents: FinanceEvent[];
  walletTransactions: WalletTransaction[];
  selectedAttendanceSessionId?: string | null;
  selectedSubmissionSessionId?: string | null;
  selectedSubjectId?: string | null;
  selectedFinanceSource?: 'wallet' | string;
  attendanceOnlyAbsent?: boolean;
  submissionsOnlyPending?: boolean;
  includeGradingColumn?: boolean;
  wheelMinutesPerSlot?: number;
  blankColumns?: string[];
  hideUnpaidNames?: boolean;
  subjectOverride?: string;
  professorName?: string;
  reportDate?: string;
  rowsPerPage?: number;
}

export interface ReportProjectGroupBlock {
  groupId: string;
  label: string;
  projectName: string;
  leaderName: string | null;
  memberCount: number;
  presented?: boolean;
  rows: ReportTableRow[];
}

export interface PaginatedProjectGroupSlice {
  block: ReportProjectGroupBlock;
  rows: ReportTableRow[];
  isContinuation: boolean;
}

export interface BuiltReportDocument {
  templateId: ReportTemplateId;
  title: string;
  subtitle: string;
  metaSubject: string;
  metaProfessor: string;
  metaDate: string;
  kpis: ReportKpiItem[];
  columns: ReportTableColumn[];
  rows: ReportTableRow[];
  pages: ReportTableRow[][];
  projectGroups?: ReportProjectGroupBlock[];
  telegramSummary: string;
  showSignatureBox: boolean;
  emptyNotice?: string;
}

export const DEFAULT_ROWS_PER_PAGE = 28;

export const A4_PAGE_WIDTH = 1240;
export const A4_PAGE_HEIGHT = 1754;
export const A4_FOOTER_SAFE_ZONE = 140;
export const A4_FOOTER_OFFSET_FROM_BOTTOM = 135;
export const A4_TABLE_BOTTOM_MARGIN = 30;
export const A4_ROW_HEIGHT = 44;

export const PROJECT_GROUP_BLOCK_GAP = 28;
export const PROJECT_GROUP_HEADER_HEIGHT = 50;
export const PROJECT_GROUP_SUBHEAD_HEIGHT = 36;
export const PROJECT_GROUP_MIN_ROWS_TO_START = 2;

export function computeA4PageCapacities(hasKpis: boolean): {
  footerTopY: number;
  maxTableBottomY: number;
  page1TableBodyStartY: number;
  contTableBodyStartY: number;
  page1Rows: number;
  continuationRows: number;
} {
  const footerTopY = A4_PAGE_HEIGHT - A4_FOOTER_OFFSET_FROM_BOTTOM; // 1619
  const maxTableBottomY = footerTopY - A4_TABLE_BOTTOM_MARGIN; // 1589

  // Page 1: topPad(48) + topHeader(190) + gap(20) + titleBanner(104) + gap(18) + [kpi(88)+gap(20)] + thead(52)
  const page1TableBodyStartY =
    48 + 190 + 20 + 104 + 18 + (hasKpis ? 88 + 20 : 0) + 52;
  // Continuation pages 2+: topPad(48) + compactHeader(66) + gap(20) + thead(52)
  const contTableBodyStartY = 48 + 66 + 20 + 52;

  const page1Rows = Math.max(
    1,
    Math.floor((maxTableBottomY - page1TableBodyStartY) / A4_ROW_HEIGHT)
  );
  const continuationRows = Math.max(
    1,
    Math.floor((maxTableBottomY - contTableBodyStartY) / A4_ROW_HEIGHT)
  );

  return {
    footerTopY,
    maxTableBottomY,
    page1TableBodyStartY,
    contTableBodyStartY,
    page1Rows,
    continuationRows,
  };
}

/**
 * Smart A4 pagination for Template 2 ("كشف مجاميع المشاريع"):
 * Guarantees at least header + subhead + first 2 members fit above maxTableBottomY
 * before starting a group block on a page, and enforces a 28px vertical gap between blocks.
 */
export function paginateProjectGroupBlocks(params: {
  blocks: ReportProjectGroupBlock[];
  page1StartY: number;
  contStartY: number;
  maxBottomY: number;
  groupHeaderH?: number;
  subHeadH?: number;
  rowH?: number;
  blockGap?: number;
}): PaginatedProjectGroupSlice[][] {
  const {
    blocks,
    page1StartY,
    contStartY,
    maxBottomY,
    groupHeaderH = PROJECT_GROUP_HEADER_HEIGHT,
    subHeadH = PROJECT_GROUP_SUBHEAD_HEIGHT,
    rowH = A4_ROW_HEIGHT,
    blockGap = PROJECT_GROUP_BLOCK_GAP,
  } = params;

  if (blocks.length === 0) return [[]];

  const pages: PaginatedProjectGroupSlice[][] = [[]];
  let curPageIdx = 0;
  let curY = page1StartY;

  const startNextPage = () => {
    pages.push([]);
    curPageIdx += 1;
    curY = contStartY;
  };

  for (const block of blocks) {
    const totalRows = block.rows.length;
    const minRowsNeeded = Math.min(PROJECT_GROUP_MIN_ROWS_TO_START, Math.max(1, totalRows));
    const minBlockHeight = groupHeaderH + subHeadH + minRowsNeeded * rowH;

    // Add 28px gap if there is already a group block on this page
    const gapBefore = pages[curPageIdx].length > 0 ? blockGap : 0;

    if (pages[curPageIdx].length > 0 && curY + gapBefore + minBlockHeight > maxBottomY) {
      startNextPage();
    } else {
      curY += gapBefore;
    }

    if (totalRows === 0) {
      pages[curPageIdx].push({
        block,
        rows: [],
        isContinuation: false,
      });
      curY += groupHeaderH + rowH;
      continue;
    }

    let cursor = 0;
    let isContinuation = false;

    while (cursor < totalRows) {
      if (isContinuation) {
        startNextPage();
      } else if (pages[curPageIdx].length > 0 && curY + minBlockHeight > maxBottomY) {
        startNextPage();
      }

      const availableForRows = maxBottomY - (curY + groupHeaderH + subHeadH);
      const maxRowsHere = Math.max(1, Math.floor(availableForRows / rowH));
      const sliceRows = block.rows.slice(cursor, cursor + maxRowsHere);

      pages[curPageIdx].push({
        block,
        rows: sliceRows,
        isContinuation,
      });

      curY += groupHeaderH + subHeadH + sliceRows.length * rowH;
      cursor += sliceRows.length;
      isContinuation = true;
    }
  }

  return pages;
}

export function paginateRows<T>(
  rows: T[],
  rowsPerPage: number = DEFAULT_ROWS_PER_PAGE
): T[][] {
  const safePerPage = Math.max(1, Math.floor(rowsPerPage));
  if (rows.length === 0) return [[]];
  const pages: T[][] = [];
  for (let i = 0; i < rows.length; i += safePerPage) {
    pages.push(rows.slice(i, i + safePerPage));
  }
  return pages;
}

export function paginateRowsForPages<T>(
  rows: T[],
  firstPageCapacity: number,
  continuationPageCapacity: number
): T[][] {
  const safeFirst = Math.max(1, Math.floor(firstPageCapacity));
  const safeCont = Math.max(1, Math.floor(continuationPageCapacity));
  if (rows.length === 0) return [[]];
  const pages: T[][] = [];
  pages.push(rows.slice(0, safeFirst));
  for (let i = safeFirst; i < rows.length; i += safeCont) {
    pages.push(rows.slice(i, i + safeCont));
  }
  return pages;
}

export function buildOfficialReportData(opts: ReportBuildOptions): BuiltReportDocument {
  const {
    language,
    templateId,
    section,
    students,
    sessions,
    projectSubjects,
    financeEvents,
    walletTransactions,
    selectedAttendanceSessionId,
    selectedSubmissionSessionId,
    selectedSubjectId,
    selectedFinanceSource = 'wallet',
    attendanceOnlyAbsent = false,
    submissionsOnlyPending = false,
    includeGradingColumn = false,
    wheelMinutesPerSlot = 10,
    blankColumns = language === 'ar'
      ? ['التوقيع', 'درجة السعي', 'ملاحظات']
      : ['Signature', 'Grade', 'Notes'],
    hideUnpaidNames = true,
    subjectOverride = '',
    professorName = '',
    reportDate = new Date().toISOString().slice(0, 10),
    rowsPerPage,
  } = opts;

  const paginateDocRows = (rows: ReportTableRow[], kpiCount: number): ReportTableRow[][] => {
    if (rowsPerPage !== undefined) {
      return paginateRows(rows, rowsPerPage);
    }
    const { page1Rows, continuationRows } = computeA4PageCapacities(kpiCount > 0);
    return paginateRowsForPages(rows, page1Rows, continuationRows);
  };

  const isAr = language === 'ar';
  const studentsById = new Map<string, Student>();
  for (const s of students) studentsById.set(s.id, s);

  const sectionLabel = section?.name || (isAr ? 'الشعبة الرئيسية' : 'Main Section');

  // 1. ATTENDANCE REPORT
  if (templateId === 'attendance') {
    const attSessions = sessions.filter((s) => s.mode === 'attendance');
    const session =
      attSessions.find((s) => s.id === selectedAttendanceSessionId) || attSessions[0] || null;

    let present = 0;
    let absent = 0;
    let excused = 0;
    const rows: ReportTableRow[] = [];

    if (session) {
      for (const st of students) {
        const rec = session.records[st.id];
        if (rec === 'present') present += 1;
        else if (rec === 'absent') absent += 1;
        else if (rec === 'excused') excused += 1;
      }

      const targetStudents = attendanceOnlyAbsent
        ? students.filter((st) => {
            const rec = session.records[st.id];
            return rec === 'absent' || rec === 'excused';
          })
        : students;

      targetStudents.forEach((st, idx) => {
        const rec = session.records[st.id];
        const totalAbsences = attSessions.filter(
          (ses) => ses.records[st.id] === 'absent'
        ).length;

        const statusCell: ReportCell =
          rec === 'present'
            ? { text: isAr ? 'حاضر ✓' : 'Present ✓', badgeTone: 'green', bold: true }
            : rec === 'absent'
              ? { text: isAr ? 'غائب ✗' : 'Absent ✗', badgeTone: 'red', bold: true }
              : rec === 'excused'
                ? { text: isAr ? 'مجاز' : 'Excused', badgeTone: 'amber', bold: true }
                : { text: '—', badgeTone: 'neutral' };

        rows.push({
          idx: { text: String(idx + 1) },
          name: { text: st.fullName, bold: true },
          status: statusCell,
          totalAbs: {
            text: String(totalAbsences),
            badgeTone: totalAbsences > 0 ? 'red' : 'neutral',
          },
          notes: { text: st.notes || '' },
        });
      });
    }

    const total = students.length;
    const rate = total > 0 ? Math.round(((present + excused) / total) * 100) : 0;

    const absentNames = session
      ? students
          .filter((s) => session.records[s.id] === 'absent')
          .map((s, i) => `${i + 1}. ${s.fullName}`)
      : [];
    const telegramSummary = session
      ? [
          isAr
            ? `📋 كشف الحضور — ${session.title}`
            : `📋 Attendance — ${session.title}`,
          `${sectionLabel} • ${session.dateISO}`,
          isAr
            ? `الحضور: ${present}/${total} (${rate}%) | الغائبون: ${absent} | المجازون: ${excused}`
            : `Present: ${present}/${total} (${rate}%) | Absent: ${absent} | Excused: ${excused}`,
          ...(absentNames.length > 0
            ? [
                isAr ? 'الطلبة الغائبون:' : 'Absent Students:',
                ...absentNames,
              ]
            : [isAr ? 'لا يوجد غيابات ✓' : 'Zero absences ✓']),
        ].join('\n')
      : isAr
        ? 'لا توجد جلسة حضور مسجلة بعد.'
        : 'No attendance session recorded yet.';

    return {
      templateId,
      title: isAr ? 'كشف الحضور والغياب' : 'Attendance & Absence Report',
      subtitle: session ? session.title : sectionLabel,
      metaSubject: subjectOverride || session?.subject || '—',
      metaProfessor: professorName || '—',
      metaDate: reportDate || session?.dateISO || '',
      kpis: [
        { label: isAr ? 'العدد الكلي' : 'Total', value: String(total), tone: 'neutral' },
        { label: isAr ? 'الحاضرون' : 'Present', value: String(present), tone: 'green' },
        { label: isAr ? 'الغائبون' : 'Absent', value: String(absent), tone: 'red' },
        { label: isAr ? 'المجازون' : 'Excused', value: String(excused), tone: 'amber' },
        { label: isAr ? 'نسبة الحضور' : 'Rate', value: `${rate}%`, tone: 'orange' },
      ],
      columns: [
        { key: 'idx', label: '#', widthWeight: 0.45, align: 'center' },
        { key: 'name', label: isAr ? 'اسم الطالب' : 'Student Name', widthWeight: 2.8, align: 'start' },
        { key: 'status', label: isAr ? 'الحالة' : 'Status', widthWeight: 1.1, align: 'center' },
        {
          key: 'totalAbs',
          label: isAr ? 'الغيابات التراكمية' : 'Total Absences',
          widthWeight: 1.0,
          align: 'center',
        },
        { key: 'notes', label: isAr ? 'ملاحظات' : 'Notes', widthWeight: 1.3, align: 'start' },
      ],
      rows,
      pages: paginateDocRows(rows, 5),
      telegramSummary,
      showSignatureBox: true,
      emptyNotice: !session
        ? isAr
          ? 'أنشئ جلسة حضور في تبويب الدفعة أولاً لتوليد الكشف.'
          : 'Create an attendance session in Batch tab first.'
        : rows.length === 0
          ? isAr
            ? 'لا يوجد غائبون أو مجازون في هذه الجلسة.'
            : 'No absentees or excused students in this session.'
          : undefined,
    };
  }

  // 2. PROJECT GROUPS REPORT
  if (templateId === 'projects') {
    const subject =
      projectSubjects.find((s) => s.id === selectedSubjectId) || projectSubjects[0] || null;
    const rows: ReportTableRow[] = [];
    const projectGroups: ReportProjectGroupBlock[] = [];
    let assignedCount = 0;
    let leadersCount = 0;
    let unassignedCount = students.length;

    if (subject) {
      unassignedCount = getUnassignedStudents(students, subject.groups).length;
      for (const grp of subject.groups) {
        const leaderStudent =
          grp.leaderId && studentsById.has(grp.leaderId)
            ? studentsById.get(grp.leaderId)!
            : null;
        if (leaderStudent) leadersCount += 1;
        const members = grp.memberIds
          .map((id) => studentsById.get(id))
          .filter((s): s is Student => !!s);

        const groupRows: ReportTableRow[] = [];

        members.forEach((m, mIdx) => {
          assignedCount += 1;
          const isLeader = grp.leaderId === m.id;
          const row: ReportTableRow = {
            idx: { text: String(mIdx + 1) },
            group: {
              text: grp.projectName ? `${grp.label} — ${grp.projectName}` : grp.label,
              bold: true,
            },
            student: {
              text: m.fullName,
              bold: isLeader,
            },
            role: isLeader
              ? { text: isAr ? 'القائد 👑' : 'Leader 👑', badgeTone: 'orange', bold: true }
              : { text: isAr ? 'عضو' : 'Member', badgeTone: 'neutral' },
          };
          if (includeGradingColumn) {
            row.grade = { text: '' };
            row.profNotes = { text: '' };
          }
          groupRows.push(row);
          rows.push({
            ...row,
            idx: { text: String(rows.length + 1) },
          });
        });

        projectGroups.push({
          groupId: grp.id,
          label: grp.label,
          projectName: grp.projectName,
          leaderName: leaderStudent?.fullName || null,
          memberCount: members.length,
          presented: !!grp.presented,
          rows: groupRows,
        });
      }
    }

    const columns: ReportTableColumn[] = [
      { key: 'idx', label: '#', widthWeight: 0.45, align: 'center' },
      {
        key: 'group',
        label: isAr ? 'المجموعة / المشروع' : 'Group / Project',
        widthWeight: 2.0,
        align: 'start',
      },
      { key: 'student', label: isAr ? 'اسم الطالب' : 'Student Name', widthWeight: 2.3, align: 'start' },
      { key: 'role', label: isAr ? 'الصفة' : 'Role', widthWeight: 0.95, align: 'center' },
    ];
    if (includeGradingColumn) {
      columns.push(
        { key: 'grade', label: isAr ? 'الدرجة' : 'Grade', widthWeight: 0.85, align: 'center' },
        {
          key: 'profNotes',
          label: isAr ? 'ملاحظات الأستاذ' : 'Instructor Notes',
          widthWeight: 1.4,
          align: 'start',
        }
      );
    }

    const telegramLines: string[] = [];
    if (subject) {
      telegramLines.push(
        isAr
          ? `📌 كشف مجاميع مشاريع مادة: ${subject.subjectName}`
          : `📌 Project Groups: ${subject.subjectName}`
      );
      telegramLines.push('━━━━━━━━━━━━━━');
      for (const grp of subject.groups) {
        const projTitle = grp.projectName ? ` — ${grp.projectName}` : '';
        telegramLines.push(`🔹 ${grp.label}${projTitle}`);
        const members = grp.memberIds
          .map((id) => studentsById.get(id))
          .filter((s): s is Student => !!s);
        members.forEach((m, i) => {
          telegramLines.push(`   ${i + 1}. ${m.fullName}${grp.leaderId === m.id ? ' 👑' : ''}`);
        });
      }
    }

    return {
      templateId,
      title: isAr ? 'كشف مجاميع المشاريع' : 'Project Groups Official Roster',
      subtitle: subject ? subject.subjectName : sectionLabel,
      metaSubject: subjectOverride || subject?.subjectName || '—',
      metaProfessor: professorName || '—',
      metaDate: reportDate,
      kpis: [
        {
          label: isAr ? 'عدد الكروبات' : 'Groups',
          value: String(subject?.groups.length || 0),
          tone: 'orange',
        },
        { label: isAr ? 'الطلبة الموزّعون' : 'Assigned', value: String(assignedCount), tone: 'green' },
        { label: isAr ? 'القادة' : 'Leaders', value: String(leadersCount), tone: 'amber' },
        {
          label: isAr ? 'غير موزّعين' : 'Unassigned',
          value: String(unassignedCount),
          tone: unassignedCount > 0 ? 'red' : 'neutral',
        },
      ],
      columns,
      rows,
      pages: paginateDocRows(rows, 4),
      projectGroups,
      telegramSummary:
        telegramLines.join('\n') ||
        (isAr ? 'لا توجد مجاميع مشاريع مسجلة بعد.' : 'No project groups created yet.'),
      showSignatureBox: true,
      emptyNotice:
        !subject || projectGroups.length === 0
          ? isAr
            ? 'أنشئ مادة ووزّع الطلبة في تبويب المشاريع أولاً.'
            : 'Create a subject and assign groups in Projects tab first.'
          : undefined,
    };
  }

  // 3. WHEEL PRESENTATION ORDER
  if (templateId === 'wheel') {
    const subject =
      projectSubjects.find((s) => s.id === selectedSubjectId) || projectSubjects[0] || null;
    const wheelOrder = subject?.wheelOrder || [];

    const rows: ReportTableRow[] = wheelOrder.map((entry, idx) => {
      const matchedGroup = subject?.groups.find((g) => g.id === entry.id);
      let detail = '—';
      if (matchedGroup) {
        const leaderName = matchedGroup.leaderId
          ? studentsById.get(matchedGroup.leaderId)?.fullName
          : undefined;
        detail = [
          matchedGroup.projectName,
          leaderName ? `${isAr ? 'القائد:' : 'Leader:'} ${leaderName}` : '',
        ]
          .filter(Boolean)
          .join(' • ') || '—';
      }

      const slotText = isAr ? `${wheelMinutesPerSlot} دقائق` : `${wheelMinutesPerSlot} mins`;

      return {
        seq: { text: String(idx + 1), badgeTone: 'orange', bold: true },
        item: { text: entry.label, bold: true },
        detail: { text: detail },
        duration: { text: slotText, badgeTone: 'neutral' },
      };
    });

    const totalPossible = subject?.groups.length || students.length;
    const remainingWheel = Math.max(0, totalPossible - wheelOrder.length);

    const telegramSummary =
      wheelOrder.length > 0
        ? [
            isAr
              ? `🎡 جدول ترتيب التقديم — ${subject?.subjectName || sectionLabel}`
              : `🎡 Presentation Order — ${subject?.subjectName || sectionLabel}`,
            '━━━━━━━━━━━━━━',
            ...wheelOrder.map(
              (w, i) =>
                `${i + 1}. ${w.label} (${isAr ? `${wheelMinutesPerSlot} د` : `${wheelMinutesPerSlot}m`})`
            ),
          ].join('\n')
        : isAr
          ? 'لم يتم إجراء قرعة العجلة الدوارة بعد.'
          : 'No wheel presentation order recorded yet.';

    return {
      templateId,
      title: isAr ? 'جدول ترتيب التقديم والندوات' : 'Presentation Order Schedule',
      subtitle: subject ? subject.subjectName : sectionLabel,
      metaSubject: subjectOverride || subject?.subjectName || '—',
      metaProfessor: professorName || '—',
      metaDate: reportDate,
      kpis: [
        { label: isAr ? 'إجمالي العروض' : 'Scheduled', value: String(wheelOrder.length), tone: 'orange' },
        {
          label: isAr ? 'الوقت لكل عرض' : 'Slot Time',
          value: isAr ? `${wheelMinutesPerSlot} د` : `${wheelMinutesPerSlot}m`,
          tone: 'neutral',
        },
        { label: isAr ? 'المتبقي بالقرعة' : 'Remaining', value: String(remainingWheel), tone: 'amber' },
      ],
      columns: [
        { key: 'seq', label: isAr ? 'التسلسل' : 'Order', widthWeight: 0.7, align: 'center' },
        {
          key: 'item',
          label: isAr ? 'المجموعة / الطالب' : 'Group / Student',
          widthWeight: 2.0,
          align: 'start',
        },
        {
          key: 'detail',
          label: isAr ? 'القائد / المشروع' : 'Leader / Project',
          widthWeight: 2.3,
          align: 'start',
        },
        {
          key: 'duration',
          label: isAr ? 'الوقت المخصص' : 'Time Slot',
          widthWeight: 1.0,
          align: 'center',
        },
      ],
      rows,
      pages: paginateDocRows(rows, 3),
      telegramSummary,
      showSignatureBox: true,
      emptyNotice:
        rows.length === 0
          ? isAr
            ? 'أدر العجلة الدوارة في تبويب المشاريع لتوليد جدول الترتيب تلقائياً.'
            : 'Spin the Picker Wheel in Projects tab to populate this order.'
          : undefined,
    };
  }

  // 4. SUBMISSIONS REPORT
  if (templateId === 'submissions') {
    const subSessions = sessions.filter((s) => s.mode === 'submission');
    const session =
      subSessions.find((s) => s.id === selectedSubmissionSessionId) || subSessions[0] || null;

    let submitted = 0;
    let pending = 0;
    const rows: ReportTableRow[] = [];

    if (session) {
      for (const st of students) {
        if (session.records[st.id] === 'submitted') submitted += 1;
        else pending += 1;
      }

      const targets = submissionsOnlyPending
        ? students.filter((st) => session.records[st.id] !== 'submitted')
        : students;

      targets.forEach((st, idx) => {
        const isDone = session.records[st.id] === 'submitted';
        rows.push({
          idx: { text: String(idx + 1) },
          name: { text: st.fullName, bold: true },
          status: isDone
            ? { text: isAr ? 'تم التسليم ✓' : 'Submitted ✓', badgeTone: 'green', bold: true }
            : { text: isAr ? 'لم يسلّم ✗' : 'Pending ✗', badgeTone: 'red', bold: true },
          notes: { text: st.notes || '' },
        });
      });
    }

    const total = students.length;
    const rate = total > 0 ? Math.round((submitted / total) * 100) : 0;

    const pendingNames = session
      ? students
          .filter((s) => session.records[s.id] !== 'submitted')
          .map((s, i) => `${i + 1}. ${s.fullName}`)
      : [];
    const telegramSummary = session
      ? [
          isAr
            ? `📝 كشف التسليمات — ${session.title}`
            : `📝 Submissions — ${session.title}`,
          `${sectionLabel} • ${session.dateISO}`,
          isAr
            ? `تم التسليم: ${submitted}/${total} (${rate}%) | المتبقون: ${pending}`
            : `Submitted: ${submitted}/${total} (${rate}%) | Pending: ${pending}`,
          ...(pendingNames.length > 0
            ? [
                isAr ? 'المتأخرون عن التسليم:' : 'Pending Students:',
                ...pendingNames,
              ]
            : [isAr ? 'الجميع سلّم بنجاح ✓' : 'All students submitted ✓']),
        ].join('\n')
      : isAr
        ? 'لا توجد جلسة تسليمات مسجلة بعد.'
        : 'No submission session recorded yet.';

    return {
      templateId,
      title: isAr ? 'كشف تسليم التقارير والواجبات' : 'Assignments & Submissions Report',
      subtitle: session ? session.title : sectionLabel,
      metaSubject: subjectOverride || session?.subject || '—',
      metaProfessor: professorName || '—',
      metaDate: reportDate || session?.dateISO || '',
      kpis: [
        { label: isAr ? 'العدد الكلي' : 'Total', value: String(total), tone: 'neutral' },
        { label: isAr ? 'تم التسليم' : 'Submitted', value: String(submitted), tone: 'green' },
        { label: isAr ? 'لم يسلّم' : 'Pending', value: String(pending), tone: 'red' },
        { label: isAr ? 'نسبة الإنجاز' : 'Completion', value: `${rate}%`, tone: 'orange' },
      ],
      columns: [
        { key: 'idx', label: '#', widthWeight: 0.45, align: 'center' },
        { key: 'name', label: isAr ? 'اسم الطالب' : 'Student Name', widthWeight: 2.9, align: 'start' },
        { key: 'status', label: isAr ? 'حالة التسليم' : 'Submission', widthWeight: 1.25, align: 'center' },
        { key: 'notes', label: isAr ? 'ملاحظات' : 'Notes', widthWeight: 1.5, align: 'start' },
      ],
      rows,
      pages: paginateDocRows(rows, 4),
      telegramSummary,
      showSignatureBox: true,
      emptyNotice: !session
        ? isAr
          ? 'أنشئ جلسة تسليمات في تبويب الدفعة أولاً.'
          : 'Create a submission tracking session in Batch tab first.'
        : rows.length === 0
          ? isAr
            ? 'جميع الطلبة أتموا التسليم في هذه الجلسة ✓'
            : 'All students have submitted ✓'
          : undefined,
    };
  }

  // 5. BLANK ROSTER SHEET
  if (templateId === 'blankRoster') {
    const cleanCols = blankColumns.slice(0, 3).map((c, i) => c.trim() || `${isAr ? 'عمود' : 'Col'} ${i + 1}`);
    const columns: ReportTableColumn[] = [
      { key: 'idx', label: '#', widthWeight: 0.45, align: 'center' },
      { key: 'name', label: isAr ? 'الاسم الكامل' : 'Full Name', widthWeight: 2.8, align: 'start' },
      ...cleanCols.map((label, idx) => ({
        key: `blank_${idx}`,
        label,
        widthWeight: 1.2,
        align: 'center' as const,
      })),
    ];

    const rows: ReportTableRow[] = students.map((st, i) => {
      const row: ReportTableRow = {
        idx: { text: String(i + 1) },
        name: { text: st.fullName, bold: true },
      };
      cleanCols.forEach((_, idx) => {
        row[`blank_${idx}`] = { text: '' };
      });
      return row;
    });

    const telegramSummary = [
      isAr ? `📄 قائمة طلبة — ${sectionLabel}` : `📄 Class Roster — ${sectionLabel}`,
      ...students.map((s, i) => `${i + 1}. ${s.fullName}`),
    ].join('\n');

    return {
      templateId,
      title: isAr ? 'قائمة طلبة الشعبة (نموذج فارغ)' : 'Official Blank Class Roster',
      subtitle: sectionLabel,
      metaSubject: subjectOverride || '—',
      metaProfessor: professorName || '—',
      metaDate: reportDate,
      kpis: [
        { label: isAr ? 'إجمالي الطلبة' : 'Total Students', value: String(students.length), tone: 'orange' },
        { label: isAr ? 'الأعمدة المخصصة' : 'Columns', value: String(cleanCols.length), tone: 'neutral' },
      ],
      columns,
      rows,
      pages: paginateDocRows(rows, 2),
      telegramSummary,
      showSignatureBox: true,
      emptyNotice:
        students.length === 0
          ? isAr
            ? 'أضف أو استورد طلبة في تبويب الدفعة أولاً.'
            : 'Import or add students in Batch tab first.'
          : undefined,
    };
  }

  // 6. FINANCIAL TRANSPARENCY CARD
  const walletBalance = computeWalletBalance(walletTransactions);
  const totalExpenses = walletTransactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalInflows = walletTransactions
    .filter((t) => t.type !== 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const selectedEvent =
    selectedFinanceSource !== 'wallet'
      ? financeEvents.find((e) => e.id === selectedFinanceSource) || null
      : null;

  if (selectedEvent) {
    const stats = computeEventStats(selectedEvent, students);
    const rows: ReportTableRow[] = [];

    if (hideUnpaidNames) {
      // Public mode: show ONLY paying/cleared contributors without naming unpaid individuals
      students.forEach((st) => {
        const rec = selectedEvent.payments[st.id];
        const paid = rec ? rec.paidAmount : 0;
        if (paid > 0) {
          const isFull = paid >= selectedEvent.amountPerStudent;
          rows.push({
            idx: { text: String(rows.length + 1) },
            item: { text: st.fullName, bold: true },
            amount: { text: formatCurrencyIQD(Math.min(paid, selectedEvent.amountPerStudent), language), bold: true },
            status: isFull
              ? { text: isAr ? 'خالص ✓' : 'Paid ✓', badgeTone: 'green', bold: true }
              : { text: isAr ? 'دفع جزئي' : 'Partial', badgeTone: 'amber', bold: true },
          });
        }
      });
    } else {
      students.forEach((st, idx) => {
        const rec = selectedEvent.payments[st.id];
        const paid = rec ? rec.paidAmount : 0;
        const isFull = paid >= selectedEvent.amountPerStudent;
        rows.push({
          idx: { text: String(idx + 1) },
          item: { text: st.fullName, bold: true },
          amount: { text: formatCurrencyIQD(paid, language), bold: paid > 0 },
          status: isFull
            ? { text: isAr ? 'خالص ✓' : 'Paid ✓', badgeTone: 'green', bold: true }
            : paid > 0
              ? { text: isAr ? 'جزئي' : 'Partial', badgeTone: 'amber', bold: true }
              : { text: isAr ? 'لم يدفع' : 'Unpaid', badgeTone: 'red', bold: true },
        });
      });
    }

    const telegramSummary = [
      isAr ? `📊 كشف الشفافية — ${selectedEvent.title}` : `📊 Financial Transparency — ${selectedEvent.title}`,
      `${isAr ? 'المحصّل الفعلي' : 'Collected'}: ${formatCurrencyIQD(stats.actualCollectedNet, language)}`,
      `${isAr ? 'عدد الدافعين' : 'Paid Count'}: ${stats.paidFullCount}/${stats.totalStudents}`,
      `${isAr ? 'المصروفات من الصندوق' : 'Wallet Expenses'}: ${formatCurrencyIQD(totalExpenses, language)}`,
      `${isAr ? 'الرصيد المتبقي بالصندوق' : 'Wallet Balance'}: ${formatCurrencyIQD(walletBalance, language)}`,
    ].join('\n');

    return {
      templateId: 'finance',
      title: isAr ? 'كشف الشفافية المالية' : 'Financial Transparency Card',
      subtitle: selectedEvent.title,
      metaSubject: subjectOverride || selectedEvent.title,
      metaProfessor: professorName || '—',
      metaDate: reportDate,
      kpis: [
        {
          label: isAr ? 'إجمالي المجموع' : 'Collected',
          value: formatCurrencyIQD(stats.actualCollectedNet, language),
          tone: 'green',
        },
        {
          label: isAr ? 'عدد الدافعين' : 'Contributors',
          value: `${stats.paidFullCount}/${stats.totalStudents}`,
          tone: 'orange',
        },
        {
          label: isAr ? 'المصروفات' : 'Expenses',
          value: formatCurrencyIQD(totalExpenses, language),
          tone: 'red',
        },
        {
          label: isAr ? 'الرصيد بالصندوق' : 'Wallet Balance',
          value: formatCurrencyIQD(walletBalance, language),
          tone: 'neutral',
        },
      ],
      columns: [
        { key: 'idx', label: '#', widthWeight: 0.45, align: 'center' },
        { key: 'item', label: isAr ? 'الاسم الكامل' : 'Student Name', widthWeight: 2.7, align: 'start' },
        { key: 'amount', label: isAr ? 'المبلغ' : 'Amount', widthWeight: 1.3, align: 'center' },
        { key: 'status', label: isAr ? 'الحالة' : 'Status', widthWeight: 1.1, align: 'center' },
      ],
      rows,
      pages: paginateDocRows(rows, 4),
      telegramSummary,
      showSignatureBox: false,
      emptyNotice:
        rows.length === 0
          ? isAr
            ? 'لا توجد مدفوعات مسجلة في هذه الحملة بعد (تم إخفاء أسماء غير الدافعين للنشر العام).'
            : 'No payments recorded yet (unpaid names hidden for public sharing).'
          : undefined,
    };
  }

  // Class Wallet Full Ledger Mode
  let totalPaidContributors = 0;
  for (const ev of financeEvents) {
    totalPaidContributors += computeEventStats(ev, students).paidFullCount;
  }

  const walletRows: ReportTableRow[] = [...walletTransactions]
    .reverse()
    .map((tx, idx) => {
      const isExpense = tx.type === 'expense';
      return {
        idx: { text: String(idx + 1) },
        item: { text: tx.title, bold: true },
        type: {
          text: isExpense
            ? isAr
              ? 'صرفية (-)'
              : 'Expense (-)'
            : tx.type === 'sweep'
              ? isAr
                ? 'ترحيل حملة (+)'
                : 'Event Sweep (+)'
              : isAr
                ? 'إيداع (+)'
                : 'Deposit (+)',
          badgeTone: isExpense ? 'red' : 'green',
          bold: true,
        },
        amount: {
          text: `${isExpense ? '-' : '+'}${formatCurrencyIQD(tx.amount, language)}`,
          badgeTone: isExpense ? 'red' : 'green',
          bold: true,
        },
        date: {
          text: new Date(tx.createdAt).toLocaleDateString(isAr ? 'ar-IQ' : 'en-US'),
        },
      };
    });

  const walletTelegram = [
    isAr ? `📊 كشف الشفافية المالية — ${sectionLabel}` : `📊 Financial Transparency — ${sectionLabel}`,
    '━━━━━━━━━━━━━━',
    `${isAr ? 'إجمالي الإيرادات' : 'Total Inflows'}: ${formatCurrencyIQD(totalInflows, language)}`,
    `${isAr ? 'إجمالي المصروفات' : 'Total Expenses'}: ${formatCurrencyIQD(totalExpenses, language)}`,
    `${isAr ? 'الرصيد المتبقي بالصندوق' : 'Wallet Balance'}: ${formatCurrencyIQD(walletBalance, language)}`,
    ...(walletTransactions.length > 0
      ? [
          '',
          isAr ? 'الحركات المسجلة:' : 'Transactions:',
          ...walletTransactions
            .slice(-8)
            .reverse()
            .map(
              (tx) =>
                `• ${tx.title}: ${tx.type === 'expense' ? '-' : '+'}${formatCurrencyIQD(
                  tx.amount,
                  language
                )}`
            ),
        ]
      : []),
  ].join('\n');

  return {
    templateId: 'finance',
    title: isAr ? 'كشف الشفافية المالية — صندوق الدفعة' : 'Class Wallet Transparency Report',
    subtitle: sectionLabel,
    metaSubject: subjectOverride || (isAr ? 'صندوق الدفعة' : 'Class Wallet'),
    metaProfessor: professorName || '—',
    metaDate: reportDate,
    kpis: [
      {
        label: isAr ? 'إجمالي المجموع' : 'Total Inflows',
        value: formatCurrencyIQD(totalInflows, language),
        tone: 'green',
      },
      {
        label: isAr ? 'الدفعات المكتملة' : 'Paid Entries',
        value: String(totalPaidContributors),
        tone: 'orange',
      },
      {
        label: isAr ? 'المصروفات' : 'Expenses',
        value: formatCurrencyIQD(totalExpenses, language),
        tone: 'red',
      },
      {
        label: isAr ? 'الرصيد المتبقي' : 'Wallet Balance',
        value: formatCurrencyIQD(walletBalance, language),
        tone: 'neutral',
      },
    ],
    columns: [
      { key: 'idx', label: '#', widthWeight: 0.45, align: 'center' },
      { key: 'item', label: isAr ? 'البيان / الحركة' : 'Description', widthWeight: 2.5, align: 'start' },
      { key: 'type', label: isAr ? 'النوع' : 'Type', widthWeight: 1.15, align: 'center' },
      { key: 'amount', label: isAr ? 'المبلغ' : 'Amount', widthWeight: 1.2, align: 'center' },
      { key: 'date', label: isAr ? 'التاريخ' : 'Date', widthWeight: 1.0, align: 'center' },
    ],
    rows: walletRows,
    pages: paginateDocRows(walletRows, 4),
    telegramSummary: walletTelegram,
    showSignatureBox: false,
    emptyNotice:
      walletRows.length === 0
        ? isAr
          ? 'لا توجد حركات مالية مسجلة في الصندوق بعد.'
          : 'No wallet transactions recorded yet.'
        : undefined,
  };
}
