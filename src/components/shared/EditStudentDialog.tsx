'use client';

import { useState } from 'react';
import { updateStudentFields } from '../../lib/adminActions';
import type { AppUser } from '../../lib/types';
import { Spinner } from './States';
import { useToast } from './Toast';

interface EditStudentDialogProps {
  student: AppUser | null;
  onClose: () => void;
}

/** Admin edit of a student's roster details: name, class, and major. */
export function EditStudentDialog({ student, onClose }: EditStudentDialogProps) {
  // Keyed by student so switching rows starts from that student's values.
  return student ? <EditDialog key={student.id} student={student} onClose={onClose} /> : null;
}

function EditDialog({ student, onClose }: EditStudentDialogProps & { student: AppUser }) {
  const toast = useToast();
  const [name, setName] = useState(student.displayName);
  const [classYear, setClassYear] = useState(student.classYear ?? '');
  const [major, setMajor] = useState(student.major ?? '');
  const [pantherId, setPantherId] = useState(student.pantherId ?? '');
  const [phone, setPhone] = useState(student.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty =
    name.trim() !== student.displayName ||
    (classYear.trim() || null) !== student.classYear ||
    (major.trim() || null) !== student.major ||
    (pantherId.trim() || null) !== student.pantherId ||
    (phone.trim() || null) !== student.phone;

  const save = async () => {
    if (!name.trim()) {
      setError('A student needs a name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateStudentFields(student.id, { displayName: name, classYear, major, pantherId, phone });
      toast(`Saved ${name.trim()}’s details.`, 'success');
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-royal-night/80 p-4 backdrop-blur-sm animate-fade-in sm:items-center"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-student-title"
        className="parchment w-full max-w-md p-6 animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="edit-student-title" className="font-display text-xl font-bold">
          Edit student
        </h2>
        <p className="mt-1 break-all text-sm text-parchment-ink/75">{student.email}</p>
        <div className="my-3 h-px bg-gradient-to-r from-transparent via-gold-dark/60 to-transparent" />

        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="edit-name">Name</label>
            <input id="edit-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="edit-class">Class</label>
            <input id="edit-class" className="input" value={classYear} onChange={(e) => setClassYear(e.target.value)} placeholder="e.g. Freshman" autoComplete="off" />
          </div>
          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="edit-major">Major</label>
            <input id="edit-major" className="input" value={major} onChange={(e) => setMajor(e.target.value)} placeholder="e.g. Media Entrepreneurship" autoComplete="off" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="edit-panther">Panther ID</label>
              <input id="edit-panther" className="input" value={pantherId} onChange={(e) => setPantherId(e.target.value)} placeholder="002XXXXXX" inputMode="numeric" autoComplete="off" />
            </div>
            <div>
              <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="edit-phone">Phone</label>
              <input id="edit-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" inputMode="tel" autoComplete="off" />
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-parchment-ink/70">
          Panther ID and phone are only shown to admins. The email is the student’s sign-in and can’t be changed here — remove and re-add them to change it.
        </p>
        {error && <p className="mt-3 rounded-md bg-red-700/10 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink/60 hover:text-parchment-ink"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-color"
            style={{ ['--btn' as string]: '#1A2940', color: '#fff' }}
            disabled={!dirty || !name.trim() || busy}
            onClick={save}
          >
            {busy && <Spinner size={14} className="border-white/30 border-t-white" />}
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}
