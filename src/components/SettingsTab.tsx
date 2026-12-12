import React, { useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileJson,
  Globe,
  Layers,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import { ZIMAM_APP_VERSION } from '../hooks/useInstallDetector';
import {
  AppPrefs,
  Language,
  OfficialHeader,
  Section,
  ThemeMode,
  ZimamBackupBundle,
} from '../types/zimam';
import { MirvaOrangeLogo, ZimamIcon } from './BrandIcons';
import { ConfirmDialog, ModalSheet } from './CustomUI';

interface SettingsTabProps {
  prefs: AppPrefs;
  officialHeader: OfficialHeader;
  sections: Section[];
  stats: {
    studentsCount: number;
    sessionsCount: number;
    financeCount: number;
  };
  onUpdatePrefs: (patch: Partial<AppPrefs>) => Promise<void>;
  onSaveHeader: (header: OfficialHeader) => Promise<void>;
  onCreateSection: (name: string) => Promise<void>;
  onRenameSection: (id: string, name: string) => Promise<void>;
  onDeleteSection: (id: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (bundle: ZimamBackupBundle) => Promise<void>;
  onClearActiveSection: () => Promise<void>;
  onOpenDownloadModal: () => void;
  onForceRefreshCache: () => Promise<void>;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning' | 'error') => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  prefs,
  officialHeader,
  sections,
  stats,
  onUpdatePrefs,
  onSaveHeader,
  onCreateSection,
  onRenameSection,
  onDeleteSection,
  onExportBackup,
  onImportBackup,
  onClearActiveSection,
  onOpenDownloadModal,
  onForceRefreshCache,
  onNotify,
}) => {
  const t = getT(prefs.language);
  const isRtl = prefs.language === 'ar';
  const ChevronDir = isRtl ? ChevronLeft : ChevronRight;

  const activeSection = sections.find((s) => s.id === prefs.activeSectionId) || sections[0];

  // Sub-modals
  const [headerModalOpen, setHeaderModalOpen] = useState(false);
  const [sectionsModalOpen, setSectionsModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Header form draft
  const [headerDraft, setHeaderDraft] = useState<OfficialHeader>(officialHeader);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Sections draft
  const [newSectionName, setNewSectionName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<Section | null>(null);

  // Backup file input
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  const openHeaderModal = () => {
    setHeaderDraft(officialHeader);
    setHeaderModalOpen(true);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setHeaderDraft((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveHeaderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveHeader(headerDraft);
    setHeaderModalOpen(false);
    onNotify(
      prefs.language === 'ar' ? 'تم حفظ الترويسة الرسمية' : 'Official header saved',
      'success'
    );
  };

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSectionName.trim();
    if (!trimmed) return;
    await onCreateSection(trimmed);
    setNewSectionName('');
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ZimamBackupBundle;
      await onImportBackup(parsed);
      setBackupModalOpen(false);
      onNotify(
        prefs.language === 'ar' ? 'تمت استعادة النسخة الاحتياطية بنجاح' : 'Backup restored successfully',
        'success'
      );
    } catch {
      onNotify(
        prefs.language === 'ar' ? 'ملف النسخة الاحتياطية غير صالح' : 'Invalid backup JSON file',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const toggleLanguage = async () => {
    const next: Language = prefs.language === 'ar' ? 'en' : 'ar';
    await onUpdatePrefs({ language: next });
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-28 space-y-5 select-none">
      {/* 1. Compact Horizontal Hero Banner (~100px, rounded-2xl) */}
      <div
        className="h-[100px] rounded-2xl px-4 flex items-center gap-3.5 relative overflow-hidden border"
        style={{
          background: 'linear-gradient(135deg, #EA580C 0%, #9A3412 100%)',
          borderColor: 'rgba(255, 255, 255, 0.22)',
          boxShadow: '0 12px 28px rgba(234, 88, 12, 0.24)',
        }}
      >
        <div
          className="w-[54px] h-[54px] rounded-xl flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.16)',
            borderColor: 'rgba(255, 255, 255, 0.28)',
          }}
        >
          <ZimamIcon size={40} roundedClassName="rounded-lg" />
        </div>
        <div className="min-w-0 flex-1 text-white">
          <div className="text-xl font-extrabold tracking-tight leading-tight">
            {t.appName}
          </div>
          <div className="text-xs font-medium text-white/90 mt-0.5 truncate">
            {t.settings.heroSub}
          </div>
        </div>
      </div>

      {/* 2. Header + Privacy Card */}
      <div className="space-y-3">
        <div>
          <div className="flex items-baseline justify-between">
            <h1 className="text-xl font-extrabold">{t.settings.title}</h1>
            <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {ZIMAM_APP_VERSION}
            </span>
          </div>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t.settings.privacyNote}
          </p>
        </div>

        <div
          className="p-3.5 rounded-2xl border flex items-center gap-3"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--accent-tint)',
              color: '#EA580C',
            }}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold leading-snug">{t.settings.privacyTitle}</div>
            <div
              className="text-xs mt-0.5 tabular-nums truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              {t.settings.privacyStats(
                stats.studentsCount,
                stats.sessionsCount,
                stats.financeCount
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Strictly 3 Grouped Inset Cards */}
      {/* Group 1: الهوية الرسمية والشعب */}
      <div className="space-y-1.5">
        <div
          className="px-1 text-xs font-bold"
          style={{ color: 'var(--text-muted)' }}
        >
          {t.settings.group1Title}
        </div>
        <div
          className="rounded-2xl border overflow-hidden divide-y"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            ['--tw-divide-opacity' as string]: 1,
          }}
        >
          <button
            type="button"
            onClick={openHeaderModal}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Building2 className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold truncate">{t.settings.officialHeaderRow}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs truncate max-w-[120px]" style={{ color: 'var(--text-muted)' }}>
                {officialHeader.university || (prefs.language === 'ar' ? 'إعداد' : 'Configure')}
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSectionsModalOpen(true)}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Layers className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold truncate">{t.settings.sectionsRow}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs truncate max-w-[120px]" style={{ color: 'var(--text-muted)' }}>
                {activeSection?.name}
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>
        </div>
      </div>

      {/* Group 2: التخصيص */}
      <div className="space-y-1.5">
        <div
          className="px-1 text-xs font-bold"
          style={{ color: 'var(--text-muted)' }}
        >
          {t.settings.group2Title}
        </div>
        <div
          className="rounded-2xl border overflow-hidden divide-y"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => setThemeModalOpen(true)}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Palette className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold truncate">{t.settings.themeRow}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {t.themes[prefs.theme]}
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Globe className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold truncate">{t.settings.languageRow}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t.settings.languageValue}
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>
        </div>
      </div>

      {/* Group 3: البيانات والنظام */}
      <div className="space-y-1.5">
        <div
          className="px-1 text-xs font-bold"
          style={{ color: 'var(--text-muted)' }}
        >
          {t.settings.group3Title}
        </div>
        <div
          className="rounded-2xl border overflow-hidden divide-y"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => setBackupModalOpen(true)}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Database className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold truncate">{t.settings.backupRow}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white"
                style={{ backgroundColor: '#EA580C' }}
              >
                JSON
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenDownloadModal}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <Smartphone className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold truncate">{t.settings.updatesRow}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {ZIMAM_APP_VERSION}
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>

          <button
            type="button"
            onClick={onForceRefreshCache}
            className="w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-start transition-colors hover:opacity-90"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
              >
                <RefreshCw className="w-4 h-4" />
              </span>
              <span className="text-[13px] sm:text-sm font-semibold leading-snug">
                {t.settings.refreshRow}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs font-semibold whitespace-nowrap" style={{ color: '#FB923C' }}>
                {t.settings.refreshValue}
              </span>
              <ChevronDir className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </div>
          </button>
        </div>
      </div>

      {/* 4. Compact Un-Clipped MIRVA Footer Card */}
      <div className="space-y-4 pt-1">
        <div
          className="p-4 rounded-2xl border flex items-start gap-3"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <ZimamIcon size={40} roundedClassName="rounded-xl" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold">
              {ZIMAM_APP_VERSION} {t.appName}
            </div>
            <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t.settings.footerCaption}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-1 pb-2">
          <div className="flex items-center gap-2">
            <MirvaOrangeLogo size={26} lightMode={prefs.theme === 'paper-light'} />
            <span className="text-sm font-extrabold tracking-widest">MIRVA</span>
          </div>
          <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            ميرفا
          </span>
        </div>
      </div>

      {/* Sub-modal: Official Reports Header */}
      <ModalSheet
        isOpen={headerModalOpen}
        onClose={() => setHeaderModalOpen(false)}
        title={t.settings.officialHeaderRow}
      >
        <form onSubmit={handleSaveHeaderSubmit} className="p-5 space-y-3.5">
          {[
            {
              key: 'university' as const,
              label: prefs.language === 'ar' ? 'الجامعة' : 'University',
              placeholder: prefs.language === 'ar' ? 'مثال: جامعة النهرين' : 'University name',
            },
            {
              key: 'college' as const,
              label: prefs.language === 'ar' ? 'الكلية' : 'College',
              placeholder: prefs.language === 'ar' ? 'مثال: كلية الهندسة' : 'College name',
            },
            {
              key: 'department' as const,
              label: prefs.language === 'ar' ? 'القسم' : 'Department',
              placeholder: prefs.language === 'ar' ? 'مثال: هندسة الحاسوب' : 'Department',
            },
            {
              key: 'stage' as const,
              label: prefs.language === 'ar' ? 'المرحلة الدراسية' : 'Stage / Year',
              placeholder: prefs.language === 'ar' ? 'مثال: المرحلة الثالثة' : 'Stage',
            },
            {
              key: 'sectionLabel' as const,
              label: prefs.language === 'ar' ? 'تسمية الشعبة' : 'Section Label',
              placeholder: prefs.language === 'ar' ? 'مثال: الشعبة A' : 'Section A',
            },
            {
              key: 'repName' as const,
              label: prefs.language === 'ar' ? 'اسم ممثل الدفعة' : 'Batch Representative Name',
              placeholder: prefs.language === 'ar' ? 'اسم الممثل' : 'Representative name',
            },
            {
              key: 'academicYear' as const,
              label: prefs.language === 'ar' ? 'العام الدراسي' : 'Academic Year',
              placeholder: '2025 - 2026',
            },
          ].map((field) => (
            <label key={field.key} className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {field.label}
              </span>
              <input
                type="text"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={headerDraft[field.key]}
                onChange={(e) =>
                  setHeaderDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                placeholder={field.placeholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </label>
          ))}

          {/* Optional University Logo PNG */}
          <div
            className="p-3.5 rounded-2xl border flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              {headerDraft.logoDataUrl ? (
                <img
                  src={headerDraft.logoDataUrl}
                  alt="University Logo"
                  className="w-11 h-11 rounded-xl object-contain bg-white p-1 shrink-0"
                />
              ) : (
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
                >
                  <Building2 className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold">
                  {prefs.language === 'ar' ? 'شعار الجامعة / الكلية (اختياري)' : 'University Logo (Optional)'}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {prefs.language === 'ar' ? 'صيغة PNG محفوظ محلياً' : 'PNG stored locally'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-white"
                style={{ backgroundColor: '#EA580C' }}
              >
                {prefs.language === 'ar' ? 'رفع' : 'Upload'}
              </button>
              {headerDraft.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setHeaderDraft((prev) => ({ ...prev, logoDataUrl: '' }))}
                  aria-label="Remove logo"
                  className="min-h-[38px] px-2.5 rounded-xl border text-xs"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: '#EF4444',
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-2xl text-sm font-bold text-white"
            style={{ backgroundColor: '#EA580C' }}
          >
            {t.common.save}
          </button>
        </form>
      </ModalSheet>

      {/* Sub-modal: Sections Manager */}
      <ModalSheet
        isOpen={sectionsModalOpen}
        onClose={() => setSectionsModalOpen(false)}
        title={t.settings.sectionsRow}
      >
        <div className="p-5 space-y-4">
          <form onSubmit={handleAddSection} className="flex items-center gap-2">
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              placeholder={
                prefs.language === 'ar' ? 'اسم الشعبة الجديدة (مثال: الشعبة B)...' : 'New section name...'
              }
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl text-sm font-bold text-white flex items-center gap-1.5 shrink-0"
              style={{ backgroundColor: '#EA580C' }}
            >
              <Plus className="w-4 h-4" />
              <span>{t.common.create}</span>
            </button>
          </form>

          <div className="space-y-2">
            {sections.map((sec) => {
              const isActive = sec.id === prefs.activeSectionId;
              const isRenaming = renamingId === sec.id;
              return (
                <div
                  key={sec.id}
                  className="p-3 rounded-2xl border flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                    borderColor: isActive ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                  }}
                >
                  {isRenaming ? (
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        autoComplete="off"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="flex-1 min-h-[38px] px-3 rounded-xl border text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (renameValue.trim()) {
                            await onRenameSection(sec.id, renameValue.trim());
                          }
                          setRenamingId(null);
                        }}
                        className="min-h-[38px] px-3 rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: '#EA580C' }}
                      >
                        {t.common.save}
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdatePrefs({ activeSectionId: sec.id });
                          setSectionsModalOpen(false);
                        }}
                        className="flex-1 min-h-[40px] flex items-center gap-2.5 text-start min-w-0"
                      >
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center border shrink-0"
                          style={{
                            backgroundColor: isActive ? '#EA580C' : 'transparent',
                            borderColor: isActive ? '#EA580C' : 'var(--border-strong)',
                            color: '#FFFFFF',
                          }}
                        >
                          {isActive && <Check className="w-3 h-3" />}
                        </span>
                        <span className="text-sm font-bold truncate">{sec.name}</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(sec.id);
                            setRenameValue(sec.name);
                          }}
                          className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {t.common.rename}
                        </button>
                        {sections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDeleteSectionTarget(sec)}
                            aria-label={`Delete ${sec.name}`}
                            className="min-h-[36px] px-2.5 rounded-xl border text-red-500"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </ModalSheet>

      <ConfirmDialog
        isOpen={!!deleteSectionTarget}
        title={prefs.language === 'ar' ? 'حذف الشعبة' : 'Delete Section'}
        message={
          prefs.language === 'ar'
            ? `هل أنت متأكد من حذف "${deleteSectionTarget?.name}" مع جميع طلبتها وسجلاتها؟`
            : `Delete "${deleteSectionTarget?.name}" and all its students and sessions?`
        }
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onConfirm={async () => {
          if (deleteSectionTarget) {
            await onDeleteSection(deleteSectionTarget.id);
          }
          setDeleteSectionTarget(null);
        }}
        onCancel={() => setDeleteSectionTarget(null)}
      />

      {/* Sub-modal: 3-Mode Theme Visual Picker */}
      <ModalSheet
        isOpen={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        title={t.settings.themeRow}
        maxWidthClass="max-w-sm"
      >
        <div className="p-5 space-y-2.5">
          {(
            [
              {
                id: 'dark-orange',
                bg: '#0D0C0B',
                card: '#151312',
                dot: '#EA580C',
                label: t.themes['dark-orange'],
              },
              {
                id: 'oled-black',
                bg: '#000000',
                card: '#0E0E10',
                dot: '#EA580C',
                label: t.themes['oled-black'],
              },
              {
                id: 'paper-light',
                bg: '#F8F6F4',
                card: '#FFFFFF',
                dot: '#EA580C',
                label: t.themes['paper-light'],
              },
            ] as const
          ).map((mode) => {
            const active = prefs.theme === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={async () => {
                  await onUpdatePrefs({ theme: mode.id });
                  setThemeModalOpen(false);
                }}
                className="w-full min-h-[56px] p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                  borderColor: active ? '#EA580C' : 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                    style={{ backgroundColor: mode.bg, borderColor: 'rgba(128,128,128,0.28)' }}
                  >
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: mode.dot }}
                    />
                  </div>
                  <span className="text-sm font-bold">{mode.label}</span>
                </div>
                {active && <Check className="w-5 h-5 text-[#EA580C]" />}
              </button>
            );
          })}
        </div>
      </ModalSheet>

      {/* Sub-modal: Backup & Restore */}
      <ModalSheet
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        title={t.settings.backupRow}
        maxWidthClass="max-w-sm"
      >
        <div className="p-5 space-y-3">
          <button
            type="button"
            onClick={onExportBackup}
            className="w-full min-h-[48px] px-4 rounded-2xl font-bold text-sm text-white flex items-center justify-center gap-2"
            style={{ backgroundColor: '#EA580C' }}
          >
            <Download className="w-4 h-4" />
            <span>
              {prefs.language === 'ar' ? 'تصدير نسخة احتياطية كاملة (JSON)' : 'Export Full JSON Backup'}
            </span>
          </button>

          <input
            ref={backupFileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleBackupFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => backupFileInputRef.current?.click()}
            className="w-full min-h-[46px] px-4 rounded-2xl font-semibold text-sm border flex items-center justify-center gap-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <Upload className="w-4 h-4 text-[#EA580C]" />
            <span>
              {prefs.language === 'ar' ? 'استعادة من ملف JSON' : 'Restore from JSON File'}
            </span>
          </button>

          <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="w-full min-h-[44px] px-4 rounded-2xl font-semibold text-sm border border-red-500/40 text-red-500 flex items-center justify-center gap-2"
            >
              <FileJson className="w-4 h-4" />
              <span>
                {prefs.language === 'ar' ? 'مسح بيانات الشعبة الحالية' : 'Clear Active Section Data'}
              </span>
            </button>
          </div>
        </div>
      </ModalSheet>

      <ConfirmDialog
        isOpen={confirmClearOpen}
        title={prefs.language === 'ar' ? 'مسح بيانات الشعبة' : 'Clear Section Data'}
        message={
          prefs.language === 'ar'
            ? `سيتم حذف جميع طلبة وجلسات "${activeSection?.name}" نهائياً. هل تريد المتابعة؟`
            : `All students and sessions in "${activeSection?.name}" will be permanently removed.`
        }
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        onConfirm={async () => {
          await onClearActiveSection();
          setConfirmClearOpen(false);
          setBackupModalOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
