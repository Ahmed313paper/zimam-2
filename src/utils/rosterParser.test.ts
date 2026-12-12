import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyEmail,
  extractPhone,
  parseRosterDocumentText,
  parseRosterText,
} from './rosterParser';
import { Student } from '../types/zimam';
import { normalizeArabic } from './arabicNormalize';

test('classifyEmail separates university emails from personal emails', () => {
  assert.equal(classifyEmail('sara@nahrainuniv.edu.iq'), 'uni');
  assert.equal(classifyEmail('ali@student.uobaghdad.edu.iq'), 'uni');
  assert.equal(classifyEmail('omar@ox.ac.uk'), 'uni');
  assert.equal(classifyEmail('sara99@gmail.com'), 'personal');
  assert.equal(classifyEmail('ali@yahoo.com'), 'personal');
  assert.equal(classifyEmail('noor@outlook.com'), 'personal');
});

test('extractPhone pulls Iraqi and international phone numbers cleanly', () => {
  const res1 = extractPhone('1. علي حسن +964 770 123 4567 ali@gmail.com');
  assert.equal(res1.phone, '+9647701234567');

  const res2 = extractPhone('زهراء كريم ٠٧٨٠١١٢٢٣٣٤');
  assert.equal(res2.phone, '07801122334');

  const res3 = extractPhone('1\tطالب 1\t\t07701234500');
  assert.equal(res3.phone, '07701234500');
});

test('parseRosterText skips headers, strips serials, classifies emails, and detects Smart Merge', () => {
  const existing: Student[] = [
    {
      id: 'stu_1',
      sectionId: 'sec_main',
      fullName: 'أحمد محمد علي',
      normalizedName: normalizeArabic('أحمد محمد علي'),
      uniEmail: '',
      personalEmail: '',
      phone: '',
      notes: '',
      orderIndex: 0,
      createdAt: 1000,
    },
  ];

  const input = [
    'ت | الاسم الكامل | البريد الجامعي | الهاتف',
    '1. احمد محمد علي | ahmed.m@coeng.edu.iq | 07701234567 | ahmed@gmail.com',
    '2- فاطمة الزهراء كريم  fatima@yahoo.com  07819998877',
    'صباحي',
  ].join('\n');

  const parsed = parseRosterText(input, existing);
  assert.equal(parsed.length, 2);

  assert.equal(parsed[0].action, 'merge');
  assert.equal(parsed[0].matchedStudentId, 'stu_1');
  assert.equal(parsed[0].uniEmail, 'ahmed.m@coeng.edu.iq');
  assert.equal(parsed[0].personalEmail, 'ahmed@gmail.com');
  assert.equal(parsed[0].phone, '07701234567');

  assert.equal(parsed[1].action, 'new');
  assert.equal(parsed[1].fullName, 'فاطمة الزهراء كريم');
  assert.equal(parsed[1].personalEmail, 'fatima@yahoo.com');
  assert.equal(parsed[1].phone, '07819998877');
});

test('parseRosterDocumentText extracts Zone 1 header metadata and ignores metadata rows in Zone 2', () => {
  const docText = [
    'جامعة النهرين - كلية الهندسة - قسم هندسة الحاسوب',
    'المرحلة الرابعة - صباحي | العام الدراسي: 2025-2026',
    'المادة: هياكل البيانات | أستاذ المادة: أ.م.د. علي حسن كريم',
    'التاريخ: 2026/12/11',
    'ت\tالاسم الكامل\tالبريد الجامعي\tالهاتف',
    '1\tنور الهدى صباح\tnoor@nahrainuniv.edu.iq\t07701112233',
    '2\tمحمد جاسم رشيد\tmohammed@gmail.com\t07801112233',
  ].join('\n');

  const doc = parseRosterDocumentText(docText);

  assert.equal(doc.headerMeta.university, 'جامعة النهرين');
  assert.equal(doc.headerMeta.college, 'كلية الهندسة');
  assert.equal(doc.headerMeta.department, 'قسم هندسة الحاسوب');
  assert.equal(doc.headerMeta.stage, 'المرحلة الرابعة - صباحي');
  assert.equal(doc.headerMeta.academicYear, '2025-2026');
  assert.equal(doc.headerMeta.subject, 'هياكل البيانات');
  assert.equal(doc.headerMeta.professor, 'أ.م.د. علي حسن كريم');
  assert.equal(doc.headerMeta.date, '2026/12/11');

  assert.equal(doc.entries.length, 2);
  assert.equal(doc.entries[0].fullName, 'نور الهدى صباح');
  assert.equal(doc.entries[1].fullName, 'محمد جاسم رشيد');
});

test('parseRosterDocumentText handles English metadata keywords and tabular key-value pairs', () => {
  const docText = [
    'University of Technology',
    'College of Computer Science',
    'Department of Software Engineering',
    'Stage: 3rd Year',
    'Subject\tOperating Systems',
    'د. سارة عبد الله',
    '2026/2027',
    '11-12-2026',
    '1. Zaid Tareq Hamad zaid@uotechnology.edu.iq',
  ].join('\n');

  const doc = parseRosterDocumentText(docText);

  assert.equal(doc.headerMeta.university, 'University of Technology');
  assert.equal(doc.headerMeta.college, 'College of Computer Science');
  assert.equal(doc.headerMeta.department, 'Department of Software Engineering');
  assert.equal(doc.headerMeta.stage, '3rd Year');
  assert.equal(doc.headerMeta.subject, 'Operating Systems');
  assert.equal(doc.headerMeta.professor, 'د. سارة عبد الله');
  assert.equal(doc.headerMeta.academicYear, '2026-2027');
  assert.equal(doc.headerMeta.date, '11-12-2026');

  assert.equal(doc.entries.length, 1);
  assert.equal(doc.entries[0].fullName, 'Zaid Tareq Hamad');
});
