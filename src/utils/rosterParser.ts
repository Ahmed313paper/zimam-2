import { Student } from '../types/zimam';
import { normalizeArabic, normalizeDigits } from './arabicNormalize';

export interface ParsedRosterEntry {
  tempId: string;
  fullName: string;
  normalizedName: string;
  uniEmail: string;
  personalEmail: string;
  phone: string;
  action: 'new' | 'merge';
  matchedStudentId?: string;
  matchedStudentName?: string;
  rawLine: string;
}

export interface ExtractedHeaderMeta {
  university?: string;
  college?: string;
  department?: string;
  stage?: string;
  subject?: string;
  professor?: string;
  academicYear?: string;
  date?: string;
}

export interface ParsedRosterDocument {
  headerMeta: ExtractedHeaderMeta;
  entries: ParsedRosterEntry[];
}

export function hasExtractedHeaderMeta(meta: ExtractedHeaderMeta | null | undefined): boolean {
  if (!meta) return false;
  return Boolean(
    meta.university?.trim() ||
      meta.college?.trim() ||
      meta.department?.trim() ||
      meta.stage?.trim() ||
      meta.subject?.trim() ||
      meta.professor?.trim() ||
      meta.academicYear?.trim() ||
      meta.date?.trim()
  );
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+?\(?\d(?:(?:[ \-]| ?[().] ?)?\d){8,14})(?!\d)/g;
const ACADEMIC_YEAR_REGEX = /(?:^|[^\d])(20\d{2})\s*[-/]\s*(20\d{2})(?=[^\d]|$)/;
const DATE_REGEX = /(?:^|[^\d])((?:20\d{2}[/-]\d{1,2}[/-]\d{1,2})|(?:\d{1,2}[/-]\d{1,2}[/-]20\d{2}))(?=[^\d]|$)/;

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'yandex.com',
  'mail.ru',
  'gmx.com',
]);

const HEADER_SKIP_WORDS = new Set([
  'الاسم',
  'اسم',
  'الكامل',
  'الثلاثي',
  'الرباعي',
  'الاسم الكامل',
  'الاسم الثلاثي',
  'الاسم الرباعي',
  'اسم الطالب',
  'الطالب',
  'الطلبه',
  'الطلاب',
  'ت',
  'التسلسل',
  'رقم',
  'الرقم',
  'البريد',
  'الالكتروني',
  'البريد الالكتروني',
  'الايميل',
  'الجامعي',
  'الشخصي',
  'الايميل الجامعي',
  'البريد الجامعي',
  'الايميل الشخصي',
  'الهاتف',
  'رقم الهاتف',
  'الموبايل',
  'الجوال',
  'صباحي',
  'مسائي',
  'المرحله',
  'الشعبه',
  'القسم',
  'الملاحضات',
  'الملاحظات',
  'ملاحظات',
  'name',
  'full',
  'full name',
  'student',
  'students',
  'student name',
  'email',
  'university',
  'university email',
  'personal',
  'personal email',
  'phone',
  'mobile',
  'number',
  'no',
  'id',
  '#',
]);

const BARE_KEY_LABELS = new Set([
  'الجامعة',
  'الجامعه',
  'اسم الجامعة',
  'اسم الجامعه',
  'university',
  'الكلية',
  'الكليه',
  'اسم الكلية',
  'college',
  'القسم',
  'قسم',
  'department',
  'المرحلة',
  'المرحله',
  'stage',
  'المادة',
  'الماده',
  'اسم المادة',
  'اسم الماده',
  'مادة',
  'ماده',
  'subject',
  'الأستاذ',
  'الاستاذ',
  'أستاذ المادة',
  'استاذ الماده',
  'أستاذ',
  'استاذ',
  'التدريسي',
  'تدريسي المادة',
  'تدريسي الماده',
  'تدريسي',
  'professor',
  'instructor',
  'العام الدراسي',
  'السنة الدراسية',
  'السنه الدراسيه',
  'academic year',
  'التاريخ',
  'تاريخ',
  'date',
]);

export function classifyEmail(email: string): 'uni' | 'personal' {
  const lower = email.trim().toLowerCase();
  const domain = lower.split('@')[1] || '';
  if (!domain) return 'personal';

  if (
    domain.includes('.edu') ||
    domain.includes('.ac.') ||
    domain.includes('nahrain') ||
    domain.includes('uobaghdad') ||
    domain.includes('uotechnology') ||
    domain.includes('uomustansiriyah') ||
    domain.includes('uobasrah') ||
    domain.includes('uomosul') ||
    domain.includes('uokufa') ||
    domain.includes('univ') ||
    domain.includes('college') ||
    domain.includes('student.')
  ) {
    return 'uni';
  }

  if (PERSONAL_EMAIL_DOMAINS.has(domain)) {
    return 'personal';
  }

  // Custom institutional domains default to university email
  return 'uni';
}

export function extractPhone(text: string): { phone: string; remaining: string } {
  const normalized = normalizeDigits(text);
  const matches = normalized.match(PHONE_REGEX);
  if (!matches || matches.length === 0) {
    return { phone: '', remaining: text };
  }

  for (const candidate of matches) {
    const compact = candidate.replace(/[\s\-().]/g, '');
    const digitCount = compact.replace(/^\+/, '').length;
    if (digitCount >= 9 && digitCount <= 15) {
      const cleaned = compact;
      const remaining = normalized.replace(candidate, ' ');
      return { phone: cleaned, remaining };
    }
  }

  return { phone: '', remaining: text };
}

function isHeaderOrNoiseLine(cleanName: string): boolean {
  if (!cleanName) return true;
  const norm = normalizeArabic(cleanName);
  if (!norm || norm.length < 2) return true;
  if (HEADER_SKIP_WORDS.has(norm)) return true;

  // Pure numbers or punctuation
  if (/^[\d\s\-_./\\|:;,،؛*#•]+$/.test(norm)) return true;

  // Lines composed solely of multiple header keywords separated by spaces
  const parts = norm.split(' ').filter(Boolean);
  if (parts.length > 1 && parts.every((p) => HEADER_SKIP_WORDS.has(p))) {
    return true;
  }

  return false;
}

function cleanNameToken(raw: string): string {
  let s = normalizeDigits(raw);
  // Remove leading serial numbers: "1.", "1-", "1)", "[1]", "01 -"
  s = s.replace(/^\s*(?:\[\d+\]|\(\d+\)|\d+\s*[.)\-–—:،/])\s*/u, '');
  // Remove trailing serial numbers if row was reversed
  s = s.replace(/\s*[|،,;]+\s*$/g, '');
  // Replace separators (tabs, pipes, commas, semicolons, bullets) with spaces
  s = s.replace(/[\t|,;،؛•★☆▪▫◆◇►◄]+/g, ' ');
  // Remove stray decorative symbols
  s = s.replace(/[_\[\]()<>""''«»]/g, ' ');
  // Strip standalone study-shift noise words at edges
  s = s.replace(/(?:^|\s)(?:صباحي|مسائي)(?=\s|$)/gu, ' ');
  // Strip pure number tokens left over from serial columns
  s = s.replace(/(?:^|\s)\d{1,3}(?=\s|$)/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function cleanMetaSegment(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().replace(/^[:\-–—\s]+|[:\-–—\s]+$/g, '');
}

function splitHeaderSegments(line: string): string[] {
  const rawParts = line
    .split(/\t|\||•|،|—|–|\s+-\s+|\s+\/\s+/)
    .map((p) => cleanMetaSegment(p))
    .filter(Boolean);

  // Merge bare key-value cells (e.g. ["المادة", "هياكل البيانات"] -> ["المادة: هياكل البيانات"])
  const merged: string[] = [];
  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];
    const norm = normalizeArabic(part.replace(/[:\-–—]+$/g, ''));
    if (BARE_KEY_LABELS.has(norm) && i + 1 < rawParts.length) {
      merged.push(`${part}: ${rawParts[i + 1]}`);
      i += 1;
    } else {
      merged.push(part);
    }
  }
  return merged;
}

function isTableColumnHeaderRow(line: string): boolean {
  const norm = normalizeArabic(normalizeDigits(line))
    .replace(/[\t|,;،؛•\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return false;
  if (HEADER_SKIP_WORDS.has(norm)) return true;
  const words = norm.split(' ').filter(Boolean);
  if (words.length >= 2 && words.every((w) => HEADER_SKIP_WORDS.has(w))) {
    return true;
  }
  const hasStudentCol =
    norm.includes('الاسم الكامل') ||
    norm.includes('الاسم الثلاثي') ||
    norm.includes('الاسم الرباعي') ||
    norm.includes('اسم الطالب') ||
    norm.includes('student name') ||
    norm.includes('full name');
  return hasStudentCol && words.length >= 2;
}

function hasKeywordToken(text: string, regex: RegExp): boolean {
  return regex.test(text);
}

function stripLeadingPrefix(text: string, regex: RegExp): string {
  return cleanMetaSegment(text.replace(regex, ''));
}

function isMetadataKeywordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  const normDigit = normalizeDigits(trimmed);

  // Pure academic year or date line
  if (ACADEMIC_YEAR_REGEX.test(normDigit)) {
    const stripped = normDigit
      .replace(ACADEMIC_YEAR_REGEX, ' ')
      .replace(/(?:العام الدراسي|السنة الدراسية|academic year|[:\-–—/\s])/gi, '')
      .trim();
    if (!stripped) return true;
  }
  if (DATE_REGEX.test(normDigit)) {
    const stripped = normDigit
      .replace(DATE_REGEX, ' ')
      .replace(/(?:التاريخ|تاريخ|date|[:\-–—/\s])/gi, '')
      .trim();
    if (!stripped) return true;
  }

  return (
    hasKeywordToken(trimmed, /(?:^|[\s:|/\-–—])(?:جامعة|الجامعة|University)(?=$|[\s:|/\-–—])/iu) ||
    hasKeywordToken(trimmed, /(?:^|[\s:|/\-–—])(?:كلية|الكلية|College)(?=$|[\s:|/\-–—])/iu) ||
    hasKeywordToken(trimmed, /(?:^|[\s:|/\-–—])(?:قسم|القسم|Department)(?=$|[\s:|/\-–—])/iu) ||
    hasKeywordToken(
      trimmed,
      /(?:^|[\s:|/\-–—])(?:المرحلة|المرحله|صباحي|مسائي|الدراسة الصباحية|الدراسة المسائية|Stage)(?=$|[\s:|/\-–—])/iu
    ) ||
    hasKeywordToken(
      trimmed,
      /(?:^|[\s:|/\-–—])(?:المادة|الماده|مادة|ماده|Subject)(?=$|[\s:|/\-–—])/iu
    ) ||
    hasKeywordToken(
      trimmed,
      /(?:^|[\s:|/\-–—])(?:أستاذ|استاذ|تدريسي|التدريسي|أ\.م\.د|أ\.د|م\.د|Professor|Instructor|Lecturer)(?=$|[\s:|/\-–—.])/iu
    ) ||
    /(?:^|[\s:|/\-–—])د\s*\./u.test(trimmed) ||
    hasKeywordToken(
      trimmed,
      /(?:^|[\s:|/\-–—])(?:العام الدراسي|السنة الدراسية|التاريخ)(?=$|[\s:|/\-–—])/iu
    )
  );
}

function extractMetadataFromLine(line: string, meta: ExtractedHeaderMeta): void {
  const normDigitLine = normalizeDigits(line);

  // Extract academic year first (e.g. 2025-2026 or 2026/2027)
  if (!meta.academicYear) {
    const yearMatch = normDigitLine.match(ACADEMIC_YEAR_REGEX);
    if (yearMatch) {
      meta.academicYear = `${yearMatch[1]}-${yearMatch[2]}`;
    }
  }

  // Extract full date (e.g. 2026/12/11 or 11-12-2026)
  if (!meta.date) {
    const withoutYear = normDigitLine.replace(ACADEMIC_YEAR_REGEX, ' ');
    const dateMatch = withoutYear.match(DATE_REGEX);
    if (dateMatch) {
      meta.date = dateMatch[1];
    }
  }

  const segments = splitHeaderSegments(line);
  let lineStageBase = '';
  let lineShift = '';

  for (const seg of segments) {
    const segNormDigit = normalizeDigits(seg);

    // Strip embedded academic year/date labels so segments stay clean
    const cleanTextSeg = cleanMetaSegment(
      segNormDigit
        .replace(/(?:العام الدراسي|السنة الدراسية|Academic Year)\s*[:\-–—]?\s*20\d{2}\s*[-/]\s*20\d{2}/giu, '')
        .replace(/(?:التاريخ|تاريخ|Date)\s*[:\-–—]?\s*(?:20\d{2}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})/giu, '')
    );
    if (!cleanTextSeg) continue;

    // Professor (check BEFORE subject so "أستاذ المادة: ..." hits professor, not subject)
    if (
      !meta.professor &&
      (hasKeywordToken(
        cleanTextSeg,
        /(?:^|[\s:|/\-–—])(?:أستاذ|استاذ|تدريسي|التدريسي|أ\.م\.د|أ\.د|م\.د|Professor|Instructor|Lecturer)(?=$|[\s:|/\-–—.])/iu
      ) ||
        /(?:^|[\s:|/\-–—])د\s*\./u.test(cleanTextSeg))
    ) {
      const val = stripLeadingPrefix(
        cleanTextSeg,
        /^(?:أستاذ|استاذ|تدريسي|التدريسي)(?:\s+(?:المادة|الماده))?\s*[:\-–—]*\s*|^(?:Professor|Instructor|Lecturer)\s*[:\-–—]*\s*/iu
      );
      if (val) {
        meta.professor = val;
        continue;
      }
    }

    // Subject
    if (
      !meta.subject &&
      hasKeywordToken(
        cleanTextSeg,
        /(?:^|[\s:|/\-–—])(?:المادة|الماده|مادة|ماده|Subject)(?=$|[\s:|/\-–—])/iu
      )
    ) {
      const val = stripLeadingPrefix(
        cleanTextSeg,
        /^(?:اسم\s+)?(?:المادة|الماده|مادة|ماده|Subject)\s*[:\-–—]*\s*/iu
      );
      if (val) {
        meta.subject = val;
        continue;
      }
    }

    // University
    if (
      !meta.university &&
      hasKeywordToken(
        cleanTextSeg,
        /(?:^|[\s:|/\-–—])(?:جامعة|الجامعة|University)(?=$|[\s:|/\-–—])/iu
      )
    ) {
      const val = stripLeadingPrefix(
        cleanTextSeg,
        /^(?:اسم\s+)?(?:الجامعة|الجامعه|University)\s*[:\-–—]+\s*/iu
      );
      if (val) {
        meta.university = val;
        continue;
      }
    }

    // College
    if (
      !meta.college &&
      hasKeywordToken(
        cleanTextSeg,
        /(?:^|[\s:|/\-–—])(?:كلية|الكلية|College)(?=$|[\s:|/\-–—])/iu
      )
    ) {
      const val = stripLeadingPrefix(
        cleanTextSeg,
        /^(?:اسم\s+)?(?:الكلية|الكليه|College)\s*[:\-–—]+\s*/iu
      );
      if (val) {
        meta.college = val;
        continue;
      }
    }

    // Department
    if (
      !meta.department &&
      hasKeywordToken(
        cleanTextSeg,
        /(?:^|[\s:|/\-–—])(?:قسم|القسم|Department)(?=$|[\s:|/\-–—])/iu
      )
    ) {
      const val = stripLeadingPrefix(
        cleanTextSeg,
        /^(?:اسم\s+)?(?:القسم|Department)\s*[:\-–—]+\s*/iu
      );
      if (val) {
        meta.department = val;
        continue;
      }
    }

    // Stage / Shift
    const isStageSeg = hasKeywordToken(
      cleanTextSeg,
      /(?:^|[\s:|/\-–—])(?:المرحلة|المرحله|Stage)(?=$|[\s:|/\-–—])/iu
    );
    const isShiftSeg = hasKeywordToken(
      cleanTextSeg,
      /(?:^|[\s:|/\-–—])(?:صباحي|مسائي|الدراسة الصباحية|الدراسة المسائية)(?=$|[\s:|/\-–—])/iu
    );
    if (isStageSeg || isShiftSeg) {
      const val = stripLeadingPrefix(cleanTextSeg, /^(?:المرحلة|المرحله|Stage)\s*[:\-–—]+\s*/iu);
      if (val) {
        if (isStageSeg && !lineStageBase) {
          lineStageBase = val;
        } else if (isShiftSeg && !lineShift && val !== lineStageBase) {
          lineShift = val;
        }
      }
    }
  }

  if (!meta.stage && (lineStageBase || lineShift)) {
    meta.stage = [lineStageBase, lineShift].filter(Boolean).join(' - ');
  } else if (meta.stage && lineShift && !meta.stage.includes(lineShift)) {
    meta.stage = `${meta.stage} - ${lineShift}`;
  }
}

export function parseRosterLines(
  lines: string[],
  existingStudents: Student[] = []
): ParsedRosterEntry[] {
  const existingByNorm = new Map<string, Student>();
  for (const s of existingStudents) {
    const norm = s.normalizedName || normalizeArabic(s.fullName);
    if (norm && !existingByNorm.has(norm)) {
      existingByNorm.set(norm, s);
    }
  }

  const results: ParsedRosterEntry[] = [];
  const seenBatchNames = new Map<string, number>();

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    if (isTableColumnHeaderRow(trimmed)) return;

    // 1. Extract all emails
    const foundEmails = trimmed.match(EMAIL_REGEX) || [];
    let uniEmail = '';
    let personalEmail = '';
    let withoutEmails = trimmed;

    for (const em of foundEmails) {
      withoutEmails = withoutEmails.replace(em, ' ');
      const kind = classifyEmail(em);
      if (kind === 'uni' && !uniEmail) {
        uniEmail = em.trim().toLowerCase();
      } else if (kind === 'personal' && !personalEmail) {
        personalEmail = em.trim().toLowerCase();
      } else if (!uniEmail) {
        uniEmail = em.trim().toLowerCase();
      } else if (!personalEmail) {
        personalEmail = em.trim().toLowerCase();
      }
    }

    // 2. Extract phone
    const { phone, remaining } = extractPhone(withoutEmails);

    // Do not mistake Zone 1/footer document metadata lines for student names
    if (foundEmails.length === 0 && !phone && isMetadataKeywordLine(trimmed)) {
      return;
    }

    // 3. Clean remaining text to extract student name
    const fullName = cleanNameToken(remaining);
    if (isHeaderOrNoiseLine(fullName)) return;

    const normalizedName = normalizeArabic(fullName);
    if (!normalizedName) return;

    // If same name appears twice in the same import batch, merge them cleanly
    const existingBatchIdx = seenBatchNames.get(normalizedName);
    if (existingBatchIdx !== undefined) {
      const prev = results[existingBatchIdx];
      if (!prev.uniEmail && uniEmail) prev.uniEmail = uniEmail;
      if (!prev.personalEmail && personalEmail) prev.personalEmail = personalEmail;
      if (!prev.phone && phone) prev.phone = phone;
      return;
    }

    const matched = existingByNorm.get(normalizedName);
    const entry: ParsedRosterEntry = {
      tempId: `imp-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      fullName,
      normalizedName,
      uniEmail,
      personalEmail,
      phone,
      action: matched ? 'merge' : 'new',
      matchedStudentId: matched?.id,
      matchedStudentName: matched?.fullName,
      rawLine: trimmed,
    };

    seenBatchNames.set(normalizedName, results.length);
    results.push(entry);
  });

  return results;
}

/**
 * Two-zone document parser:
 * Zone 1 (lines preceding the student table/list) extracts header metadata.
 * Zone 2 parses student entries cleanly without mistaking header lines for students.
 */
export function parseRosterDocument(
  lines: string[],
  existingStudents: Student[] = []
): ParsedRosterDocument {
  const headerMeta: ExtractedHeaderMeta = {};

  // Determine where Zone 1 ends (first table column header or confirmed student roster row)
  let zone1EndIndex = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    if (isTableColumnHeaderRow(trimmed)) {
      zone1EndIndex = i;
      break;
    }

    const hasEmail = EMAIL_REGEX.test(trimmed);
    EMAIL_REGEX.lastIndex = 0;
    const { phone } = extractPhone(trimmed);
    if (hasEmail || phone) {
      zone1EndIndex = i;
      break;
    }

    const startsWithSerial = /^\s*(?:\[\d+\]|\(\d+\)|\d+\s*[.)\-–—\t])\s*\S+/u.test(
      normalizeDigits(trimmed)
    );
    if (startsWithSerial && !isMetadataKeywordLine(trimmed)) {
      zone1EndIndex = i;
      break;
    }
  }

  for (let i = 0; i < zone1EndIndex; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    extractMetadataFromLine(line, headerMeta);
  }

  // Fallback check: extract academic year or date from trailing lines if missing from Zone 1
  if (!headerMeta.academicYear || !headerMeta.date) {
    for (let i = zone1EndIndex; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (isMetadataKeywordLine(line)) {
        extractMetadataFromLine(line, headerMeta);
      }
    }
  }

  const entries = parseRosterLines(lines, existingStudents);
  return { headerMeta, entries };
}

export function parseRosterText(
  rawText: string,
  existingStudents: Student[] = []
): ParsedRosterEntry[] {
  const lines = rawText.split(/\r?\n/);
  return parseRosterLines(lines, existingStudents);
}

export function parseRosterDocumentText(
  rawText: string,
  existingStudents: Student[] = []
): ParsedRosterDocument {
  const lines = rawText.split(/\r?\n/);
  return parseRosterDocument(lines, existingStudents);
}
