import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  FileText,
  GitMerge,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import { Language, OfficialHeader, Student } from '../types/zimam';
import { normalizeArabic } from '../utils/arabicNormalize';
import { extractDocxLines, extractPdfLines, extractTextFileLines } from '../utils/docExtractors';
import {
  ExtractedHeaderMeta,
  hasExtractedHeaderMeta,
  ParsedRosterDocument,
  ParsedRosterEntry,
  parseRosterDocument,
  parseRosterDocumentText,
} from '../utils/rosterParser';
import { ModalSheet } from './CustomUI';

interface SmartImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  existingStudents: Student[];
  officialHeader?: OfficialHeader;
  onCommitEntries: (entries: ParsedRosterEntry[]) => Promise<void>;
  onUpdateOfficialHeader?: (header: OfficialHeader) => Promise<void>;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning' | 'error') => void;
}

const HEADER_FIELD_DEFS: Array<{
  key: keyof ExtractedHeaderMeta;
  labelAr: string;
  labelEn: string;
  dir?: 'rtl' | 'ltr';
}> = [
  { key: 'university', labelAr: 'الجامعة', labelEn: 'University' },
  { key: 'college', labelAr: 'الكلية', labelEn: 'College' },
  { key: 'department', labelAr: 'القسم', labelEn: 'Department' },
  { key: 'stage', labelAr: 'المرحلة', labelEn: 'Stage' },
  { key: 'subject', labelAr: 'المادة', labelEn: 'Subject' },
  { key: 'professor', labelAr: 'الأستاذ', labelEn: 'Professor' },
  { key: 'academicYear', labelAr: 'العام الدراسي', labelEn: 'Academic Year', dir: 'ltr' },
  { key: 'date', labelAr: 'التاريخ', labelEn: 'Date', dir: 'ltr' },
];

export const SmartImporterModal: React.FC<SmartImporterModalProps> = ({
  isOpen,
  onClose,
  language,
  existingStudents,
  officialHeader,
  onCommitEntries,
  onUpdateOfficialHeader,
  onNotify,
}) => {
  const t = getT(language);
  const isAr = language === 'ar';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'input' | 'review'>('input');
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedRosterEntry[]>([]);
  const [headerMeta, setHeaderMeta] = useState<ExtractedHeaderMeta>({});
  const [visibleHeaderKeys, setVisibleHeaderKeys] = useState<Array<keyof ExtractedHeaderMeta>>([]);
  const [applyHeaderUpdate, setApplyHeaderUpdate] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const resetAndClose = () => {
    setStep('input');
    setRawText('');
    setParsedRows([]);
    setHeaderMeta({});
    setVisibleHeaderKeys([]);
    setApplyHeaderUpdate(true);
    setErrorMsg('');
    onClose();
  };

  const applyParsedDocument = (doc: ParsedRosterDocument) => {
    if (doc.entries.length === 0) {
      setErrorMsg(t.importer.noRowsFound);
      return;
    }
    setErrorMsg('');
    setParsedRows(doc.entries);
    const detectedKeys = HEADER_FIELD_DEFS.map((f) => f.key).filter((k) =>
      Boolean(doc.headerMeta[k]?.trim())
    );
    setHeaderMeta(doc.headerMeta);
    setVisibleHeaderKeys(detectedKeys);
    setApplyHeaderUpdate(hasExtractedHeaderMeta(doc.headerMeta));
    setStep('review');
  };

  const handleAnalyzePaste = () => {
    const doc = parseRosterDocumentText(rawText, existingStudents);
    applyParsedDocument(doc);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setErrorMsg('');
    try {
      const lowerName = file.name.toLowerCase();
      let lines: string[] = [];
      if (lowerName.endsWith('.docx')) {
        lines = await extractDocxLines(file);
      } else if (lowerName.endsWith('.pdf')) {
        lines = await extractPdfLines(file);
      } else {
        lines = await extractTextFileLines(file);
      }
      const doc = parseRosterDocument(lines, existingStudents);
      applyParsedDocument(doc);
    } catch {
      setErrorMsg(
        isAr
          ? 'تعذّرت قراءة الملف. تأكد أن الملف DOCX أو PDF أو CSV صالح.'
          : 'Could not read this file. Make sure it is a valid DOCX, PDF, or CSV file.'
      );
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const updateRow = (tempId: string, patch: Partial<ParsedRosterEntry>) => {
    setParsedRows((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const next = { ...row, ...patch };
        if (patch.fullName !== undefined) {
          const norm = normalizeArabic(patch.fullName);
          const matched = existingStudents.find(
            (s) => (s.normalizedName || normalizeArabic(s.fullName)) === norm
          );
          next.normalizedName = norm;
          next.action = matched ? 'merge' : 'new';
          next.matchedStudentId = matched?.id;
          next.matchedStudentName = matched?.fullName;
        }
        return next;
      })
    );
  };

  const removeRow = (tempId: string) => {
    setParsedRows((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const handleConfirmSave = async () => {
    const valid = parsedRows.filter((r) => r.fullName.trim().length > 0);
    if (valid.length === 0) return;

    await onCommitEntries(valid);

    if (
      applyHeaderUpdate &&
      visibleHeaderKeys.length > 0 &&
      officialHeader &&
      onUpdateOfficialHeader
    ) {
      const nextHeader: OfficialHeader = {
        ...officialHeader,
        university: headerMeta.university?.trim() || officialHeader.university,
        college: headerMeta.college?.trim() || officialHeader.college,
        department: headerMeta.department?.trim() || officialHeader.department,
        stage: headerMeta.stage?.trim() || officialHeader.stage,
        academicYear: headerMeta.academicYear?.trim() || officialHeader.academicYear,
      };
      await onUpdateOfficialHeader(nextHeader);
    }

    onNotify(t.importer.savedSuccess, 'success');
    resetAndClose();
  };

  const newCount = parsedRows.filter((r) => r.action === 'new').length;
  const mergeCount = parsedRows.filter((r) => r.action === 'merge').length;

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={resetAndClose}
      title={step === 'input' ? t.importer.title : t.importer.reviewTitle}
      subtitle={step === 'input' ? t.importer.subtitle : undefined}
      maxWidthClass="max-w-xl"
    >
      {step === 'input' ? (
        <div className="p-5 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs font-semibold text-red-400">
              {errorMsg}
            </div>
          )}

          {/* File drop / upload card */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.pdf,.csv,.txt,.tsv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/csv,text/plain"
            onChange={handleFilePicked}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsing}
            onClick={() => fileInputRef.current?.click()}
            className="w-full p-5 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2.5 transition-colors hover:border-[#EA580C]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            {parsing ? (
              <>
                <Loader2 className="w-7 h-7 animate-spin text-[#EA580C]" />
                <span className="text-xs font-semibold">{t.importer.parsing}</span>
              </>
            ) : (
              <>
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center"
                  style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
                >
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-sm font-bold">{t.importer.uploadDoc}</span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Word (.docx) • PDF (.pdf) • Excel CSV / TXT
                </span>
              </>
            )}
          </button>

          {/* Direct Paste area */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {t.importer.pasteLabel}
            </label>
            <textarea
              rows={6}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={t.importer.pastePlaceholder}
              className="w-full p-3.5 rounded-2xl border text-sm leading-relaxed outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <button
            type="button"
            disabled={parsing || !rawText.trim()}
            onClick={handleAnalyzePaste}
            className="w-full min-h-[48px] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
            style={{ backgroundColor: '#EA580C' }}
          >
            <Sparkles className="w-4 h-4" />
            <span>{t.importer.analyzeBtn}</span>
          </button>
        </div>
      ) : (
        <div className="p-5 space-y-4">
          {/* Detected Header Metadata Card */}
          {visibleHeaderKeys.length > 0 && (
            <div
              className="p-3.5 rounded-2xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--accent-tint-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: 'var(--accent-tint)', color: '#EA580C' }}
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-extrabold">
                    {isAr ? 'ترويسة الملف المكتشفة' : 'Detected Document Header'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {HEADER_FIELD_DEFS.filter((def) => visibleHeaderKeys.includes(def.key)).map(
                  (def) => (
                    <div key={def.key} className="space-y-1">
                      <label
                        className="block text-[10px] font-bold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {isAr ? def.labelAr : def.labelEn}
                      </label>
                      <input
                        type="text"
                        dir={def.dir}
                        autoComplete="off"
                        value={headerMeta[def.key] || ''}
                        onChange={(e) =>
                          setHeaderMeta((prev) => ({ ...prev, [def.key]: e.target.value }))
                        }
                        className="w-full min-h-[34px] px-2.5 rounded-xl border text-xs font-semibold outline-none focus:ring-1 focus:ring-[#EA580C]"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                  )
                )}
              </div>

              <button
                type="button"
                role="checkbox"
                aria-checked={applyHeaderUpdate}
                onClick={() => setApplyHeaderUpdate((v) => !v)}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-start transition-colors"
                style={{
                  backgroundColor: applyHeaderUpdate ? 'var(--accent-tint)' : 'var(--bg-card)',
                  borderColor: applyHeaderUpdate
                    ? 'var(--accent-tint-border)'
                    : 'var(--border-hairline)',
                }}
              >
                <span
                  className="w-4 h-4 rounded-md border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: applyHeaderUpdate ? '#EA580C' : 'transparent',
                    borderColor: applyHeaderUpdate ? '#EA580C' : 'var(--border-strong)',
                  }}
                >
                  {applyHeaderUpdate && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                </span>
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {isAr
                    ? 'حفظ وتحديث ترويسة التقارير الرسمية'
                    : 'Save & update Official Reports header'}
                </span>
              </button>
            </div>
          )}

          {/* Summary strip */}
          <div
            className="p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1 text-emerald-500 tabular-nums">
                <UserPlus className="w-3.5 h-3.5" />
                {newCount} {t.importer.newBadge}
              </span>
              <span className="flex items-center gap-1 text-[#FB923C] tabular-nums">
                <GitMerge className="w-3.5 h-3.5" />
                {mergeCount} {t.importer.mergeBadge}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStep('input')}
              className="flex items-center gap-1 text-xs underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>{t.importer.backToInput}</span>
            </button>
          </div>

          {mergeCount > 0 && (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {t.importer.mergeDesc}
            </p>
          )}

          {/* Editable parsed rows */}
          <div className="space-y-2.5 max-h-[44dvh] overflow-y-auto pe-1">
            {parsedRows.map((row, idx) => (
              <div
                key={row.tempId}
                className="p-3 rounded-2xl border space-y-2"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor:
                    row.action === 'merge' ? 'rgba(234, 88, 12, 0.4)' : 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}.
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        row.action === 'merge'
                          ? 'bg-[#EA580C]/20 text-[#FB923C]'
                          : 'bg-emerald-500/15 text-emerald-400'
                      }`}
                    >
                      {row.action === 'merge' ? t.importer.mergeBadge : t.importer.newBadge}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(row.tempId)}
                    aria-label="Remove parsed row"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  autoComplete="off"
                  value={row.fullName}
                  onChange={(e) => updateRow(row.tempId, { fullName: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-xl border text-sm font-semibold outline-none"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    value={row.uniEmail}
                    onChange={(e) => updateRow(row.tempId, { uniEmail: e.target.value })}
                    placeholder="Uni Email"
                    className="min-h-[34px] px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-secondary)',
                    }}
                  />
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    value={row.personalEmail}
                    onChange={(e) => updateRow(row.tempId, { personalEmail: e.target.value })}
                    placeholder="Personal Email"
                    className="min-h-[34px] px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-secondary)',
                    }}
                  />
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="off"
                    value={row.phone}
                    onChange={(e) => updateRow(row.tempId, { phone: e.target.value })}
                    placeholder="Phone"
                    className="min-h-[34px] px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-secondary)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={parsedRows.length === 0}
            onClick={handleConfirmSave}
            className="w-full min-h-[48px] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
            style={{ backgroundColor: '#EA580C' }}
          >
            <Check className="w-4 h-4" />
            <span>
              {t.importer.confirmSave} ({parsedRows.length})
            </span>
          </button>
        </div>
      )}
    </ModalSheet>
  );
};
