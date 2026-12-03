'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useFaculty, useFacultyRequests } from '../../hooks/useStudents';
import { addUser, approveFacultyRequest, changeRole, declineFacultyRequest, removeUser, setAdvisorHouse } from '../../lib/adminActions';
import { HOUSES, HOUSE_IDS, isHouseId, type HouseId, type Role } from '../../lib/constants';
import type { AppUser, Season } from '../../lib/types';
import { isValidEmail } from '../../lib/utils';
import { Avatar } from '../shared/Avatar';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { EmptyState, Notice, SkeletonRows, Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';
import { AdminSection } from './AdminSection';
import { InviteMessage } from './InviteMessage';

const ROLE_NOUN: Record<Role, string> = { student: 'a student', faculty: 'faculty', admin: 'an admin', viewer: 'a read-only admin' };

export function FacultyManager({ activeSeason }: { activeSeason: Season | null }) {
  const { profile } = useAuth();
  const toast = useToast();
  const { users: faculty, loading } = useFaculty();
  const { users: requests } = useFacultyRequests();
  const [form, setForm] = useState({ name: '', email: '', role: 'faculty' as Role, house: '' as HouseId | '' });
  const [adding, setAdding] = useState(false);
  const [invite, setInvite] = useState<{ name: string; email: string } | null>(null);
  const [removing, setRemoving] = useState<AppUser | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await addUser(
        { email: form.email, displayName: form.name, role: form.role, houseId: isHouseId(form.house) ? form.house : null },
        activeSeason?.id ?? '',
      );
      toast(`${form.name} was added as ${ROLE_NOUN[form.role]}.`, 'success');
      setInvite({ name: form.name, email: form.email.trim().toLowerCase() });
      setForm({ name: '', email: '', role: 'faculty', house: '' });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setAdding(false);
    }
  };

  const save = async (user: AppUser, fn: () => Promise<void>, message: string) => {
    setSavingId(user.id);
    try {
      await fn();
      toast(message, 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <AdminSection title="Add faculty" description="Faculty can award points and view rosters. Admins can also manage seasons, people, and the audit log.">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_130px_150px_auto] lg:items-end">
          <div>
            <label className="label" htmlFor="fac-name">Name</label>
            <input id="fac-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Dr. Jane Doe" />
          </div>
          <div>
            <label className="label" htmlFor="fac-email">Email</label>
            <input id="fac-email" type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jdoe@gsu.edu" />
          </div>
          <div>
            <label className="label" htmlFor="fac-role">Role</label>
            <select id="fac-role" className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="faculty">Faculty</option>
              <option value="admin">Admin</option>
              <option value="viewer">Read-only admin</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="fac-house">House advisor</label>
            <select id="fac-house" className="input" value={form.house} onChange={(e) => setForm({ ...form, house: e.target.value as HouseId | '' })}>
              <option value="">None</option>
              {HOUSE_IDS.map((id) => (
                <option key={id} value={id}>
                  {HOUSES[id].name}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-gold" disabled={adding || !form.name.trim() || !isValidEmail(form.email)}>
            {adding && <Spinner size={14} />}
            Add
          </button>
        </form>
        <p className="mt-3 text-xs text-white/45">
          Tip: it’s simplest to have faculty sign up themselves (any email), then promote them from the Students list — that skips the confirmation email, which GSU often quarantines.
        </p>
        {form.email && !isValidEmail(form.email) && <Notice tone="error" className="mt-3">Enter a valid email address.</Notice>}
        {invite && <InviteMessage key={invite.email} name={invite.name} email={invite.email} />}
      </AdminSection>

      {requests.length > 0 && (
        <AdminSection
          title={`Faculty requests (${requests.length})`}
          description="People who chose “Faculty / Staff” on the Join screen. They have no access yet — approve to make them faculty, or move them to students."
        >
          <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-gold/30">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                <Avatar name={r.displayName} size={36} photoURL={r.photoURL} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{r.displayName}</p>
                  <p className="truncate text-xs text-white/40">{r.email}</p>
                </div>
                {savingId === r.id ? (
                  <Spinner size={16} />
                ) : (
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-gold btn-sm" onClick={() => save(r, () => approveFacultyRequest(r), `${r.displayName} is now faculty.`)}>
                      Approve
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => save(r, () => declineFacultyRequest(r), `${r.displayName} was moved to students.`)}>
                      Make student
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </AdminSection>
      )}

      <AdminSection title={`Faculty & admins (${faculty.length})`}>
        {loading ? (
          <SkeletonRows rows={3} />
        ) : faculty.length === 0 ? (
          <EmptyState title="No faculty yet" />
        ) : (
          <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/10">
            {faculty.map((f) => {
              const isMe = f.id === profile?.id;
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                  <Avatar name={f.displayName} houseId={f.houseId} size={36} photoURL={f.photoURL} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {f.displayName} {isMe && <span className="text-xs font-normal text-white/40">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-white/40">{f.email}</p>
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <select
                      className="input w-auto flex-1 py-1.5 text-sm sm:flex-none"
                      value={f.role}
                      disabled={isMe || savingId === f.id}
                      title={isMe ? 'You can’t change your own role' : undefined}
                      onChange={(e) => save(f, () => changeRole(f, e.target.value as Role, activeSeason?.id ?? ''), `${f.displayName} is now ${ROLE_NOUN[e.target.value as Role]}.`)}
                      aria-label="Role"
                    >
                      <option value="faculty">Faculty</option>
                      <option value="admin">Admin</option>
                      <option value="viewer">Read-only admin</option>
                      <option value="student">Student (demote)</option>
                    </select>
                    <select
                      className="input w-auto flex-1 py-1.5 text-sm sm:flex-none"
                      value={f.houseId ?? ''}
                      disabled={savingId === f.id}
                      onChange={(e) => {
                        const next = isHouseId(e.target.value) ? e.target.value : null;
                        save(f, () => setAdvisorHouse(f, next), next ? `${f.displayName} now advises ${HOUSES[next].name}.` : `${f.displayName} no longer advises a house.`);
                      }}
                      aria-label="House advisor"
                    >
                      <option value="">No house</option>
                      {HOUSE_IDS.map((id) => (
                        <option key={id} value={id}>
                          Advises {HOUSES[id].name}
                        </option>
                      ))}
                    </select>
                    {savingId === f.id ? (
                      <Spinner size={16} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRemoving(f)}
                        disabled={isMe}
                        className="rounded p-1 text-white/35 transition hover:text-red-300 disabled:opacity-20"
                        aria-label={`Remove ${f.displayName}`}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AdminSection>

      <ConfirmDialog
        open={!!removing}
        title="Remove faculty member?"
        tone="danger"
        confirmLabel="Remove"
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          await removeUser(removing);
          toast(`${removing.displayName} was removed.`, 'success');
        }}
      >
        {removing?.displayName} will lose access to House Points. Points they already awarded stay in the log.
      </ConfirmDialog>
    </div>
  );
}
