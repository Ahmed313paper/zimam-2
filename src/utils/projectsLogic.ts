import { Language, ProjectGroup, ProjectSubject, Student } from '../types/zimam';

export type NamingStyle = 'alpha' | 'numeric' | 'custom';

export function generateGroupLabel(
  index: number,
  style: NamingStyle,
  language: Language
): string {
  if (style === 'numeric') {
    return language === 'ar' ? `كروب ${index + 1}` : `Group ${index + 1}`;
  }
  // Alpha (A..Z, then AA, AB...)
  let n = index;
  let letters = '';
  do {
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);

  return `Group ${letters}`;
}

/**
 * Parses a group label back into its 0-based index for gap-filling sequence detection.
 * Supports "Group A".."Group Z", "Group AA".., and numeric "كروب 1" / "Group 1".
 */
export function parseGroupLabelIndex(label: string, style: NamingStyle): number | null {
  const trimmed = label.trim();
  if (!trimmed) return null;

  if (style === 'numeric') {
    const match = trimmed.match(/(\d+)$/);
    if (!match) return null;
    const num = parseInt(match[1], 10);
    return Number.isFinite(num) && num >= 1 ? num - 1 : null;
  }

  // Alpha ("Group A", "Group AA", or standalone "A".."Z")
  const match = trimmed.match(/(?:^|\s)([A-Za-z]+)$/);
  if (!match) return null;
  const letters = match[1].toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i) - 64; // A=1..Z=26
    if (code < 1 || code > 26) return null;
    index = index * 26 + code;
  }
  return index - 1;
}

/**
 * Scans existing groups for the lowest missing index first (e.g. A..F with A deleted -> A, then G).
 */
export function getNextAvailableGroupLabel(
  existingGroups: ProjectGroup[],
  style: NamingStyle,
  language: Language
): string {
  const usedIndices = new Set<number>();
  const effectiveStyle: NamingStyle = style === 'custom' ? 'alpha' : style;
  for (const grp of existingGroups) {
    const idx = parseGroupLabelIndex(grp.label, effectiveStyle);
    if (idx !== null && idx >= 0) {
      usedIndices.add(idx);
    }
  }
  let candidate = 0;
  while (usedIndices.has(candidate)) {
    candidate += 1;
  }
  return generateGroupLabel(candidate, style, language);
}

export function reorderGroups<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function getEligibleWheelGroups(groups: ProjectGroup[]): ProjectGroup[] {
  return groups.filter((g) => !g.presented);
}

export function getPresentedGroups(groups: ProjectGroup[]): ProjectGroup[] {
  return groups.filter((g) => !!g.presented);
}

function shuffleArray<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function splitStudentsIntoGroups(params: {
  students: Student[];
  byMode: 'groupCount' | 'membersPerGroup';
  value: number;
  namingStyle: NamingStyle;
  shuffle: boolean;
  language: Language;
  rng?: () => number;
}): ProjectGroup[] {
  const { students, byMode, value, namingStyle, shuffle, language, rng } = params;
  if (students.length === 0) return [];

  const sanitizedVal = Math.max(1, Math.floor(value));
  let groupCount =
    byMode === 'groupCount'
      ? Math.min(sanitizedVal, students.length)
      : Math.max(1, Math.ceil(students.length / sanitizedVal));

  groupCount = Math.max(1, groupCount);

  const ordered = shuffle
    ? shuffleArray(students, rng)
    : [...students].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'));

  const baseSize = Math.floor(ordered.length / groupCount);
  const remainder = ordered.length % groupCount;

  const groups: ProjectGroup[] = [];
  let cursor = 0;
  const now = Date.now();

  for (let i = 0; i < groupCount; i++) {
    const size = baseSize + (i < remainder ? 1 : 0);
    const slice = ordered.slice(cursor, cursor + size);
    cursor += size;
    groups.push({
      id: `grp_${now}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      label: generateGroupLabel(i, namingStyle, language),
      projectName: '',
      leaderId: null,
      memberIds: slice.map((s) => s.id),
    });
  }

  return groups;
}

export function getUnassignedStudents(
  students: Student[],
  groups: ProjectGroup[]
): Student[] {
  const assignedIds = new Set<string>();
  for (const g of groups) {
    for (const id of g.memberIds) assignedIds.add(id);
  }
  return students.filter((s) => !assignedIds.has(s.id));
}

export function distributeRemainingStudents(
  students: Student[],
  groups: ProjectGroup[],
  namingStyle: NamingStyle,
  language: Language
): ProjectGroup[] {
  const unassigned = getUnassignedStudents(students, groups);
  if (unassigned.length === 0) return groups;

  if (groups.length === 0) {
    return [
      {
        id: `grp_${Date.now()}_0`,
        label: generateGroupLabel(0, namingStyle, language),
        projectName: '',
        leaderId: null,
        memberIds: unassigned.map((s) => s.id),
      },
    ];
  }

  const nextGroups = groups.map((g) => ({
    ...g,
    memberIds: [...g.memberIds],
  }));

  // Always add next unassigned student to the group with the fewest members
  for (const st of unassigned) {
    let minIdx = 0;
    for (let i = 1; i < nextGroups.length; i++) {
      if (nextGroups[i].memberIds.length < nextGroups[minIdx].memberIds.length) {
        minIdx = i;
      }
    }
    nextGroups[minIdx].memberIds.push(st.id);
  }

  return nextGroups;
}

export function formatProjectGroupsForTelegram(
  subject: ProjectSubject,
  students: Student[],
  language: Language
): string {
  const studentsById = new Map<string, Student>();
  for (const s of students) studentsById.set(s.id, s);

  const title =
    language === 'ar'
      ? `📌 توزيع مجاميع مادة: ${subject.subjectName}`
      : `📌 Project Groups: ${subject.subjectName}`;

  const blocks = subject.groups.map((grp) => {
    const projectSuffix = grp.projectName ? ` — ${grp.projectName}` : '';
    const header = `🔹 ${grp.label}${projectSuffix}`;
    const members = grp.memberIds
      .map((id) => studentsById.get(id))
      .filter((s): s is Student => !!s);

    if (members.length === 0) {
      return `${header}\n   (${language === 'ar' ? 'فارغ' : 'Empty'})`;
    }

    const lines = members.map((m, idx) => {
      const crown = grp.leaderId === m.id ? ' 👑' : '';
      return `   ${idx + 1}. ${m.fullName}${crown}`;
    });
    return `${header}\n${lines.join('\n')}`;
  });

  const unassigned = getUnassignedStudents(students, subject.groups);
  if (unassigned.length > 0) {
    const uHeader =
      language === 'ar'
        ? `⚠️ غير موزّعين (${unassigned.length}):`
        : `⚠️ Unassigned (${unassigned.length}):`;
    const uLines = unassigned.map((s, i) => `   ${i + 1}. ${s.fullName}`);
    blocks.push(`${uHeader}\n${uLines.join('\n')}`);
  }

  return [title, '━━━━━━━━━━━━━━', ...blocks].join('\n\n');
}
