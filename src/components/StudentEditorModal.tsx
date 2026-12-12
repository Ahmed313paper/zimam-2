import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { getT } from '../i18n/translations';
import { Language, Student } from '../types/zimam';
import { ConfirmDialog, ModalSheet } from './CustomUI';

interface StudentEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  student: Student | null; // null = add new
  onSave: (data: {
    id?: string;
    fullName: string;
    uniEmail: string;
    personalEmail: string;
    phone: string;
    notes: string;
  }) => Promise<void>;
  onDelete?: (studentId: string) => Promise<void>;
}

export const StudentEditorModal: React.FC<StudentEditorModalProps> = ({
  isOpen,
  onClose,
  language,
  student,
  onSave,
  onDelete,
}) => {
  const t = getT(language);
  const [fullName, setFullName] = useState('');
  const [uniEmail, setUniEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (student) {
      setFullName(student.fullName);
      setUniEmail(student.uniEmail);
      setPersonalEmail(student.personalEmail);
      setPhone(student.phone);
      setNotes(student.notes);
    } else {
      setFullName('');
      setUniEmail('');
      setPersonalEmail('');
      setPhone('');
      setNotes('');
    }
    setError('');
  }, [isOpen, student]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError(t.studentModal.nameRequired);
      return;
    }
    await onSave({
      id: student?.id,
      fullName: trimmedName,
      uniEmail: uniEmail.trim().toLowerCase(),
      personalEmail: personalEmail.trim().toLowerCase(),
      phone: phone.trim(),
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <>
      <ModalSheet
        isOpen={isOpen}
        onClose={onClose}
        title={student ? t.studentModal.editTitle : t.studentModal.addTitle}
      >
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs font-semibold text-red-400">
              {error}
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.studentModal.fullName} *
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError('');
              }}
              placeholder={t.studentModal.fullNamePlaceholder}
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.studentModal.uniEmail}
            </span>
            <input
              type="email"
              dir="ltr"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={uniEmail}
              onChange={(e) => setUniEmail(e.target.value)}
              placeholder="student@university.edu.iq"
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.studentModal.personalEmail}
            </span>
            <input
              type="email"
              dir="ltr"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={personalEmail}
              onChange={(e) => setPersonalEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.studentModal.phone}
            </span>
            <input
              type="tel"
              dir="ltr"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07701234567"
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.studentModal.notes}
            </span>
            <textarea
              rows={2}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C] resize-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-2xl text-sm font-bold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#EA580C' }}
            >
              {t.studentModal.save}
            </button>
            {student && onDelete && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label={t.studentModal.delete}
                className="min-h-[46px] px-4 rounded-2xl border border-red-500/40 text-red-500 flex items-center justify-center gap-1.5 text-sm font-semibold"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.common.delete}</span>
              </button>
            )}
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title={t.studentModal.deleteConfirmTitle}
        message={t.studentModal.deleteConfirmMsg}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onConfirm={async () => {
          if (student && onDelete) {
            await onDelete(student.id);
          }
          setConfirmDeleteOpen(false);
          onClose();
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
