'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { usePeople } from '../../hooks/usePeople';
import { acceptConnection, removeConnection } from '../../lib/connectionActions';
import { publicProfileToUser } from '../../lib/profileActions';
import { firestoreErrorMessage } from '../../hooks/usePoints';
import type { PublicProfile } from '../../lib/types';
import { Avatar } from '../shared/Avatar';
import { OrnamentalDivider } from '../shared/OrnamentalDivider';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

/** Pending connection requests waiting on the signed-in student, with Accept / Decline. Resolves
 *  each requester from the app-wide directory, so requests from ANY house show up. */
export function ConnectionRequests() {
  const { profile } = useAuth();
  const { incoming } = useConnections();
  const { people } = usePeople();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const requests = useMemo(
    () => incoming.map((c) => byId.get(c.requestedBy)).filter((p): p is PublicProfile => !!p),
    [incoming, byId],
  );

  if (!profile || requests.length === 0) return null;

  const act = async (requester: PublicProfile, fn: () => Promise<void>, ok: string) => {
    setBusyId(requester.id);
    try {
      await fn();
      toast(ok, 'success');
    } catch (err) {
      toast(firestoreErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mb-6">
      <OrnamentalDivider label={`Connection requests · ${requests.length}`} className="mb-3" />
      <ul className="lq-card divide-y divide-white/10 overflow-hidden border-gold/40">
        {requests.map((r) => {
          const first = r.displayName.split(' ')[0] || r.displayName;
          const busy = busyId === r.id;
          return (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={r.displayName} houseId={r.houseId} size={38} photoURL={r.photoURL} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.displayName}</p>
                <p className="truncate text-xs text-white/50">wants to connect</p>
              </div>
              <button
                type="button"
                className="btn btn-color btn-sm"
                style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }}
                disabled={busy}
                onClick={() => act(r, () => acceptConnection(profile, publicProfileToUser(r)), `You and ${first} are connected.`)}
              >
                {busy && <Spinner size={13} className="border-royal/30 border-t-royal" />}
                Accept
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => act(r, () => removeConnection(profile.id, r.id), 'Request declined.')}
              >
                Decline
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
