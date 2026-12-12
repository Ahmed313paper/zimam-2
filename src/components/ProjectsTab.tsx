import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Crown,
  Disc3,
  Edit3,
  FolderKanban,
  GripVertical,
  Layers,
  Minus,
  MoreHorizontal,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { Language, ProjectGroup, ProjectSubject, Student, TrackingSession } from '../types/zimam';
import { matchesSmartSearch } from '../utils/arabicNormalize';
import {
  distributeRemainingStudents,
  generateGroupLabel,
  getNextAvailableGroupLabel,
  getUnassignedStudents,
  NamingStyle,
  reorderGroups,
  splitStudentsIntoGroups,
} from '../utils/projectsLogic';
import { ConfirmDialog, ModalSheet } from './CustomUI';
import { PickerWheelPanel } from './PickerWheelPanel';

interface ProjectsTabProps {
  language: Language;
  activeSectionId: string;
  students: Student[];
  sessions: TrackingSession[];
  subjects: ProjectSubject[];
  selectedSubjectId: string | null;
  onSelectSubject: (id: string) => void;
  onSaveSubject: (subject: ProjectSubject) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onExportWheelOrder?: () => void;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning') => void;
}

export const ProjectsTab: React.FC<ProjectsTabProps> = ({
  language,
  activeSectionId,
  students,
  sessions,
  subjects,
  selectedSubjectId,
  onSelectSubject,
  onSaveSubject,
  onDeleteSubject,
  onExportWheelOrder,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'groups' | 'wheel'>('groups');

  // Create / Rename / Delete subject modals
  const [newSubjectModalOpen, setNewSubjectModalOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [subjectOptionsOpen, setSubjectOptionsOpen] = useState(false);
  const [renameSubjectValue, setRenameSubjectValue] = useState('');
  const [deleteSubjectTarget, setDeleteSubjectTarget] = useState<ProjectSubject | null>(null);

  // Quick Setup / Generator bottom sheet state
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [splitMode, setSplitMode] = useState<'equal' | 'manual'>('equal');
  const [equalBy, setEqualBy] = useState<'groupCount' | 'membersPerGroup'>('groupCount');
  const [equalValue, setEqualValue] = useState('4');
  const [shuffleOrder, setShuffleOrder] = useState(true);

  // Assign student modal for a specific group
  const [assignTargetGroupId, setAssignTargetGroupId] = useState<string | null>(null);
  const [assignSearch, setAssignSearch] = useState('');

  // Unassigned bottom sheet state
  const [unassignedSheetOpen, setUnassignedSheetOpen] = useState(false);
  const [unassignedSearch, setUnassignedSearch] = useState('');

  // Single-active accordion group editor & pointer-event drag reordering state
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [dragGroups, setDragGroups] = useState<ProjectGroup[] | null>(null);
  const dragGroupsRef = useRef<ProjectGroup[] | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const cleanupDragRef = useRef<(() => void) | null>(null);

  const activeSubject = useMemo(() => {
    if (selectedSubjectId) {
      const found = subjects.find((s) => s.id === selectedSubjectId);
      if (found) return found;
    }
    return subjects[0] || null;
  }, [subjects, selectedSubjectId]);

  useEffect(() => {
    setExpandedGroupId(null);
  }, [activeSubject?.id]);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

  const studentsById = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const unassignedStudents = useMemo(() => {
    if (!activeSubject) return [];
    return getUnassignedStudents(students, activeSubject.groups);
  }, [students, activeSubject]);

  const filteredUnassignedForAssign = useMemo(() => {
    return unassignedStudents.filter((s) => matchesSmartSearch(s, assignSearch));
  }, [unassignedStudents, assignSearch]);

  const filteredUnassignedTray = useMemo(() => {
    return unassignedStudents.filter((s) => matchesSmartSearch(s, unassignedSearch));
  }, [unassignedStudents, unassignedSearch]);

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    const created: ProjectSubject = {
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId: activeSectionId,
      subjectName: trimmed,
      namingStyle: 'alpha',
      groups: [],
      wheelOrder: [],
      createdAt: Date.now(),
    };
    await onSaveSubject(created);
    onSelectSubject(created.id);
    setNewSubjectName('');
    setNewSubjectModalOpen(false);
    onNotify(
      language === 'ar' ? `تمت إضافة مادة "${trimmed}"` : `Added subject "${trimmed}"`,
      'success'
    );
  };

  const handleChangeNamingStyle = async (style: NamingStyle) => {
    if (!activeSubject) return;
    const renamedGroups = activeSubject.groups.map((g, idx) => ({
      ...g,
      label:
        style === 'custom'
          ? g.label
          : generateGroupLabel(idx, style, language),
    }));
    await onSaveSubject({
      ...activeSubject,
      namingStyle: style,
      groups: renamedGroups,
    });
  };

  const handleRenameActiveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const trimmed = renameSubjectValue.trim();
    if (!trimmed) return;
    await onSaveSubject({
      ...activeSubject,
      subjectName: trimmed,
    });
    setSubjectOptionsOpen(false);
    onNotify(
      language === 'ar' ? `تمت إعادة التسمية إلى "${trimmed}"` : `Renamed to "${trimmed}"`,
      'success'
    );
  };

  const handleRunEqualSplit = async () => {
    if (!activeSubject) return;
    if (students.length === 0) {
      onNotify(
        language === 'ar' ? 'أضف طلاباً في تبويب الدفعة أولاً' : 'Add students in Batch tab first',
        'warning'
      );
      return;
    }
    const num = Math.max(1, parseInt(equalValue, 10) || 1);
    const groups = splitStudentsIntoGroups({
      students,
      byMode: equalBy,
      value: num,
      namingStyle: activeSubject.namingStyle,
      shuffle: shuffleOrder,
      language,
    });
    await onSaveSubject({
      ...activeSubject,
      groups,
      wheelOrder: [],
    });
    setExpandedGroupId(null);
    setGeneratorOpen(false);
    onNotify(
      language === 'ar'
        ? `تم توزيع ${students.length} طالب على ${groups.length} كروبات`
        : `Split ${students.length} students into ${groups.length} groups`,
      'success'
    );
  };

  const handleAddManualGroup = async () => {
    if (!activeSubject) return;
    const nextLabel = getNextAvailableGroupLabel(
      activeSubject.groups,
      activeSubject.namingStyle,
      language
    );
    const nextGroup: ProjectGroup = {
      id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: nextLabel,
      projectName: '',
      leaderId: null,
      memberIds: [],
      presented: false,
    };
    await onSaveSubject({
      ...activeSubject,
      groups: [...activeSubject.groups, nextGroup],
    });
    setExpandedGroupId(nextGroup.id);
  };

  const handleSaveAndAddNextGroup = async () => {
    await handleAddManualGroup();
  };

  const updateGroup = async (groupId: string, patch: Partial<ProjectGroup>) => {
    if (!activeSubject) return;
    await onSaveSubject({
      ...activeSubject,
      groups: activeSubject.groups.map((g) => (g.id === groupId ? { ...g, ...patch } : g)),
    });
  };

  const deleteGroup = async (groupId: string) => {
    if (!activeSubject) return;
    if (expandedGroupId === groupId) {
      setExpandedGroupId(null);
    }
    await onSaveSubject({
      ...activeSubject,
      groups: activeSubject.groups.filter((g) => g.id !== groupId),
    });
  };

  const togglePresented = async (group: ProjectGroup) => {
    await updateGroup(group.id, { presented: !group.presented });
  };

  const toggleLeader = async (group: ProjectGroup, studentId: string) => {
    const nextLeader = group.leaderId === studentId ? null : studentId;
    await updateGroup(group.id, { leaderId: nextLeader });
  };

  const removeMember = async (group: ProjectGroup, studentId: string) => {
    await updateGroup(group.id, {
      memberIds: group.memberIds.filter((id) => id !== studentId),
      leaderId: group.leaderId === studentId ? null : group.leaderId,
    });
  };

  const assignStudentToGroup = async (groupId: string, studentId: string) => {
    if (!activeSubject) return;
    const target = activeSubject.groups.find((g) => g.id === groupId);
    if (!target || target.memberIds.includes(studentId)) return;

    // Ensure student is not duplicated in any other group
    const cleanedGroups = activeSubject.groups.map((g) => {
      if (g.id === groupId) {
        return { ...g, memberIds: [...g.memberIds, studentId] };
      }
      return {
        ...g,
        memberIds: g.memberIds.filter((id) => id !== studentId),
        leaderId: g.leaderId === studentId ? null : g.leaderId,
      };
    });

    await onSaveSubject({
      ...activeSubject,
      groups: cleanedGroups,
    });
  };

  const handleAutoDistributeRemaining = async () => {
    if (!activeSubject) return;
    const updatedGroups = distributeRemainingStudents(
      students,
      activeSubject.groups,
      activeSubject.namingStyle,
      language
    );
    await onSaveSubject({
      ...activeSubject,
      groups: updatedGroups,
    });
    onNotify(
      language === 'ar' ? 'تم توزيع الطلاب المتبقين بالتساوي' : 'Remaining students balanced',
      'success'
    );
  };

  const handleStartGroupDrag = (e: React.PointerEvent, groupId: string) => {
    if (!activeSubject || activeSubject.groups.length < 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    cleanupDragRef.current?.();

    const subjectSnapshot = activeSubject;
    const initial = [...subjectSnapshot.groups];
    dragGroupsRef.current = initial;
    setDragGroups(initial);
    setDraggingGroupId(groupId);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const currentList = dragGroupsRef.current;
      if (!currentList) return;
      const fromIdx = currentList.findIndex((g) => g.id === groupId);
      if (fromIdx === -1) return;

      const pointerY = moveEvent.clientY;
      let targetIdx = fromIdx;

      for (let i = 0; i < currentList.length; i++) {
        const candidate = currentList[i];
        if (candidate.id === groupId) continue;
        const el = cardRefs.current.get(candidate.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (i < fromIdx && pointerY < midY) {
          targetIdx = i;
          break;
        }
        if (i > fromIdx && pointerY > midY) {
          targetIdx = i;
        }
      }

      if (targetIdx !== fromIdx) {
        const next = reorderGroups(currentList, fromIdx, targetIdx);
        dragGroupsRef.current = next;
        setDragGroups(next);
      }
    };

    const detachListeners = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      cleanupDragRef.current = null;
    };

    const handlePointerEnd = async () => {
      detachListeners();
      const finalGroups = dragGroupsRef.current;
      dragGroupsRef.current = null;
      setDraggingGroupId(null);
      setDragGroups(null);

      if (finalGroups) {
        const changed = finalGroups.some(
          (g, idx) => subjectSnapshot.groups[idx]?.id !== g.id
        );
        if (changed) {
          await onSaveSubject({
            ...subjectSnapshot,
            groups: finalGroups,
          });
        }
      }
    };

    cleanupDragRef.current = detachListeners;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-3 pb-32 space-y-3.5">
      {/* 1. Compact Subject Selector Strip + Subject Options Menu */}
      <div className="flex items-center gap-2 select-none">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1 min-w-0">
          {subjects.map((subj) => {
            const active = activeSubject?.id === subj.id;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => onSelectSubject(subj.id)}
                className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 whitespace-nowrap flex items-center gap-1.5 transition-colors"
                style={{
                  backgroundColor: active ? '#EA580C' : 'var(--bg-card)',
                  borderColor: active ? '#EA580C' : 'var(--border-hairline)',
                  color: active ? '#FFFFFF' : 'var(--text-secondary)',
                }}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{subj.subjectName}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setNewSubjectModalOpen(true)}
            className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 whitespace-nowrap flex items-center gap-1"
            style={{
              backgroundColor: 'var(--accent-tint)',
              borderColor: 'var(--accent-tint-border)',
              color: '#FB923C',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'مادة' : 'Subject'}</span>
          </button>
        </div>

        {activeSubject && (
          <button
            type="button"
            onClick={() => {
              setRenameSubjectValue(activeSubject.subjectName);
              setSubjectOptionsOpen(true);
            }}
            aria-label={language === 'ar' ? 'خيارات المادة' : 'Subject options'}
            className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-opacity hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        )}
      </div>

      {!activeSubject ? (
        /* Empty State when no subjects created yet */
        <div
          className="p-7 rounded-3xl border text-center space-y-4 mt-2"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
          >
            <FolderKanban className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-extrabold">
              {language === 'ar' ? 'لا توجد مواد مشاريع بعد' : 'No Project Subjects Yet'}
            </h2>
            <p
              className="text-xs leading-relaxed max-w-sm mx-auto"
              style={{ color: 'var(--text-muted)' }}
            >
              {language === 'ar'
                ? 'أنشئ مادة دراسية لتقسيم طلبة الدفعة إلى كروبات مستقلة، وتعيين القادة، وإدارة قرعة العروض بالعجلة الدوارة.'
                : 'Create a subject to split your batch into independent project groups, assign leaders, and spin the picker wheel.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewSubjectModalOpen(true)}
            className="min-h-[46px] px-6 rounded-2xl text-sm font-bold text-white inline-flex items-center gap-2"
            style={{ backgroundColor: '#EA580C' }}
          >
            <Plus className="w-4 h-4" />
            <span>{language === 'ar' ? 'إنشاء أول مادة' : 'Create First Subject'}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Active Subject Title & Delete Action + 2-Way Segmented Switch */}
          <div
            className="grid grid-cols-2 p-1 rounded-2xl border select-none"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <button
              type="button"
              onClick={() => setSubTab('groups')}
              className="min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap"
              style={{
                backgroundColor: subTab === 'groups' ? '#EA580C' : 'transparent',
                color: subTab === 'groups' ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              <span>{language === 'ar' ? 'المجاميع' : 'Groups'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('wheel')}
              className="min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all whitespace-nowrap"
              style={{
                backgroundColor: subTab === 'wheel' ? '#EA580C' : 'transparent',
                color: subTab === 'wheel' ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              <Disc3 className="w-4 h-4 shrink-0" />
              <span>{language === 'ar' ? 'العجلة الدوارة' : 'Picker Wheel'}</span>
            </button>
          </div>

          {subTab === 'groups' ? (
            <div className="space-y-3.5">
              {/* Clean Empty State vs Slim Single-Row Action Bar */}
              {activeSubject.groups.length === 0 ? (
                <div
                  className="p-6 rounded-3xl border text-center space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div
                    className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
                    style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
                  >
                    <FolderKanban className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold">
                      {language === 'ar'
                        ? `توزيع مجاميع "${activeSubject.subjectName}"`
                        : `Groups for "${activeSubject.subjectName}"`}
                    </h3>
                    <p className="text-xs max-w-xs mx-auto" style={{ color: 'var(--text-muted)' }}>
                      {language === 'ar'
                        ? 'قسّم طلبة الدفعة تلقائياً بعدد الكروبات أو الأعضاء، أو أنشئ كروباً يدوياً.'
                        : 'Auto-split the batch into equal groups or create groups manually.'}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSplitMode('equal');
                        setGeneratorOpen(true);
                      }}
                      className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-2"
                      style={{ backgroundColor: '#EA580C' }}
                    >
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>
                        {language === 'ar'
                          ? 'تقسيم الدفعة تلقائياً'
                          : 'Auto-Split Batch'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddManualGroup}
                      className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Plus className="w-4 h-4 text-[#EA580C] shrink-0" />
                      <span>
                        {language === 'ar' ? 'إنشاء كروب يدوي' : 'Create Manual Group'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSplitMode('equal');
                      setGeneratorOpen(true);
                    }}
                    className="flex-1 min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--accent-tint)',
                      borderColor: 'var(--accent-tint-border)',
                      color: '#FB923C',
                    }}
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'ar' ? 'إعادة التقسيم' : 'Re-Split Groups'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddManualGroup}
                    className="flex-1 min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                    <span>{language === 'ar' ? 'كروب جديد' : 'New Group'}</span>
                  </button>
                </div>
              )}

              {/* Group Cards (Single-Active Collapsible Accordion + Touch/Mouse Drag-and-Drop) */}
              {activeSubject.groups.length > 0 && (
                <div className="space-y-2.5">
                  {(dragGroups ?? activeSubject.groups).map((group) => {
                    const leader = group.leaderId ? studentsById.get(group.leaderId) : null;
                    const members = group.memberIds
                      .map((id) => studentsById.get(id))
                      .filter((s): s is Student => !!s);
                    const isExpanded = expandedGroupId === group.id && !draggingGroupId;
                    const isDragging = draggingGroupId === group.id;
                    const isPresented = !!group.presented;

                    return (
                      <div
                        key={group.id}
                        ref={(el) => {
                          if (el) {
                            cardRefs.current.set(group.id, el);
                          } else {
                            cardRefs.current.delete(group.id);
                          }
                        }}
                        data-group-card={group.id}
                        className={`p-3 rounded-2xl border transition-all duration-200 ${
                          isDragging ? 'relative z-20 scale-[1.02]' : ''
                        }`}
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: isDragging
                            ? '#EA580C'
                            : isExpanded
                              ? 'rgba(234, 88, 12, 0.45)'
                              : isPresented
                                ? 'rgba(16, 185, 129, 0.28)'
                                : 'var(--border-hairline)',
                          boxShadow: isDragging
                            ? '0 16px 34px -8px rgba(234, 88, 12, 0.45)'
                            : undefined,
                        }}
                      >
                        {/* Top Header Row: Drag Handle + Group Badge + Project Title + Presented Toggle + Right Arrow › */}
                        <div className="flex items-center gap-1.5 min-w-0">
                          {activeSubject.groups.length > 1 && (
                            <button
                              type="button"
                              onPointerDown={(e) => handleStartGroupDrag(e, group.id)}
                              aria-label={
                                language === 'ar'
                                  ? `إعادة ترتيب ${group.label}`
                                  : `Reorder ${group.label}`
                              }
                              title={
                                language === 'ar' ? 'اسحب لإعادة الترتيب' : 'Drag to reorder'
                              }
                              className="w-8 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing hover:bg-white/5"
                              style={{
                                color: isDragging ? '#FB923C' : 'var(--text-muted)',
                                touchAction: 'none',
                              }}
                            >
                              <GripVertical className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroupId((prev) =>
                                prev === group.id ? null : group.id
                              )
                            }
                            aria-expanded={isExpanded}
                            className="flex-1 min-w-0 flex items-center gap-2 py-1 text-start"
                          >
                            <span
                              className="px-2.5 py-1 rounded-xl text-xs font-extrabold shrink-0"
                              style={{
                                backgroundColor: isPresented
                                  ? 'rgba(16, 185, 129, 0.16)'
                                  : '#EA580C',
                                color: isPresented ? '#34D399' : '#FFFFFF',
                              }}
                            >
                              {group.label}
                            </span>

                            <span
                              className="text-xs font-bold truncate"
                              style={{
                                color: group.projectName
                                  ? 'var(--text-primary)'
                                  : 'var(--text-muted)',
                              }}
                            >
                              {group.projectName ||
                                (language === 'ar'
                                  ? `${members.length} أعضاء`
                                  : `${members.length} members`)}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => togglePresented(group)}
                            aria-pressed={isPresented}
                            className="min-h-[30px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                            style={{
                              backgroundColor: isPresented
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'var(--bg-elevated)',
                              borderColor: isPresented
                                ? 'rgba(16, 185, 129, 0.4)'
                                : 'var(--border-hairline)',
                              color: isPresented ? '#34D399' : 'var(--text-secondary)',
                            }}
                          >
                            {isPresented && <Check className="w-3 h-3 shrink-0" />}
                            <span>
                              {isPresented
                                ? language === 'ar'
                                  ? 'تم التقديم'
                                  : 'Presented'
                                : language === 'ar'
                                  ? 'قيد الانتظار'
                                  : 'Pending'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroupId((prev) =>
                                prev === group.id ? null : group.id
                              )
                            }
                            aria-label={
                              isExpanded
                                ? language === 'ar'
                                  ? `طي ${group.label}`
                                  : `Collapse ${group.label}`
                                : language === 'ar'
                                  ? `توسيع ${group.label}`
                                  : `Expand ${group.label}`
                            }
                            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 hover:bg-white/5"
                          >
                            <ChevronRight
                              className="w-4 h-4 shrink-0 transition-transform duration-300"
                              style={{
                                color: isExpanded ? '#FB923C' : 'var(--text-muted)',
                                transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                              }}
                            />
                          </button>
                        </div>

                        {/* Collapsed Second Row: Compact Inline Member List (Leader highlighted in warm orange) */}
                        {!isExpanded && (
                          <button
                            type="button"
                            onClick={() => setExpandedGroupId(group.id)}
                            className="w-full mt-2 pt-2 border-t text-start flex items-center flex-wrap gap-x-2 gap-y-1 text-xs leading-relaxed"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            {members.length === 0 ? (
                              <span style={{ color: 'var(--text-muted)' }}>
                                {language === 'ar'
                                  ? 'لا يوجد أعضاء بعد • اضغط للإضافة والتعديل'
                                  : 'No members yet • Tap to edit'}
                              </span>
                            ) : (
                              members.map((member, mIdx) => {
                                const isLeader = group.leaderId === member.id;
                                return (
                                  <span
                                    key={member.id}
                                    className="inline-flex items-center gap-1"
                                    style={{
                                      color: isLeader ? '#FB923C' : 'var(--text-secondary)',
                                      fontWeight: isLeader ? 800 : 600,
                                    }}
                                  >
                                    {isLeader && (
                                      <Crown className="w-3 h-3 text-[#FB923C] shrink-0" />
                                    )}
                                    <span>{member.fullName}</span>
                                    {mIdx < members.length - 1 && (
                                      <span
                                        aria-hidden="true"
                                        style={{ color: 'var(--text-muted)' }}
                                      >
                                        •
                                      </span>
                                    )}
                                  </span>
                                );
                              })
                            )}
                          </button>
                        )}

                        {/* Expanded Accordion Editor */}
                        <div
                          className="accordion-grid"
                          data-open={isExpanded ? 'true' : 'false'}
                          aria-hidden={!isExpanded}
                        >
                          <div className="accordion-inner">
                            <div
                              className="pt-3 mt-2.5 border-t space-y-3"
                              style={{ borderColor: 'var(--border-hairline)' }}
                            >
                              {/* Editable Group Name & Project Title */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <label className="block space-y-1">
                                  <span
                                    className="text-[11px] font-bold"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {language === 'ar' ? 'اسم الكروب' : 'Group Name'}
                                  </span>
                                  <input
                                    type="text"
                                    autoComplete="off"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    value={group.label}
                                    onChange={(e) =>
                                      updateGroup(group.id, { label: e.target.value })
                                    }
                                    className="w-full min-h-[38px] px-3 rounded-xl border text-xs font-extrabold outline-none focus:ring-2 focus:ring-[#EA580C]"
                                    style={{
                                      backgroundColor: 'var(--bg-input)',
                                      borderColor: 'var(--border-hairline)',
                                      color: 'var(--text-primary)',
                                    }}
                                  />
                                </label>

                                <label className="block space-y-1">
                                  <span
                                    className="text-[11px] font-bold"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {language === 'ar' ? 'اسم المشروع' : 'Project Title'}
                                  </span>
                                  <input
                                    type="text"
                                    autoComplete="off"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    value={group.projectName}
                                    onChange={(e) =>
                                      updateGroup(group.id, { projectName: e.target.value })
                                    }
                                    placeholder={
                                      language === 'ar'
                                        ? 'اسم المشروع (اختياري)...'
                                        : 'Project title (optional)...'
                                    }
                                    className="w-full min-h-[38px] px-3 rounded-xl border text-xs font-semibold outline-none focus:ring-2 focus:ring-[#EA580C]"
                                    style={{
                                      backgroundColor: 'var(--bg-input)',
                                      borderColor: 'var(--border-hairline)',
                                      color: 'var(--text-primary)',
                                    }}
                                  />
                                </label>
                              </div>

                              {/* Add Student + Delete Group Controls */}
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignSearch('');
                                    setAssignTargetGroupId(group.id);
                                  }}
                                  className="flex-1 min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5"
                                  style={{
                                    backgroundColor: 'var(--bg-elevated)',
                                    borderColor: 'var(--border-hairline)',
                                    color: '#FB923C',
                                  }}
                                >
                                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {language === 'ar' ? '+ إضافة طالب' : '+ Add Student'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => deleteGroup(group.id)}
                                  aria-label={
                                    language === 'ar'
                                      ? `حذف ${group.label}`
                                      : `Delete ${group.label}`
                                  }
                                  className="min-h-[38px] px-3 rounded-xl border text-xs font-bold text-red-400 flex items-center justify-center gap-1 hover:bg-red-500/10 shrink-0"
                                  style={{ borderColor: 'rgba(239, 68, 68, 0.3)' }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
                                </button>
                              </div>

                              {/* Leader Highlight Banner */}
                              {leader && (
                                <div
                                  className="px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5"
                                  style={{
                                    backgroundColor: 'var(--accent-tint)',
                                    borderColor: 'var(--accent-tint-border)',
                                    color: '#FB923C',
                                  }}
                                >
                                  <Crown className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {language === 'ar' ? 'قائد الكروب:' : 'Leader:'}{' '}
                                    <span style={{ color: 'var(--text-primary)' }}>
                                      {leader.fullName}
                                    </span>
                                  </span>
                                </div>
                              )}

                              {/* Members List with Leader Crown Selector & Remove */}
                              {members.length === 0 ? (
                                <div
                                  className="text-xs py-1 text-center"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {language === 'ar'
                                    ? 'لا يوجد أعضاء في هذا الكروب بعد'
                                    : 'No members assigned yet'}
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  {members.map((member) => {
                                    const isLeader = group.leaderId === member.id;
                                    return (
                                      <div
                                        key={member.id}
                                        className="px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2"
                                        style={{
                                          backgroundColor: 'var(--bg-elevated)',
                                          borderColor: isLeader
                                            ? 'rgba(234, 88, 12, 0.45)'
                                            : 'var(--border-hairline)',
                                        }}
                                      >
                                        <span className="text-xs font-semibold truncate">
                                          {member.fullName}
                                        </span>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => toggleLeader(group, member.id)}
                                            title={
                                              language === 'ar'
                                                ? 'تعيين قائد الكروب'
                                                : 'Toggle Leader'
                                            }
                                            aria-label={`Toggle leader for ${member.fullName}`}
                                            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                                            style={{
                                              backgroundColor: isLeader
                                                ? '#EA580C'
                                                : 'rgba(128,128,128,0.12)',
                                              color: isLeader ? '#FFFFFF' : 'var(--text-muted)',
                                            }}
                                          >
                                            <Crown className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => removeMember(group, member.id)}
                                            aria-label={`Remove ${member.fullName}`}
                                            className="w-8 h-8 rounded-lg flex items-center justify-center text-red-400 hover:bg-red-500/10"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Bottom Primary CTA: Save & Add Next Group + Collapse */}
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={handleSaveAndAddNextGroup}
                                  className="flex-1 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-extrabold text-white flex items-center justify-center gap-1.5 shadow-md active:scale-[0.99] transition-transform"
                                  style={{ backgroundColor: '#EA580C' }}
                                >
                                  <span>
                                    {language === 'ar'
                                      ? 'حفظ وإضافة الكروب التالي +'
                                      : 'Save & Add Next Group +'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setExpandedGroupId(null)}
                                  className="min-h-[42px] px-3.5 rounded-xl border text-xs font-bold shrink-0"
                                  style={{
                                    backgroundColor: 'var(--bg-elevated)',
                                    borderColor: 'var(--border-hairline)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {language === 'ar' ? 'تم' : 'Done'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          ) : (
            <PickerWheelPanel
              language={language}
              subject={activeSubject}
              students={students}
              sessions={sessions}
              onUpdateSubject={onSaveSubject}
              onExportWheelOrder={onExportWheelOrder}
              onNotify={onNotify}
            />
          )}
        </>
      )}

      {/* Modal: New Subject */}
      <ModalSheet
        isOpen={newSubjectModalOpen}
        onClose={() => setNewSubjectModalOpen(false)}
        title={language === 'ar' ? 'إضافة مادة مشاريع جديدة' : 'Add Project Subject'}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateSubject} className="p-5 space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {language === 'ar' ? 'اسم المادة الدراسية' : 'Subject Name'}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
              placeholder={
                language === 'ar'
                  ? 'مثال: التصميم المعماري / هياكل البيانات'
                  : 'e.g. Data Structures'
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>
          <button
            type="submit"
            disabled={!newSubjectName.trim()}
            className="w-full min-h-[46px] rounded-2xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: '#EA580C' }}
          >
            {language === 'ar' ? 'إنشاء المادة' : 'Create Subject'}
          </button>
        </form>
      </ModalSheet>

      {/* Modal: Searchable Unassigned Student Picker for a Group */}
      <ModalSheet
        isOpen={!!assignTargetGroupId}
        onClose={() => setAssignTargetGroupId(null)}
        title={language === 'ar' ? 'إضافة طالب غير موزّع' : 'Add Unassigned Student'}
        maxWidthClass="max-w-md"
      >
        <div className="p-5 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              autoComplete="off"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              placeholder={language === 'ar' ? 'ابحث بالاسم...' : 'Search student...'}
              className="w-full min-h-[42px] ps-10 pe-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {filteredUnassignedForAssign.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {language === 'ar'
                ? 'جميع طلبة الشعبة موزّعون حالياً على كروبات هذه المادة.'
                : 'All section students are already assigned in this subject.'}
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[46dvh] overflow-y-auto">
              {filteredUnassignedForAssign.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={async () => {
                    if (assignTargetGroupId) {
                      await assignStudentToGroup(assignTargetGroupId, st.id);
                    }
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border flex items-center justify-between text-start hover:border-[#EA580C]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <span className="text-sm font-semibold truncate">{st.fullName}</span>
                  <Plus className="w-4 h-4 text-[#EA580C] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </ModalSheet>

      {/* Floating Bottom Unassigned Students Pill */}
      {subTab === 'groups' && activeSubject && unassignedStudents.length > 0 && (
        <div className="fixed bottom-[72px] inset-x-0 z-30 flex justify-center pointer-events-none px-4">
          <button
            type="button"
            onClick={() => {
              setUnassignedSearch('');
              setUnassignedSheetOpen(true);
            }}
            className="pointer-events-auto min-h-[40px] px-4 rounded-full border shadow-xl flex items-center gap-2 text-xs font-extrabold backdrop-blur-md transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--bg-nav)',
              borderColor: 'rgba(245, 158, 11, 0.55)',
              color: '#FBBF24',
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums">
              {language === 'ar'
                ? `يوجد ${unassignedStudents.length} طالب غير موزّع • عرض / توزيع`
                : `${unassignedStudents.length} unassigned • View / Assign`}
            </span>
          </button>
        </div>
      )}

      {/* Bottom Sheet: Subject Options (Rename / Delete) */}
      <ModalSheet
        isOpen={subjectOptionsOpen && !!activeSubject}
        onClose={() => setSubjectOptionsOpen(false)}
        title={language === 'ar' ? 'خيارات المادة' : 'Subject Options'}
        subtitle={activeSubject?.subjectName}
        maxWidthClass="max-w-sm"
      >
        {activeSubject && (
          <div className="p-5 space-y-4">
            <form onSubmit={handleRenameActiveSubject} className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {language === 'ar' ? 'إعادة تسمية المادة' : 'Rename Subject'}
                </span>
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={renameSubjectValue}
                  onChange={(e) => setRenameSubjectValue(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </label>
              <button
                type="submit"
                disabled={!renameSubjectValue.trim()}
                className="w-full min-h-[44px] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: '#EA580C' }}
              >
                <Edit3 className="w-4 h-4" />
                <span>{language === 'ar' ? 'حفظ الاسم الجديد' : 'Save New Name'}</span>
              </button>
            </form>

            <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => {
                  setSubjectOptionsOpen(false);
                  setDeleteSubjectTarget(activeSubject);
                }}
                className="w-full min-h-[44px] rounded-2xl border text-xs font-bold text-red-400 flex items-center justify-center gap-2 hover:bg-red-500/10"
                style={{ borderColor: 'rgba(239, 68, 68, 0.35)' }}
              >
                <Trash2 className="w-4 h-4" />
                <span>{language === 'ar' ? 'حذف المادة نهائياً' : 'Delete Subject'}</span>
              </button>
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Bottom Sheet: Group Generator */}
      <ModalSheet
        isOpen={generatorOpen && !!activeSubject}
        onClose={() => setGeneratorOpen(false)}
        title={language === 'ar' ? 'منشئ وموزّع المجاميع' : 'Project Group Generator'}
        subtitle={activeSubject?.subjectName}
        maxWidthClass="max-w-md"
      >
        {activeSubject && (
          <div className="p-5 space-y-4">
            {/* Naming Style Selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                {language === 'ar' ? 'نمط تسمية الكروبات:' : 'Group Naming Style:'}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'alpha' as const, label: 'Group A, B, C' },
                    {
                      id: 'numeric' as const,
                      label: language === 'ar' ? 'كروب 1, 2, 3' : 'Group 1, 2, 3',
                    },
                    {
                      id: 'custom' as const,
                      label: language === 'ar' ? 'مخصصة' : 'Custom',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeNamingStyle(opt.id)}
                    className="min-h-[38px] px-2 rounded-xl border text-[11px] font-bold"
                    style={{
                      backgroundColor:
                        activeSubject.namingStyle === opt.id
                          ? 'var(--accent-tint)'
                          : 'var(--bg-elevated)',
                      borderColor:
                        activeSubject.namingStyle === opt.id
                          ? 'var(--accent-tint-border)'
                          : 'var(--border-hairline)',
                      color:
                        activeSubject.namingStyle === opt.id
                          ? '#FB923C'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Split Mode Switch */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                {language === 'ar' ? 'طريقة التقسيم:' : 'Split Mode:'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSplitMode('equal')}
                  className="min-h-[40px] px-3 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor:
                      splitMode === 'equal' ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor:
                      splitMode === 'equal' ? '#EA580C' : 'var(--border-hairline)',
                    color: splitMode === 'equal' ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  {language === 'ar' ? 'تقسيم متساوٍ تلقائي' : 'Equal Auto-Split'}
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('manual')}
                  className="min-h-[40px] px-3 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor:
                      splitMode === 'manual' ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor:
                      splitMode === 'manual' ? '#EA580C' : 'var(--border-hairline)',
                    color: splitMode === 'manual' ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  {language === 'ar' ? 'تقسيم متفاوت / يدوي' : 'Variable / Manual Split'}
                </button>
              </div>
            </div>

            {splitMode === 'equal' ? (
              <div className="space-y-3">
                <div
                  className="grid grid-cols-2 p-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setEqualBy('groupCount')}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs font-bold"
                    style={{
                      backgroundColor: equalBy === 'groupCount' ? '#EA580C' : 'transparent',
                      color: equalBy === 'groupCount' ? '#FFFFFF' : 'var(--text-secondary)',
                    }}
                  >
                    {language === 'ar' ? 'عدد الكروبات' : '# of Groups'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEqualBy('membersPerGroup')}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs font-bold"
                    style={{
                      backgroundColor:
                        equalBy === 'membersPerGroup' ? '#EA580C' : 'transparent',
                      color:
                        equalBy === 'membersPerGroup' ? '#FFFFFF' : 'var(--text-secondary)',
                    }}
                  >
                    {language === 'ar' ? 'أعضاء كل كروب' : 'Members / Group'}
                  </button>
                </div>

                {/* Count Stepper + Shuffle Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease count"
                      onClick={() =>
                        setEqualValue((v) => String(Math.max(1, (parseInt(v, 10) || 1) - 1)))
                      }
                      className="w-10 h-10 rounded-xl border flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      autoComplete="off"
                      value={equalValue}
                      onChange={(e) => setEqualValue(e.target.value)}
                      aria-label="Split target number"
                      className="w-16 min-h-[40px] px-2 rounded-xl border text-center text-sm font-bold tabular-nums outline-none focus:ring-2 focus:ring-[#EA580C]"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Increase count"
                      onClick={() =>
                        setEqualValue((v) => String(Math.min(50, (parseInt(v, 10) || 1) + 1)))
                      }
                      className="w-10 h-10 rounded-xl border flex items-center justify-center"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShuffleOrder((s) => !s)}
                    className="min-h-[40px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5"
                    style={{
                      backgroundColor: shuffleOrder
                        ? 'var(--accent-tint)'
                        : 'var(--bg-elevated)',
                      borderColor: shuffleOrder
                        ? 'var(--accent-tint-border)'
                        : 'var(--border-hairline)',
                      color: shuffleOrder ? '#FB923C' : 'var(--text-secondary)',
                    }}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>
                      {shuffleOrder
                        ? language === 'ar'
                          ? 'عشوائي'
                          : 'Random'
                        : language === 'ar'
                          ? 'أبجدي'
                          : 'Alphabetical'}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRunEqualSplit}
                  className="w-full min-h-[48px] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 shadow-lg"
                  style={{ backgroundColor: '#EA580C' }}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{language === 'ar' ? 'توزيع الطلاب الآن' : 'Split Students Now'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await handleAddManualGroup();
                  setGeneratorOpen(false);
                }}
                className="w-full min-h-[48px] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 shadow-lg"
                style={{ backgroundColor: '#EA580C' }}
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'ar' ? 'إضافة كروب يدوي جديد' : 'Add Manual Group'}</span>
              </button>
            )}
          </div>
        )}
      </ModalSheet>

      {/* Bottom Sheet: Unassigned Students */}
      <ModalSheet
        isOpen={unassignedSheetOpen && !!activeSubject}
        onClose={() => setUnassignedSheetOpen(false)}
        title={
          language === 'ar'
            ? `الطلاب غير الموزّعين (${unassignedStudents.length})`
            : `Unassigned Students (${unassignedStudents.length})`
        }
        subtitle={activeSubject?.subjectName}
        maxWidthClass="max-w-md"
      >
        {activeSubject && (
          <div className="p-5 space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[170px]">
                <Search
                  className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  autoComplete="off"
                  value={unassignedSearch}
                  onChange={(e) => setUnassignedSearch(e.target.value)}
                  placeholder={
                    language === 'ar' ? 'بحث في غير الموزعين...' : 'Search unassigned...'
                  }
                  className="w-full min-h-[40px] ps-9 pe-3 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-[#EA580C]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {activeSubject.groups.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleAutoDistributeRemaining();
                    setUnassignedSheetOpen(false);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl text-xs font-bold text-white shrink-0"
                  style={{ backgroundColor: '#EA580C' }}
                >
                  {language === 'ar'
                    ? 'توزيع المتبقين تلقائياً'
                    : 'Auto-Balance Remaining'}
                </button>
              )}
            </div>

            {unassignedStudents.length === 0 ? (
              <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {language === 'ar'
                  ? 'تم توزيع جميع الطلبة بنجاح ✓'
                  : 'All students are assigned ✓'}
              </div>
            ) : activeSubject.groups.length === 0 ? (
              <div className="py-5 text-center space-y-3">
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {language === 'ar'
                    ? 'أنشئ كروباً أولاً أو استخدم التقسيم التلقائي لتوزيع الطلبة.'
                    : 'Create a group first or use Auto-Split to assign students.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setUnassignedSheetOpen(false);
                    setSplitMode('equal');
                    setGeneratorOpen(true);
                  }}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: '#EA580C' }}
                >
                  {language === 'ar' ? 'فتح موزع المجاميع' : 'Open Group Generator'}
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[50dvh] overflow-y-auto">
                {filteredUnassignedTray.map((st) => (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-xl border flex items-center justify-between gap-2 flex-wrap"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <span className="text-xs font-bold truncate">{st.fullName}</span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {activeSubject.groups.map((grp) => (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => assignStudentToGroup(grp.id, st.id)}
                          className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors hover:border-[#EA580C]"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            borderColor: 'var(--border-hairline)',
                            color: '#FB923C',
                          }}
                        >
                          + {grp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ModalSheet>

      <ConfirmDialog
        isOpen={!!deleteSubjectTarget}
        title={language === 'ar' ? 'حذف المادة' : 'Delete Subject'}
        message={
          language === 'ar'
            ? `هل أنت متأكد من حذف مادة "${deleteSubjectTarget?.subjectName}" وكافة كروباتها؟`
            : `Delete "${deleteSubjectTarget?.subjectName}" and all its groups?`
        }
        confirmLabel={language === 'ar' ? 'حذف' : 'Delete'}
        cancelLabel={language === 'ar' ? 'إلغاء' : 'Cancel'}
        onConfirm={async () => {
          if (deleteSubjectTarget) {
            await onDeleteSubject(deleteSubjectTarget.id);
          }
          setDeleteSubjectTarget(null);
        }}
        onCancel={() => setDeleteSubjectTarget(null)}
      />
    </div>
  );
};
