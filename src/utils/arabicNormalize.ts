const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/**
 * Converts Arabic-Indic / Eastern Arabic digits to Western ASCII digits.
 */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Normalizes Arabic text for resilient search and duplicate-name matching:
 * - Strips diacritics (tashkeel) and tatweel
 * - Normalizes أ / إ / آ / ٱ -> ا
 * - Normalizes ة -> ه
 * - Normalizes ى / ئ -> ي
 * - Normalizes ؤ -> و
 * - Collapses whitespace and lowercases Latin letters
 */
export function normalizeArabic(text: string): string {
  if (!text) return '';
  return normalizeDigits(text)
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export interface SearchableStudentFields {
  fullName: string;
  normalizedName: string;
  uniEmail: string;
  personalEmail: string;
  phone: string;
  notes?: string;
}

/**
 * Matches a student against a search query across Arabic-normalized name, emails, and phone.
 */
export function matchesSmartSearch(
  student: SearchableStudentFields,
  rawQuery: string
): boolean {
  const q = normalizeArabic(rawQuery);
  if (!q) return true;

  const tokens = q.split(' ').filter(Boolean);
  const nameNorm = student.normalizedName || normalizeArabic(student.fullName);
  const haystack = [
    nameNorm,
    student.uniEmail.toLowerCase(),
    student.personalEmail.toLowerCase(),
    normalizeDigits(student.phone).replace(/[\s\-()]/g, ''),
    normalizeArabic(student.notes || ''),
  ].join(' ');

  return tokens.every((token) => haystack.includes(token));
}

/**
 * Converts a local phone (e.g. 07701234567 or +964 770...) into a clean wa.me URL.
 */
export function formatWhatsAppUrl(phone: string): string | null {
  const digits = normalizeDigits(phone).replace(/[^\d+]/g, '');
  if (!digits) return null;
  let cleaned = digits.replace(/^\+/, '');
  if (cleaned.startsWith('00')) {
    cleaned = cleaned.slice(2);
  }
  if (cleaned.startsWith('07') && cleaned.length === 11) {
    cleaned = '964' + cleaned.slice(1);
  } else if (cleaned.startsWith('7') && cleaned.length === 10) {
    cleaned = '964' + cleaned;
  }
  if (cleaned.length < 8) return null;
  return `https://wa.me/${cleaned}`;
}

/**
 * Cleans a phone number for tel: href.
 */
export function formatTelHref(phone: string): string {
  const normalized = normalizeDigits(phone).replace(/[^\d+]/g, '');
  return normalized ? `tel:${normalized}` : '';
}
