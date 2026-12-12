export type ThemeMode = 'dark-orange' | 'oled-black' | 'paper-light';
export type Language = 'ar' | 'en';
export type MainTab = 'batch' | 'projects' | 'finance' | 'settings';
export type BatchSubMode = 'directory' | 'tracking';
export type TrackingMode = 'attendance' | 'submission';
export type AttendanceStatus = 'present' | 'absent' | 'excused';
export type SubmissionStatus = 'submitted' | 'pending';
export type RecordStatus = AttendanceStatus | SubmissionStatus;

export interface Section {
  id: string;
  name: string;
  createdAt: number;
}

export interface Student {
  id: string;
  sectionId: string;
  fullName: string;
  normalizedName: string;
  uniEmail: string;
  personalEmail: string;
  phone: string;
  notes: string;
  orderIndex: number;
  createdAt: number;
}

export interface TrackingSession {
  id: string;
  sectionId: string;
  mode: TrackingMode;
  title: string;
  subject: string;
  dateISO: string;
  records: Record<string, RecordStatus>;
  createdAt: number;
}

export interface ProjectGroup {
  id: string;
  label: string;
  projectName: string;
  leaderId: string | null;
  memberIds: string[];
  presented?: boolean;
}

export interface WheelOrderEntry {
  id: string;
  label: string;
  timestamp: number;
}

export interface ProjectSubject {
  id: string;
  sectionId: string;
  subjectName: string;
  namingStyle: 'alpha' | 'numeric' | 'custom';
  groups: ProjectGroup[];
  wheelOrder: WheelOrderEntry[];
  createdAt: number;
}

export interface StudentPaymentRecord {
  paidAmount: number;
  changeOwed: number;
  changeReturned: boolean;
  updatedAt: number;
}

export interface FinanceEvent {
  id: string;
  sectionId: string;
  title: string;
  amountPerStudent: number;
  createdAt: number;
  sweptToWallet: boolean;
  payments: Record<string, StudentPaymentRecord>;
}

export interface WalletTransaction {
  id: string;
  sectionId: string;
  type: 'income' | 'expense' | 'sweep';
  title: string;
  amount: number;
  eventId?: string;
  createdAt: number;
}

export interface OfficialHeader {
  university: string;
  college: string;
  department: string;
  stage: string;
  sectionLabel: string;
  repName: string;
  academicYear: string;
  logoDataUrl?: string;
}

export interface AppPrefs {
  theme: ThemeMode;
  language: Language;
  activeSectionId: string;
  privacyHidden: boolean;
}

export interface ZimamBackupBundle {
  app: 'ZIMAM';
  version: 'V1.3' | 'V1.0' | string;
  exportedAt: number;
  sections: Section[];
  students: Student[];
  trackingSessions: TrackingSession[];
  projectSubjects: ProjectSubject[];
  financeEvents: FinanceEvent[];
  walletTransactions: WalletTransaction[];
  officialHeader: OfficialHeader;
  appPrefs: AppPrefs;
}
