import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distributeRemainingStudents,
  formatProjectGroupsForTelegram,
  generateGroupLabel,
  getEligibleWheelGroups,
  getNextAvailableGroupLabel,
  getPresentedGroups,
  getUnassignedStudents,
  parseGroupLabelIndex,
  reorderGroups,
  splitStudentsIntoGroups,
} from './projectsLogic';
import { ProjectGroup, ProjectSubject, Student } from '../types/zimam';

function makeStudents(count: number): Student[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `s${i + 1}`,
    sectionId: 'sec_main',
    fullName: `Student ${String.fromCharCode(65 + i)}`,
    normalizedName: `student ${String.fromCharCode(97 + i)}`,
    uniEmail: '',
    personalEmail: '',
    phone: '',
    notes: '',
    orderIndex: i,
    createdAt: 1000 + i,
  }));
}

test('generateGroupLabel supports alpha and numeric conventions', () => {
  assert.equal(generateGroupLabel(0, 'alpha', 'ar'), 'Group A');
  assert.equal(generateGroupLabel(2, 'alpha', 'en'), 'Group C');
  assert.equal(generateGroupLabel(26, 'alpha', 'en'), 'Group AA');
  assert.equal(generateGroupLabel(0, 'numeric', 'ar'), 'كروب 1');
  assert.equal(generateGroupLabel(1, 'numeric', 'en'), 'Group 2');
});

test('smart gap-filling sequence fills deleted A first and then continues to G', () => {
  const mkGrp = (label: string): ProjectGroup => ({
    id: label,
    label,
    projectName: '',
    leaderId: null,
    memberIds: [],
  });

  // Groups A..F exist, delete A -> leaving B, C, D, E, F
  const withoutA = ['Group B', 'Group C', 'Group D', 'Group E', 'Group F'].map(mkGrp);
  const firstAdded = getNextAvailableGroupLabel(withoutA, 'alpha', 'ar');
  assert.equal(firstAdded, 'Group A');

  // Once A is restored (no gaps A..F), next added group is Group G
  const allAtoF = [...withoutA, mkGrp(firstAdded)];
  const nextAdded = getNextAvailableGroupLabel(allAtoF, 'alpha', 'ar');
  assert.equal(nextAdded, 'Group G');

  // Numeric gap filling: 1, 3, 4 -> fills 2 first, then 5
  const numericGap = ['كروب 1', 'كروب 3', 'كروب 4'].map(mkGrp);
  assert.equal(getNextAvailableGroupLabel(numericGap, 'numeric', 'ar'), 'كروب 2');
  assert.equal(
    getNextAvailableGroupLabel([...numericGap, mkGrp('كروب 2')], 'numeric', 'ar'),
    'كروب 5'
  );

  // Double-letter index parsing
  assert.equal(parseGroupLabelIndex('Group AA', 'alpha'), 26);
});

test('reorderGroups moves items accurately without mutating source', () => {
  const original = ['Group A', 'Group B', 'Group C', 'Group D'];
  const moved = reorderGroups(original, 0, 2);
  assert.deepEqual(moved, ['Group B', 'Group C', 'Group A', 'Group D']);
  assert.deepEqual(original, ['Group A', 'Group B', 'Group C', 'Group D']);
});

test('getEligibleWheelGroups excludes permanently presented groups', () => {
  const groups: ProjectGroup[] = [
    { id: '1', label: 'Group A', projectName: '', leaderId: null, memberIds: [], presented: true },
    { id: '2', label: 'Group B', projectName: '', leaderId: null, memberIds: [], presented: false },
    { id: '3', label: 'Group C', projectName: '', leaderId: null, memberIds: [] },
  ];
  assert.deepEqual(
    getEligibleWheelGroups(groups).map((g) => g.id),
    ['2', '3']
  );
  assert.deepEqual(
    getPresentedGroups(groups).map((g) => g.id),
    ['1']
  );
});

test('splitStudentsIntoGroups distributes remainders evenly without duplicates', () => {
  const students = makeStudents(10);
  const groups = splitStudentsIntoGroups({
    students,
    byMode: 'groupCount',
    value: 3,
    namingStyle: 'alpha',
    shuffle: false,
    language: 'ar',
  });

  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups.map((g) => g.memberIds.length),
    [4, 3, 3]
  );

  const allAssigned = groups.flatMap((g) => g.memberIds);
  assert.equal(new Set(allAssigned).size, 10);
  assert.equal(getUnassignedStudents(students, groups).length, 0);
});

test('splitStudentsIntoGroups handles membersPerGroup mode', () => {
  const students = makeStudents(7);
  const groups = splitStudentsIntoGroups({
    students,
    byMode: 'membersPerGroup',
    value: 3,
    namingStyle: 'numeric',
    shuffle: false,
    language: 'ar',
  });

  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups.map((g) => g.memberIds.length),
    [3, 2, 2]
  );
  assert.equal(groups[0].label, 'كروب 1');
});

test('getUnassignedStudents and distributeRemainingStudents balance correctly', () => {
  const students = makeStudents(5);
  const partialGroups = [
    {
      id: 'g1',
      label: 'Group A',
      projectName: 'Smart Grid',
      leaderId: 's1',
      memberIds: ['s1', 's2'],
    },
    {
      id: 'g2',
      label: 'Group B',
      projectName: '',
      leaderId: null,
      memberIds: ['s3'],
    },
  ];

  const unassigned = getUnassignedStudents(students, partialGroups);
  assert.deepEqual(
    unassigned.map((s) => s.id),
    ['s4', 's5']
  );

  const balanced = distributeRemainingStudents(students, partialGroups, 'alpha', 'ar');
  assert.equal(getUnassignedStudents(students, balanced).length, 0);
  assert.deepEqual(
    balanced.map((g) => g.memberIds.length),
    [3, 2]
  );
});

test('formatProjectGroupsForTelegram highlights leader crown and project title', () => {
  const students = makeStudents(3);
  const subject: ProjectSubject = {
    id: 'p1',
    sectionId: 'sec_main',
    subjectName: 'التصميم المعماري',
    namingStyle: 'alpha',
    groups: [
      {
        id: 'g1',
        label: 'Group A',
        projectName: 'البرج البيئي',
        leaderId: 's1',
        memberIds: ['s1', 's2'],
      },
    ],
    wheelOrder: [],
    createdAt: 1000,
  };

  const out = formatProjectGroupsForTelegram(subject, students, 'ar');
  assert.ok(out.includes('التصميم المعماري'));
  assert.ok(out.includes('Group A — البرج البيئي'));
  assert.ok(out.includes('Student A 👑'));
  assert.ok(out.includes('Student C')); // Unassigned listed cleanly
});
