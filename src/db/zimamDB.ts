import {
  AppPrefs,
  FinanceEvent,
  OfficialHeader,
  ProjectSubject,
  Section,
  Student,
  TrackingSession,
  WalletTransaction,
  ZimamBackupBundle,
} from '../types/zimam';
import { normalizeArabic } from '../utils/arabicNormalize';

const DB_NAME = 'ZimamDB_v1';
const DB_VERSION = 1;

const DEFAULT_SECTION_ID = 'sec_main';

export const DEFAULT_OFFICIAL_HEADER: OfficialHeader = {
  university: '',
  college: '',
  department: '',
  stage: '',
  sectionLabel: 'الشعبة الرئيسية',
  repName: '',
  academicYear: '2025 - 2026',
  logoDataUrl: '',
};

export const DEFAULT_APP_PREFS: AppPrefs = {
  theme: 'dark-orange',
  language: 'ar',
  activeSectionId: DEFAULT_SECTION_ID,
  privacyHidden: false,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('sections')) {
        db.createObjectStore('sections', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('students')) {
        const store = db.createObjectStore('students', { keyPath: 'id' });
        store.createIndex('sectionId', 'sectionId', { unique: false });
      }
      if (!db.objectStoreNames.contains('trackingSessions')) {
        const store = db.createObjectStore('trackingSessions', { keyPath: 'id' });
        store.createIndex('sectionId', 'sectionId', { unique: false });
      }
      if (!db.objectStoreNames.contains('projectSubjects')) {
        const store = db.createObjectStore('projectSubjects', { keyPath: 'id' });
        store.createIndex('sectionId', 'sectionId', { unique: false });
      }
      if (!db.objectStoreNames.contains('financeEvents')) {
        const store = db.createObjectStore('financeEvents', { keyPath: 'id' });
        store.createIndex('sectionId', 'sectionId', { unique: false });
      }
      if (!db.objectStoreNames.contains('walletTransactions')) {
        const store = db.createObjectStore('walletTransactions', { keyPath: 'id' });
        store.createIndex('sectionId', 'sectionId', { unique: false });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return dbPromise;
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function putManyInStore<T>(storeName: string, values: T[]): Promise<void> {
  if (values.length === 0) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const val of values) {
      store.put(val);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const store = tx.objectStore('meta');
    const req = store.get(key);
    req.onsuccess = () => {
      if (req.result && req.result.value !== undefined) {
        resolve(req.result.value as T);
      } else {
        resolve(fallback);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  await putInStore('meta', { key, value });
}

export interface InitialHydrationData {
  sections: Section[];
  students: Student[];
  trackingSessions: TrackingSession[];
  projectSubjects: ProjectSubject[];
  financeEvents: FinanceEvent[];
  walletTransactions: WalletTransaction[];
  officialHeader: OfficialHeader;
  appPrefs: AppPrefs;
}

/**
 * Loads all IndexedDB state. On first launch, creates ONLY one empty default section
 * ("الشعبة الرئيسية") with ZERO fake students, ZERO fake groups, ZERO fake events.
 */
export async function hydrateZimamDB(): Promise<InitialHydrationData> {
  let sections = await getAllFromStore<Section>('sections');
  if (sections.length === 0) {
    const defaultSection: Section = {
      id: DEFAULT_SECTION_ID,
      name: 'الشعبة الرئيسية',
      createdAt: Date.now(),
    };
    await putInStore('sections', defaultSection);
    sections = [defaultSection];
  }

  const [
    students,
    trackingSessions,
    projectSubjects,
    financeEvents,
    walletTransactions,
    officialHeader,
    appPrefsRaw,
  ] = await Promise.all([
    getAllFromStore<Student>('students'),
    getAllFromStore<TrackingSession>('trackingSessions'),
    getAllFromStore<ProjectSubject>('projectSubjects'),
    getAllFromStore<FinanceEvent>('financeEvents'),
    getAllFromStore<WalletTransaction>('walletTransactions'),
    getMeta<OfficialHeader>('officialHeader', DEFAULT_OFFICIAL_HEADER),
    getMeta<AppPrefs>('appPrefs', DEFAULT_APP_PREFS),
  ]);

  const validActiveSection = sections.some((s) => s.id === appPrefsRaw.activeSectionId)
    ? appPrefsRaw.activeSectionId
    : sections[0].id;

  const appPrefs: AppPrefs = {
    ...DEFAULT_APP_PREFS,
    ...appPrefsRaw,
    activeSectionId: validActiveSection,
  };

  return {
    sections: sections.sort((a, b) => a.createdAt - b.createdAt),
    students: students.sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt - b.createdAt),
    trackingSessions: trackingSessions.sort((a, b) => b.createdAt - a.createdAt),
    projectSubjects: projectSubjects.sort((a, b) => a.createdAt - b.createdAt),
    financeEvents: financeEvents.sort((a, b) => b.createdAt - a.createdAt),
    walletTransactions: walletTransactions.sort((a, b) => b.createdAt - a.createdAt),
    officialHeader: { ...DEFAULT_OFFICIAL_HEADER, ...officialHeader },
    appPrefs,
  };
}

// Sections
export async function saveSection(section: Section): Promise<void> {
  await putInStore('sections', section);
}

export async function deleteSectionAndContents(sectionId: string): Promise<void> {
  const db = await openDB();
  const [students, sessions, projects, events, txs] = await Promise.all([
    getAllFromStore<Student>('students'),
    getAllFromStore<TrackingSession>('trackingSessions'),
    getAllFromStore<ProjectSubject>('projectSubjects'),
    getAllFromStore<FinanceEvent>('financeEvents'),
    getAllFromStore<WalletTransaction>('walletTransactions'),
  ]);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [
        'sections',
        'students',
        'trackingSessions',
        'projectSubjects',
        'financeEvents',
        'walletTransactions',
      ],
      'readwrite'
    );
    tx.objectStore('sections').delete(sectionId);
    for (const s of students) if (s.sectionId === sectionId) tx.objectStore('students').delete(s.id);
    for (const s of sessions)
      if (s.sectionId === sectionId) tx.objectStore('trackingSessions').delete(s.id);
    for (const p of projects)
      if (p.sectionId === sectionId) tx.objectStore('projectSubjects').delete(p.id);
    for (const e of events)
      if (e.sectionId === sectionId) tx.objectStore('financeEvents').delete(e.id);
    for (const t of txs)
      if (t.sectionId === sectionId) tx.objectStore('walletTransactions').delete(t.id);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearSectionData(sectionId: string): Promise<void> {
  const db = await openDB();
  const [students, sessions, projects, events, txs] = await Promise.all([
    getAllFromStore<Student>('students'),
    getAllFromStore<TrackingSession>('trackingSessions'),
    getAllFromStore<ProjectSubject>('projectSubjects'),
    getAllFromStore<FinanceEvent>('financeEvents'),
    getAllFromStore<WalletTransaction>('walletTransactions'),
  ]);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [
        'students',
        'trackingSessions',
        'projectSubjects',
        'financeEvents',
        'walletTransactions',
      ],
      'readwrite'
    );
    for (const s of students) if (s.sectionId === sectionId) tx.objectStore('students').delete(s.id);
    for (const s of sessions)
      if (s.sectionId === sectionId) tx.objectStore('trackingSessions').delete(s.id);
    for (const p of projects)
      if (p.sectionId === sectionId) tx.objectStore('projectSubjects').delete(p.id);
    for (const e of events)
      if (e.sectionId === sectionId) tx.objectStore('financeEvents').delete(e.id);
    for (const t of txs)
      if (t.sectionId === sectionId) tx.objectStore('walletTransactions').delete(t.id);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Students
export async function saveStudent(student: Student): Promise<void> {
  await putInStore('students', {
    ...student,
    normalizedName: normalizeArabic(student.fullName),
  });
}

export async function saveStudentsBatch(students: Student[]): Promise<void> {
  await putManyInStore(
    'students',
    students.map((s) => ({
      ...s,
      normalizedName: normalizeArabic(s.fullName),
    }))
  );
}

export async function deleteStudent(studentId: string): Promise<void> {
  await deleteFromStore('students', studentId);
}

// Tracking Sessions
export async function saveTrackingSession(session: TrackingSession): Promise<void> {
  await putInStore('trackingSessions', session);
}

export async function deleteTrackingSession(sessionId: string): Promise<void> {
  await deleteFromStore('trackingSessions', sessionId);
}

// Project Subjects
export async function saveProjectSubject(subject: ProjectSubject): Promise<void> {
  await putInStore('projectSubjects', subject);
}

export async function deleteProjectSubject(subjectId: string): Promise<void> {
  await deleteFromStore('projectSubjects', subjectId);
}

// Finance Events & Wallet Transactions
export async function saveFinanceEvent(event: FinanceEvent): Promise<void> {
  await putInStore('financeEvents', event);
}

export async function deleteFinanceEvent(eventId: string): Promise<void> {
  await deleteFromStore('financeEvents', eventId);
}

export async function saveWalletTransaction(tx: WalletTransaction): Promise<void> {
  await putInStore('walletTransactions', tx);
}

export async function deleteWalletTransaction(txId: string): Promise<void> {
  await deleteFromStore('walletTransactions', txId);
}

export async function sweepEventToWalletAtomic(
  updatedEvent: FinanceEvent,
  sweepTx: WalletTransaction
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['financeEvents', 'walletTransactions'], 'readwrite');
    tx.objectStore('financeEvents').put(updatedEvent);
    tx.objectStore('walletTransactions').put(sweepTx);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Official Header & Prefs
export async function saveOfficialHeader(header: OfficialHeader): Promise<void> {
  await setMeta('officialHeader', header);
}

export async function saveAppPrefs(prefs: AppPrefs): Promise<void> {
  await setMeta('appPrefs', prefs);
}

// Backup Export / Import
export async function exportFullBackup(): Promise<ZimamBackupBundle> {
  const data = await hydrateZimamDB();
  return {
    app: 'ZIMAM',
    version: 'V1.3',
    exportedAt: Date.now(),
    ...data,
  };
}

export async function importFullBackup(bundle: ZimamBackupBundle): Promise<void> {
  if (!bundle || bundle.app !== 'ZIMAM' || !Array.isArray(bundle.sections)) {
    throw new Error('INVALID_BACKUP');
  }
  const db = await openDB();
  const storeNames = [
    'sections',
    'students',
    'trackingSessions',
    'projectSubjects',
    'financeEvents',
    'walletTransactions',
    'meta',
  ];

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const name of storeNames) {
      tx.objectStore(name).clear();
    }

    const sectionsToSave =
      bundle.sections.length > 0
        ? bundle.sections
        : [{ id: DEFAULT_SECTION_ID, name: 'الشعبة الرئيسية', createdAt: Date.now() }];

    for (const s of sectionsToSave) tx.objectStore('sections').put(s);
    for (const st of bundle.students || []) {
      tx.objectStore('students').put({
        ...st,
        normalizedName: st.normalizedName || normalizeArabic(st.fullName),
      });
    }
    for (const ts of bundle.trackingSessions || []) tx.objectStore('trackingSessions').put(ts);
    for (const ps of bundle.projectSubjects || []) tx.objectStore('projectSubjects').put(ps);
    for (const fe of bundle.financeEvents || []) tx.objectStore('financeEvents').put(fe);
    for (const wt of bundle.walletTransactions || []) tx.objectStore('walletTransactions').put(wt);

    tx.objectStore('meta').put({
      key: 'officialHeader',
      value: { ...DEFAULT_OFFICIAL_HEADER, ...(bundle.officialHeader || {}) },
    });
    tx.objectStore('meta').put({
      key: 'appPrefs',
      value: { ...DEFAULT_APP_PREFS, ...(bundle.appPrefs || {}) },
    });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
