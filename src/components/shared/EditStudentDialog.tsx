'use client';

import { useState } from 'react';
import { changeRole, setAcademicBadges, updateStudentFields } from '../../lib/adminActions';
import { BADGES, type Role } from '../../lib/constants';
import { rgba } from '../../lib/utils';
import type { AppUser } from '../../lib/types';
import { Spinner } from './States';
import { useToast } from './Toast';

const ACADEMIC_BADGES = BADGES.filter((b) => b.grant === 'staff');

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
  const [badges, setBadges] = useState<string[]>(student.badges);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staffRole, setStaffRole] = useState<Role>('faculty');
  const [confirmingPromote, setConfirmingPromote] = useState(false);

  const STAFF_NOUN: Record<string, string> = { faculty: 'faculty', admin: 'an admin', viewer: 'a read-only admin' };

  const promote = async () => {
    setBusy(true);
    setError(null);
    try {
      await changeRole(student, staffRole, '');
      toast(`${student.displayName} is now ${STAFF_NOUN[staffRole]}.`, 'success');
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const fieldsDirty =
    name.trim() !== student.displayName ||
    (classYear.trim() || null) !== student.classYear ||
    (major.trim() || null) !== student.major ||
    (pantherId.trim() || null) !== student.pantherId ||
    (phone.trim() || null) !== student.phone;
  const badgesDirty = badges.join('|') !== student.badges.join('|');
  const dirty = fieldsDirty || badgesDirty;

  const toggleBadge = (id: string) =>
    setBadges((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = async () => {
    if (!name.trim()) {
      setError('A student needs a name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (fieldsDirty) await updateStudentFields(student.id, { displayName: name, classYear, major, pantherId, phone });
      if (badgesDirty) await setAcademicBadges(student.id, badges);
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

          <div>
            <p className="mb-2 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Academic badges</p>
            <div className="flex flex-wrap gap-2">
              {ACADEMIC_BADGES.map((b) => {
                const on = badges.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBadge(b.id)}
                    title={b.description}
                    className="chip text-xs font-heading font-semibold uppercase tracking-wider transition"
                    style={
                      on
                        ? { borderColor: b.color, background: rgba(b.color, 0.18), color: b.color }
                        : { borderColor: 'rgba(43,34,20,0.2)', color: 'rgba(43,34,20,0.55)' }
                    }
                    aria-pressed={on}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-gold-dark/30 bg-gold-dark/[0.06] p-3">
          <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Make staff</p>
          {confirmingPromote ? (
            <div className="mt-2">
              <p className="text-xs leading-relaxed text-parchment-ink/80">
                Make {student.displayName} {STAFF_NOUN[staffRole]}? They’ll leave the student roster{student.totalPoints > 0 ? `, and their ${student.totalPoints} point${student.totalPoints === 1 ? '' : 's'} will be cleared from their house` : ''}. You can move them back to a student later.
              </p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={promote}>
                  {busy && <Spinner size={14} />} Yes, make {STAFF_NOUN[staffRole]}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirmingPromote(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-2">
              <select className="input w-auto flex-1 py-1.5 text-sm" value={staffRole} onChange={(e) => setStaffRole(e.target.value as Role)} aria-label="Staff role">
                <option value="faculty">Faculty</option>
                <option value="admin">Admin</option>
                <option value="viewer">Read-only admin</option>
              </select>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirmingPromote(true)}>
                Promote
              </button>
            </div>
          )}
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
