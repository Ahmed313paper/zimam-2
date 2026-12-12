import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Language, ProjectSubject, Student, TrackingSession, WheelOrderEntry } from '../types/zimam';
import { getEligibleWheelGroups, getPresentedGroups } from '../utils/projectsLogic';
import {
  playPegTick,
  playTimerFinish,
  playTimerWarning,
  playWinChord,
} from '../utils/soundFx';
import { ModalSheet } from './CustomUI';

type WheelSource = 'groups' | 'presentToday' | 'allStudents';

interface WheelItem {
  id: string;
  label: string;
  subLabel?: string;
}

interface PickerWheelPanelProps {
  language: Language;
  subject: ProjectSubject;
  students: Student[];
  sessions: TrackingSession[];
  onUpdateSubject: (updated: ProjectSubject) => Promise<void>;
  onExportWheelOrder?: () => void;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning') => void;
}

const SLICE_PALETTE = [
  { bg: '#EA580C', text: '#FFFFFF' },
  { bg: '#221E1C', text: '#FAF8F6' },
  { bg: '#C2410C', text: '#FFFFFF' },
  { bg: '#2F2925', text: '#FAF8F6' },
  { bg: '#F97316', text: '#FFFFFF' },
  { bg: '#1B1816', text: '#FAF8F6' },
];

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

export const PickerWheelPanel: React.FC<PickerWheelPanelProps> = ({
  language,
  subject,
  students,
  sessions,
  onUpdateSubject,
  onExportWheelOrder,
  onNotify,
}) => {
  const [source, setSource] = useState<WheelSource>('groups');
  const [autoEliminate, setAutoEliminate] = useState(true);
  const [muted, setMuted] = useState(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<WheelItem | null>(null);
  const [needleKick, setNeedleKick] = useState(false);
  const [excludedModalOpen, setExcludedModalOpen] = useState(false);

  // Seminar Presentation Timer state
  const [timerDurationSec, setTimerDurationSec] = useState(5 * 60);
  const [timerRemainingSec, setTimerRemainingSec] = useState(5 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('8');
  const warnedOneMinRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef(0); // current angle in radians
  const animFrameRef = useRef<number | null>(null);

  const studentsById = useMemo(() => {
    const map = new Map<string, Student>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const latestAttendance = useMemo(() => {
    return sessions.find((s) => s.mode === 'attendance') || null;
  }, [sessions]);

  const presentedGroups = useMemo(
    () => getPresentedGroups(subject.groups),
    [subject.groups]
  );

  // All eligible items for selected source (automatically excludes presented groups)
  const allSourceItems: WheelItem[] = useMemo(() => {
    if (source === 'groups') {
      return getEligibleWheelGroups(subject.groups).map((g) => {
        const leader = g.leaderId ? studentsById.get(g.leaderId)?.fullName : undefined;
        const sub = [g.projectName, leader ? `👑 ${leader}` : ''].filter(Boolean).join(' • ');
        return { id: g.id, label: g.label, subLabel: sub || undefined };
      });
    }
    if (source === 'presentToday') {
      if (!latestAttendance) return [];
      return students
        .filter((s) => latestAttendance.records[s.id] === 'present')
        .map((s) => ({ id: s.id, label: s.fullName }));
    }
    return students.map((s) => ({ id: s.id, label: s.fullName }));
  }, [source, subject.groups, studentsById, latestAttendance, students]);

  const wheelQueue = subject.wheelOrder || [];

  const remainingItems = useMemo(() => {
    if (!autoEliminate) return allSourceItems;
    const pickedIds = new Set(wheelQueue.map((w) => w.id));
    return allSourceItems.filter((item) => !pickedIds.has(item.id));
  }, [allSourceItems, autoEliminate, wheelQueue]);

  const handleMarkGroupPresented = async (groupId: string, presented: boolean) => {
    const target = subject.groups.find((g) => g.id === groupId);
    if (!target) return;
    await onUpdateSubject({
      ...subject,
      groups: subject.groups.map((g) => (g.id === groupId ? { ...g, presented } : g)),
    });
    if (presented) {
      onNotify(
        language === 'ar'
          ? `تم اعتماد "${target.label}" كمُقدَّم واستبعاده نهائياً من العجلة`
          : `"${target.label}" marked as presented & excluded from wheel`,
        'success'
      );
    } else {
      onNotify(
        language === 'ar'
          ? `تمت استعادة "${target.label}" إلى العجلة`
          : `"${target.label}" restored to wheel`,
        'success'
      );
    }
  };

  const handleRestoreAllPresented = async () => {
    await onUpdateSubject({
      ...subject,
      groups: subject.groups.map((g) => ({ ...g, presented: false })),
    });
    setExcludedModalOpen(false);
    onNotify(
      language === 'ar'
        ? 'تمت استعادة جميع الكروبات إلى العجلة'
        : 'All excluded groups restored to wheel',
      'success'
    );
  };

  // Draw wheel on canvas
  const drawWheel = useCallback(
    (items: WheelItem[], currentRot: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const cssSize = 310;
      if (canvas.width !== cssSize * dpr) {
        canvas.width = cssSize * dpr;
        canvas.height = cssSize * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const outerR = cssSize / 2 - 8;
      const innerR = 30;

      // Outer rim ring
      ctx.beginPath();
      ctx.arc(cx, cy, outerR + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#181512';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.7)';
      ctx.stroke();

      if (items.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
        ctx.fillStyle = '#24201D';
        ctx.fill();
        ctx.fillStyle = '#B8B0A8';
        ctx.font = 'bold 14px Alexandria, Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          language === 'ar' ? 'لا توجد عناصر متبقية' : 'No remaining slices',
          cx,
          cy - 28
        );
        ctx.restore();
        return;
      }

      const count = items.length;
      const sliceAngle = (Math.PI * 2) / count;

      if (count === 1) {
        const pal = SLICE_PALETTE[0];
        ctx.beginPath();
        ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
        ctx.fillStyle = pal.bg;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.stroke();

        ctx.fillStyle = pal.text;
        ctx.font = '700 15px Alexandria, "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const raw = items[0].label;
        const label = raw.length > 18 ? `${raw.slice(0, 17)}…` : raw;
        ctx.fillText(label, cx, cy - outerR * 0.55);
      } else {
        for (let i = 0; i < count; i++) {
          // 0 rad points right; top pointer is at -Math.PI/2
          const start = currentRot + i * sliceAngle;
          const end = start + sliceAngle;
          const pal = SLICE_PALETTE[i % SLICE_PALETTE.length];

          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, outerR, start, end);
          ctx.closePath();
          ctx.fillStyle = pal.bg;
          ctx.fill();

          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.stroke();

          // Rim peg dot at boundary
          const pegX = cx + Math.cos(start) * (outerR - 3);
          const pegY = cy + Math.sin(start) * (outerR - 3);
          ctx.beginPath();
          ctx.arc(pegX, pegY, 3, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();

          // Slice label (always upright regardless of hemisphere)
          const midAngle = start + sliceAngle / 2;
          const isLeftSide = Math.cos(midAngle) < 0;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(isLeftSide ? midAngle + Math.PI : midAngle);
          ctx.fillStyle = pal.text;
          const fontSize = count > 16 ? 10 : count > 10 ? 11.5 : 13;
          ctx.font = `700 ${fontSize}px Alexandria, "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = isLeftSide ? 'left' : 'right';
          ctx.textBaseline = 'middle';

          const maxChars = count > 14 ? 12 : 16;
          const raw = items[i].label;
          const label = raw.length > maxChars ? `${raw.slice(0, maxChars - 1)}…` : raw;
          ctx.fillText(label, isLeftSide ? -(outerR - 14) : outerR - 14, 0);
          ctx.restore();
        }
      }

      // Inner hub shadow ring
      ctx.beginPath();
      ctx.arc(cx, cy, innerR + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();

      ctx.restore();
    },
    [language]
  );

  useEffect(() => {
    drawWheel(remainingItems, rotationRef.current);
  }, [remainingItems, drawWheel]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // Seminar Timer interval
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (!muted) playTimerFinish();
          onNotify(
            language === 'ar' ? 'انتهى وقت العرض التقديمي!' : 'Presentation time is up!',
            'warning'
          );
          return 0;
        }
        const next = prev - 1;
        if (next === 60 && !warnedOneMinRef.current) {
          warnedOneMinRef.current = true;
          if (!muted) playTimerWarning();
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, muted, language, onNotify]);

  const handleSpin = () => {
    if (isSpinning || remainingItems.length === 0) return;

    // Special instant win if only 1 item left
    const snapshotItems = [...remainingItems];
    const count = snapshotItems.length;
    const sliceAngle = (Math.PI * 2) / count;

    const chosenIndex = Math.floor(Math.random() * count);
    // Top pointer is at -Math.PI/2. Slice i center is at rotation + (i + 0.5)*sliceAngle.
    // We want rotation + (chosenIndex + 0.5)*sliceAngle ≡ -Math.PI/2 (mod 2π)
    const targetMod = -Math.PI / 2 - (chosenIndex + 0.5) * sliceAngle;
    const jitter = (Math.random() - 0.5) * sliceAngle * 0.65;
    const desiredEndMod = targetMod + jitter;

    const currentRot = rotationRef.current;
    const twoPi = Math.PI * 2;
    const currentMod = ((currentRot % twoPi) + twoPi) % twoPi;
    const normalizedDesired = ((desiredEndMod % twoPi) + twoPi) % twoPi;
    let deltaMod = normalizedDesired - currentMod;
    if (deltaMod <= 0) deltaMod += twoPi;

    const extraSpins = (5 + Math.floor(Math.random() * 2)) * twoPi;
    const totalDelta = extraSpins + deltaMod;
    const startRot = currentRot;
    const targetRot = startRot + totalDelta;
    const durationMs = 4800;
    const startTime = performance.now();

    let lastSliceIdx = -1;
    setIsSpinning(true);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const tNorm = Math.min(1, elapsed / durationMs);
      const eased = easeOutQuint(tNorm);
      const cur = startRot + totalDelta * eased;
      rotationRef.current = cur;
      drawWheel(snapshotItems, cur);

      // Detect slice boundary crossing under top needle (-Math.PI/2)
      const pointerAngleInWheel = ((-Math.PI / 2 - cur) % twoPi + twoPi) % twoPi;
      const sliceUnderNeedle = Math.floor(pointerAngleInWheel / sliceAngle) % count;

      if (sliceUnderNeedle !== lastSliceIdx) {
        lastSliceIdx = sliceUnderNeedle;
        if (!muted) playPegTick();
        setNeedleKick(true);
        window.setTimeout(() => setNeedleKick(false), 60);
      }

      if (tNorm < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        setIsSpinning(false);
        const landedItem = snapshotItems[chosenIndex];
        setWinner(landedItem);
        if (!muted) playWinChord();

        if (autoEliminate) {
          const entry: WheelOrderEntry = {
            id: landedItem.id,
            label: landedItem.label,
            timestamp: Date.now(),
          };
          onUpdateSubject({
            ...subject,
            wheelOrder: [...(subject.wheelOrder || []), entry],
          });
        }
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const handleResetQueue = async () => {
    setWinner(null);
    await onUpdateSubject({
      ...subject,
      wheelOrder: [],
    });
    onNotify(language === 'ar' ? 'تمت إعادة تصفير القرعة' : 'Draw queue reset', 'success');
  };

  const handleCopyQueue = async () => {
    if (wheelQueue.length === 0) return;
    const header =
      language === 'ar'
        ? `🎡 جدول الترتيب لمادة: ${subject.subjectName}`
        : `🎡 Presentation Order: ${subject.subjectName}`;
    const body = wheelQueue.map((item, i) => `${i + 1}. ${item.label}`).join('\n');
    await navigator.clipboard?.writeText(`${header}\n━━━━━━━━━━━━━━\n${body}`);
    onNotify(
      language === 'ar' ? 'تم نسخ جدول الترتيب لتليغرام' : 'Order copied for Telegram',
      'success'
    );
  };

  const applyTimerMinutes = (mins: number) => {
    const secs = Math.max(60, Math.round(mins) * 60);
    setTimerRunning(false);
    setTimerDurationSec(secs);
    setTimerRemainingSec(secs);
    warnedOneMinRef.current = false;
  };

  const mm = String(Math.floor(timerRemainingSec / 60)).padStart(2, '0');
  const ss = String(timerRemainingSec % 60).padStart(2, '0');
  const timerProgress =
    timerDurationSec > 0 ? Math.max(0, Math.min(1, timerRemainingSec / timerDurationSec)) : 0;
  const isOneMinLeft = timerRemainingSec > 0 && timerRemainingSec <= 60;

  return (
    <div className="space-y-4">
      {/* 1. Wheel Source Selector (3 Pills) + Sound Mute */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              {
                id: 'groups' as const,
                label: language === 'ar' ? 'كروبات المادة' : 'Subject Groups',
              },
              {
                id: 'presentToday' as const,
                label: language === 'ar' ? 'الحاضرون اليوم' : 'Present Today',
              },
              {
                id: 'allStudents' as const,
                label: language === 'ar' ? 'جميع طلاب الدفعة' : 'All Students',
              },
            ] as const
          ).map((pill) => {
            const active = source === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                disabled={isSpinning}
                onClick={() => {
                  setSource(pill.id);
                  setWinner(null);
                }}
                className="min-h-[38px] px-3 rounded-xl border text-xs font-bold shrink-0 whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: active ? '#EA580C' : 'var(--bg-card)',
                  borderColor: active ? '#EA580C' : 'var(--border-hairline)',
                  color: active ? '#FFFFFF' : 'var(--text-secondary)',
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute wheel sound' : 'Mute wheel sound'}
          className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            color: muted ? 'var(--text-muted)' : '#EA580C',
          }}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {source === 'presentToday' && !latestAttendance && (
        <div
          className="px-3.5 py-2.5 rounded-2xl border text-xs"
          style={{
            backgroundColor: 'var(--accent-tint)',
            borderColor: 'var(--accent-tint-border)',
            color: '#FB923C',
          }}
        >
          {language === 'ar'
            ? 'لا توجد جلسة حضور مسجلة بعد — أنشئ جلسة حضور في تبويب الدفعة لتصفية الغائبين تلقائياً.'
            : 'No attendance session recorded yet — create one in the Batch tab to filter absentees.'}
        </div>
      )}

      {/* Excluded Presented Groups Status Pill */}
      {source === 'groups' && presentedGroups.length > 0 && (
        <div
          className="px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 flex-wrap"
          style={{
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            borderColor: 'rgba(16, 185, 129, 0.28)',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="tabular-nums">
              {language === 'ar'
                ? `تم استبعاد ${presentedGroups.length} كروب منتهٍ من المحاضرات السابقة`
                : `Excluded ${presentedGroups.length} completed group(s) from prior lectures`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExcludedModalOpen(true)}
            className="min-h-[32px] px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-colors hover:border-emerald-400"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'rgba(16, 185, 129, 0.35)',
              color: 'var(--text-primary)',
            }}
          >
            <Eye className="w-3.5 h-3.5 text-emerald-400" />
            <span>{language === 'ar' ? 'عرض / استعادة' : 'View / Restore'}</span>
          </button>
        </div>
      )}

      {/* 2. Interactive Physics Canvas Wheel */}
      <div
        className="p-4 sm:p-5 rounded-3xl border flex flex-col items-center gap-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="relative flex items-center justify-center">
          {/* Top Pointer Needle */}
          <div
            className={`absolute -top-2.5 z-20 transition-transform duration-75 ${
              needleKick ? '-rotate-12' : 'rotate-0'
            }`}
            style={{ filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.5))' }}
          >
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <path
                d="M14 26 L4 6 C3.5 4.8 4.4 3.5 5.7 3.5 H22.3 C23.6 3.5 24.5 4.8 24 6 L14 26 Z"
                fill="#FFFFFF"
                stroke="#EA580C"
                strokeWidth="2.5"
              />
            </svg>
          </div>

          <canvas
            ref={canvasRef}
            data-testid="picker-wheel-canvas"
            className="w-[310px] h-[310px] rounded-full select-none"
          />

          {/* Bold Center Spin Button */}
          <button
            type="button"
            onClick={handleSpin}
            disabled={isSpinning || remainingItems.length === 0}
            className="absolute z-10 w-[72px] h-[72px] rounded-full font-extrabold text-xs text-white border-4 shadow-xl flex flex-col items-center justify-center transition-transform active:scale-95 disabled:opacity-50"
            style={{
              background: 'linear-gradient(135deg, #EA580C 0%, #9A3412 100%)',
              borderColor: 'var(--bg-card)',
            }}
          >
            <span>{language === 'ar' ? 'أدر' : 'SPIN'}</span>
            {language === 'ar' && <span className="text-[10px] opacity-90">العجلة</span>}
          </button>
        </div>

        {/* Auto-Eliminate Toggle & Remaining Count */}
        <div className="w-full flex items-center justify-between gap-2 pt-1 flex-wrap">
          <button
            type="button"
            onClick={() => setAutoEliminate((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-2"
            style={{
              backgroundColor: autoEliminate ? 'var(--accent-tint)' : 'var(--bg-elevated)',
              borderColor: autoEliminate
                ? 'var(--accent-tint-border)'
                : 'var(--border-hairline)',
              color: autoEliminate ? '#FB923C' : 'var(--text-secondary)',
            }}
          >
            <span
              className="w-3.5 h-3.5 rounded-sm border flex items-center justify-center text-[10px]"
              style={{
                backgroundColor: autoEliminate ? '#EA580C' : 'transparent',
                borderColor: autoEliminate ? '#EA580C' : 'var(--border-strong)',
                color: '#FFFFFF',
              }}
            >
              {autoEliminate ? '✓' : ''}
            </span>
            <span>
              {language === 'ar' ? 'استبعاد المختار تلقائياً' : 'Auto-Eliminate Picked'}
            </span>
          </button>

          <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {language === 'ar'
              ? `المتبقي في العجلة: ${remainingItems.length} / ${allSourceItems.length}`
              : `Remaining: ${remainingItems.length} / ${allSourceItems.length}`}
          </span>
        </div>
      </div>

      {/* 3. Winner Card + Built-In Seminar Presentation Timer */}
      <div
        className={`p-4 rounded-3xl border space-y-3 transition-all ${
          isOneMinLeft && timerRunning ? 'ring-2 ring-amber-400' : ''
        }`}
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: winner ? '#EA580C' : 'var(--border-hairline)',
        }}
      >
        {winner && (
          <div
            className="p-3.5 rounded-2xl border space-y-2.5"
            style={{
              backgroundColor: 'var(--accent-tint)',
              borderColor: 'var(--accent-tint-border)',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: '#EA580C' }}
              >
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold" style={{ color: '#FB923C' }}>
                  {language === 'ar' ? 'الاختيار الحالي' : 'Current Selection'}
                </div>
                <div className="text-base font-extrabold truncate">{winner.label}</div>
                {winner.subLabel && (
                  <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {winner.subLabel}
                  </div>
                )}
              </div>
            </div>

            {source === 'groups' && (() => {
              const winnerGroup = subject.groups.find((g) => g.id === winner.id);
              if (!winnerGroup) return null;
              if (winnerGroup.presented) {
                return (
                  <div className="w-full min-h-[38px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {language === 'ar'
                        ? 'تم اعتماده كمُقدَّم واستبعاده نهائياً ✓'
                        : 'Marked as Presented & Excluded ✓'}
                    </span>
                  </div>
                );
              }
              return (
                <button
                  type="button"
                  onClick={() => handleMarkGroupPresented(winnerGroup.id, true)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'ar'
                      ? 'اعتماد كمُقدَّم واستبعاده نهائياً'
                      : 'Mark as Presented & Exclude Permanently'}
                  </span>
                </button>
              );
            })()}
          </div>
        )}

        {/* Seminar Timer Controls */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-[#EA580C]" />
              <span className="text-xs font-bold">
                {language === 'ar' ? 'مؤقت العرض التقديمي' : 'Presentation Timer'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {[5, 10, 15].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => applyTimerMinutes(m)}
                  className="min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor:
                      timerDurationSec === m * 60 ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor:
                      timerDurationSec === m * 60
                        ? 'var(--accent-tint-border)'
                        : 'var(--border-hairline)',
                    color: timerDurationSec === m * 60 ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  {language === 'ar' ? `${m} د` : `${m}m`}
                </button>
              ))}
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={60}
                  autoComplete="off"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  aria-label="Custom timer minutes"
                  className="w-12 min-h-[30px] px-1.5 rounded-lg border text-center text-[11px] font-bold tabular-nums outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseInt(customMinutes, 10);
                    if (parsed > 0) applyTimerMinutes(parsed);
                  }}
                  className="min-h-[30px] px-2 rounded-lg text-[11px] font-bold text-white"
                  style={{ backgroundColor: '#EA580C' }}
                >
                  ✓
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* SVG Progress Ring */}
              <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    stroke="var(--border-hairline)"
                    strokeWidth="4"
                    fill="none"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    stroke={isOneMinLeft ? '#F59E0B' : '#EA580C'}
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={2 * Math.PI * 18}
                    strokeDashoffset={2 * Math.PI * 18 * (1 - timerProgress)}
                  />
                </svg>
              </div>

              <div
                className={`text-2xl font-extrabold tabular-nums tracking-tight ${
                  isOneMinLeft ? 'text-amber-400' : ''
                }`}
              >
                {mm}:{ss}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (timerRemainingSec === 0) {
                    setTimerRemainingSec(timerDurationSec);
                    warnedOneMinRef.current = false;
                  }
                  setTimerRunning((r) => !r);
                }}
                className="min-h-[40px] px-4 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
                style={{ backgroundColor: timerRunning ? '#D97706' : '#EA580C' }}
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {timerRunning
                    ? language === 'ar'
                      ? 'إيقاف'
                      : 'Pause'
                    : language === 'ar'
                      ? 'بدء'
                      : 'Start'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerRemainingSec(timerDurationSec);
                  warnedOneMinRef.current = false;
                }}
                aria-label={language === 'ar' ? 'تصفير المؤقت' : 'Reset timer'}
                className="w-10 h-10 rounded-xl border flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Persisted Presentation Order Queue (جدول الترتيب الكامل) */}
      <div
        className="p-4 rounded-3xl border space-y-3"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#EA580C]" />
            <h3 className="text-sm font-extrabold">
              {language === 'ar' ? 'جدول الترتيب الكامل' : 'Presentation Order'}
            </h3>
            <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
              ({wheelQueue.length})
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {wheelQueue.length > 0 && (
              <>
                {onExportWheelOrder && (
                  <button
                    type="button"
                    onClick={onExportWheelOrder}
                    className="min-h-[34px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5"
                    style={{
                      backgroundColor: 'var(--accent-tint)',
                      borderColor: 'var(--accent-tint-border)',
                      color: '#FB923C',
                    }}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{language === 'ar' ? 'تصدير PDF/PNG' : 'PDF / PNG'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyQueue}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <Copy className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>{language === 'ar' ? 'نسخ لتليغرام' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetQueue}
                  className="min-h-[34px] px-3 rounded-xl border text-xs font-bold text-red-400"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  {language === 'ar' ? 'تصفير' : 'Reset'}
                </button>
              </>
            )}
          </div>
        </div>

        {wheelQueue.length === 0 ? (
          <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
            {language === 'ar'
              ? 'أدر العجلة لبناء جدول ترتيب العرض تلقائياً دون تكرار.'
              : 'Spin the wheel to build the presentation order without repeats.'}
          </p>
        ) : (
          <div className="space-y-1.5">
            {wheelQueue.map((entry, idx) => (
              <div
                key={`${entry.id}-${idx}`}
                className="px-3 py-2 rounded-xl border flex items-center gap-3"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <span
                  className="w-6 h-6 rounded-lg text-xs font-extrabold tabular-nums flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: '#EA580C' }}
                >
                  {idx + 1}
                </span>
                <span className="text-sm font-bold truncate">{entry.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Excluded / Presented Groups Viewer & Restorer */}
      <ModalSheet
        isOpen={excludedModalOpen}
        onClose={() => setExcludedModalOpen(false)}
        title={
          language === 'ar'
            ? `الكروبات المنتهية (${presentedGroups.length})`
            : `Presented Groups (${presentedGroups.length})`
        }
        subtitle={
          language === 'ar'
            ? 'هذه الكروبات مستبعدة تلقائياً من قرعة العجلة الدوارة'
            : 'These groups are permanently excluded from the wheel until restored'
        }
        maxWidthClass="max-w-md"
      >
        <div className="p-5 space-y-3">
          {presentedGroups.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {language === 'ar'
                ? 'لا توجد كروبات مستبعدة حالياً'
                : 'No excluded groups right now'}
            </div>
          ) : (
            <>
              <div className="space-y-2 max-h-[50dvh] overflow-y-auto">
                {presentedGroups.map((grp) => (
                  <div
                    key={grp.id}
                    className="p-3 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {grp.label}
                        {grp.projectName ? ` — ${grp.projectName}` : ''}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {grp.memberIds.length} {language === 'ar' ? 'أعضاء' : 'members'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkGroupPresented(grp.id, false)}
                      className="min-h-[34px] px-3 rounded-xl border text-xs font-bold shrink-0 flex items-center gap-1.5 hover:border-[#EA580C]"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-strong)',
                        color: '#FB923C',
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{language === 'ar' ? 'استعادة' : 'Restore'}</span>
                    </button>
                  </div>
                ))}
              </div>

              {presentedGroups.length > 1 && (
                <button
                  type="button"
                  onClick={handleRestoreAllPresented}
                  className="w-full min-h-[42px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 hover:border-[#EA580C]"
                  style={{
                    backgroundColor: 'var(--accent-tint)',
                    borderColor: 'var(--accent-tint-border)',
                    color: '#FB923C',
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {language === 'ar'
                      ? 'استعادة جميع الكروبات للعجلة'
                      : 'Restore All Groups to Wheel'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </ModalSheet>
    </div>
  );
};
