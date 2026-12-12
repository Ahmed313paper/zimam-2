import test from 'node:test';
import assert from 'node:assert/strict';
import {
  A4_ROW_HEIGHT,
  buildOfficialReportData,
  computeA4PageCapacities,
  paginateProjectGroupBlocks,
  paginateRows,
  paginateRowsForPages,
  PROJECT_GROUP_BLOCK_GAP,
  ReportProjectGroupBlock,
} from './officialReportData';
import {
  FinanceEvent,
  ProjectSubject,
  Section,
  Student,
  TrackingSession,
  WalletTransaction,
} from '../types/zimam';

const section: Section = { id: 'sec_main', name: 'الشعبة أ', createdAt: 1 };

function makeStudents(count: number): Student[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `s${i + 1}`,
    sectionId: 'sec_main',
    fullName: `طالب ${i + 1}`,
    normalizedName: `طالب ${i + 1}`,
    uniEmail: `s${i + 1}@univ.edu`,
    personalEmail: '',
    phone: '',
    notes: '',
    orderIndex: i,
    createdAt: i + 1,
  }));
}

test('computeA4PageCapacities reserves 140px footer zone and 30px table breathing room', () => {
  const cap = computeA4PageCapacities(true);
  assert.equal(cap.footerTopY, 1619);
  assert.equal(cap.maxTableBottomY, 1589);
  assert.equal(cap.page1Rows, 23);
  assert.equal(cap.continuationRows, 31);
  assert.ok(cap.page1TableBodyStartY + cap.page1Rows * A4_ROW_HEIGHT <= cap.maxTableBottomY);
  assert.ok(cap.contTableBodyStartY + cap.continuationRows * A4_ROW_HEIGHT <= cap.maxTableBottomY);
});

test('paginateRowsForPages splits 60 rows into 23, 31, and 6 across A4 pages', () => {
  const items = Array.from({ length: 60 }, (_, i) => i + 1);
  const pages = paginateRowsForPages(items, 23, 31);
  assert.equal(pages.length, 3);
  assert.equal(pages[0].length, 23);
  assert.equal(pages[1].length, 31);
  assert.equal(pages[2].length, 6);
});

test('paginateRows splits 62 rows cleanly into 28, 28, and 6', () => {
  const items = Array.from({ length: 62 }, (_, i) => i + 1);
  const pages = paginateRows(items, 28);
  assert.equal(pages.length, 3);
  assert.equal(pages[0].length, 28);
  assert.equal(pages[1].length, 28);
  assert.equal(pages[2].length, 6);
});

test('attendance template calculates KPIs and supports absentees-only toggle', () => {
  const students = makeStudents(4);
  const sessions: TrackingSession[] = [
    {
      id: 'ses1',
      sectionId: 'sec_main',
      mode: 'attendance',
      title: 'محاضرة 1',
      subject: 'هياكل بيانات',
      dateISO: '2026-12-11',
      records: { s1: 'present', s2: 'absent', s3: 'excused', s4: 'present' },
      createdAt: 100,
    },
  ];

  const fullDoc = buildOfficialReportData({
    language: 'ar',
    templateId: 'attendance',
    section,
    students,
    sessions,
    projectSubjects: [],
    financeEvents: [],
    walletTransactions: [],
    attendanceOnlyAbsent: false,
  });

  assert.equal(fullDoc.rows.length, 4);
  assert.equal(fullDoc.kpis[1].value, '2'); // present
  assert.equal(fullDoc.kpis[2].value, '1'); // absent
  assert.equal(fullDoc.kpis[3].value, '1'); // excused
  assert.equal(fullDoc.kpis[4].value, '75%'); // rate (2+1)/4

  const absentOnlyDoc = buildOfficialReportData({
    language: 'ar',
    templateId: 'attendance',
    section,
    students,
    sessions,
    projectSubjects: [],
    financeEvents: [],
    walletTransactions: [],
    attendanceOnlyAbsent: true,
  });

  assert.equal(absentOnlyDoc.rows.length, 2);
  assert.equal(absentOnlyDoc.rows[0].name.text, 'طالب 2');
  assert.equal(absentOnlyDoc.rows[1].name.text, 'طالب 3');
});

test('projects template adds optional grading columns and preserves leader crown', () => {
  const students = makeStudents(2);
  const projectSubjects: ProjectSubject[] = [
    {
      id: 'p1',
      sectionId: 'sec_main',
      subjectName: 'التصميم',
      namingStyle: 'alpha',
      groups: [
        {
          id: 'g1',
          label: 'Group A',
          projectName: 'البرج',
          leaderId: 's1',
          memberIds: ['s1', 's2'],
        },
      ],
      wheelOrder: [{ id: 'g1', label: 'Group A', timestamp: 500 }],
      createdAt: 1,
    },
  ];

  const doc = buildOfficialReportData({
    language: 'ar',
    templateId: 'projects',
    section,
    students,
    sessions: [],
    projectSubjects,
    financeEvents: [],
    walletTransactions: [],
    includeGradingColumn: true,
  });

  assert.ok(doc.columns.some((c) => c.key === 'grade'));
  assert.ok(doc.columns.some((c) => c.key === 'profNotes'));
  assert.ok(doc.rows[0].role.text.includes('👑'));

  const wheelDoc = buildOfficialReportData({
    language: 'ar',
    templateId: 'wheel',
    section,
    students,
    sessions: [],
    projectSubjects,
    financeEvents: [],
    walletTransactions: [],
    wheelMinutesPerSlot: 12,
  });

  assert.equal(wheelDoc.rows.length, 1);
  assert.ok(wheelDoc.rows[0].duration.text.includes('12'));
});

test('blankRoster template builds customizable 1-3 columns', () => {
  const students = makeStudents(32);
  const doc = buildOfficialReportData({
    language: 'ar',
    templateId: 'blankRoster',
    section,
    students,
    sessions: [],
    projectSubjects: [],
    financeEvents: [],
    walletTransactions: [],
    blankColumns: ['التوقيع', 'النشاط'],
  });

  assert.equal(doc.columns.length, 4); // #, name, +2 custom
  assert.equal(doc.pages.length, 2); // 28 + 4
});

test('finance template hides unpaid names by default for public sharing', () => {
  const students = makeStudents(3);
  const financeEvents: FinanceEvent[] = [
    {
      id: 'ev1',
      sectionId: 'sec_main',
      title: 'ملازم',
      amountPerStudent: 3000,
      createdAt: 10,
      sweptToWallet: true,
      payments: {
        s1: { paidAmount: 3000, changeOwed: 0, changeReturned: false, updatedAt: 11 },
      },
    },
  ];
  const walletTransactions: WalletTransaction[] = [
    { id: 'w1', sectionId: 'sec_main', type: 'sweep', title: 'ترحيل', amount: 3000, createdAt: 12 },
    { id: 'w2', sectionId: 'sec_main', type: 'expense', title: 'طباعة', amount: 1000, createdAt: 13 },
  ];

  const publicDoc = buildOfficialReportData({
    language: 'ar',
    templateId: 'finance',
    section,
    students,
    sessions: [],
    projectSubjects: [],
    financeEvents,
    walletTransactions,
    selectedFinanceSource: 'ev1',
    hideUnpaidNames: true,
  });

  assert.equal(publicDoc.rows.length, 1);
  assert.equal(publicDoc.rows[0].item.text, 'طالب 1');

  const fullDoc = buildOfficialReportData({
    language: 'ar',
    templateId: 'finance',
    section,
    students,
    sessions: [],
    projectSubjects: [],
    financeEvents,
    walletTransactions,
    selectedFinanceSource: 'ev1',
    hideUnpaidNames: false,
  });

  assert.equal(fullDoc.rows.length, 3);
});

test('projects template builds structured projectGroups blocks and prevents orphan headers', () => {
  const students = makeStudents(12);
  const projectSubjects: ProjectSubject[] = [
    {
      id: 'p1',
      sectionId: 'sec_main',
      subjectName: 'تطوير الويب',
      namingStyle: 'alpha',
      groups: [
        {
          id: 'g1',
          label: 'Group A',
          projectName: 'نظام المكتبة',
          leaderId: 's1',
          memberIds: ['s1', 's2', 's3', 's4'],
        },
        {
          id: 'g2',
          label: 'Group B',
          projectName: 'العيادة الذكية',
          leaderId: 's5',
          memberIds: ['s5', 's6', 's7', 's8'],
        },
        {
          id: 'g3',
          label: 'Group C',
          projectName: 'منصة الاختبارات',
          leaderId: 's9',
          memberIds: ['s9', 's10', 's11', 's12'],
        },
      ],
      wheelOrder: [],
      createdAt: 1,
    },
  ];

  const doc = buildOfficialReportData({
    language: 'ar',
    templateId: 'projects',
    section,
    students,
    sessions: [],
    projectSubjects,
    financeEvents: [],
    walletTransactions: [],
    includeGradingColumn: true,
  });

  assert.equal(doc.projectGroups?.length, 3);
  assert.equal(doc.projectGroups?.[0].label, 'Group A');
  assert.equal(doc.projectGroups?.[0].leaderName, 'طالب 1');
  assert.equal(doc.projectGroups?.[0].memberCount, 4);

  // Test smart pagination: when remaining space on page 1 can't fit header + subhead + 2 rows,
  // Group B moves cleanly to page 2 without orphaning its header
  const mkBlock = (id: string, rowCount: number): ReportProjectGroupBlock => ({
    groupId: id,
    label: id,
    projectName: '',
    leaderName: null,
    memberCount: rowCount,
    rows: Array.from({ length: rowCount }, (_, i) => ({
      idx: { text: String(i + 1) },
      student: { text: `Student ${i + 1}` },
      role: { text: 'عضو' },
    })),
  });

  // Page1 start = 500, maxBottom = 900 -> 400px available.
  // Block 1 (4 rows): 50 + 36 + 4*44 = 262px -> fits (500 -> 762).
  // Plus 28px gap -> 790. Block 2 min height (header 50 + subhead 36 + 2*44 = 174px) -> 790 + 174 = 964 > 900 -> pushes to Page 2!
  const paginated = paginateProjectGroupBlocks({
    blocks: [mkBlock('Group A', 4), mkBlock('Group B', 4)],
    page1StartY: 500,
    contStartY: 160,
    maxBottomY: 900,
    blockGap: PROJECT_GROUP_BLOCK_GAP,
  });

  assert.equal(PROJECT_GROUP_BLOCK_GAP, 28);
  assert.equal(paginated.length, 2);
  assert.equal(paginated[0].length, 1);
  assert.equal(paginated[0][0].block.label, 'Group A');
  assert.equal(paginated[1].length, 1);
  assert.equal(paginated[1][0].block.label, 'Group B');
  assert.equal(paginated[1][0].isContinuation, false);
});
