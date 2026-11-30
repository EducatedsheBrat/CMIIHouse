'use client';

import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { acceptConnection, removeConnection, requestConnection } from '../../lib/connectionActions';
import { firestoreErrorMessage } from '../../hooks/usePoints';
import type { AppUser } from '../../lib/types';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

/**
 * Connect / Accept control for one den-mate, shown on their profile card. Renders nothing unless
 * the signed-in member is a sorted student looking at a *different* student in their own den.
 */
export function ConnectAction({ user }: { user: AppUser }) {
  const { profile } = useAuth();
  const { byOther } = useConnections();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  // Den-only: both are sorted students in the same house, and not the same person.
  if (
    !profile ||
    profile.role !== 'student' ||
    !profile.sorted ||
    !profile.houseId ||
    user.id === profile.id ||
    user.role !== 'student' ||
    user.houseId !== profile.houseId
  ) {
    return null;
  }

  const conn = byOther.get(user.id);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast(ok, 'success');
    } catch (err) {
      toast(firestoreErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const firstName = user.displayName.split(' ')[0] || user.displayName;

  // Already connected.
  if (conn?.status === 'accepted') {
    return (
      <div className="flex items-center gap-2">
        <span className="chip border-emerald-400/40 bg-emerald-400/10 text-xs font-semibold text-emerald-300">✓ Connected</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => run(() => removeConnection(profile.id, user.id), `Removed your connection with ${firstName}.`)}
        >
          Remove
        </button>
      </div>
    );
  }

  // Incoming request: they asked to connect with me.
  if (conn?.status === 'pending' && conn.requestedTo === profile.id) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn btn-color btn-sm"
          style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }}
          disabled={busy}
          onClick={() => run(() => acceptConnection(profile, user), `You and ${firstName} are connected.`)}
        >
          {busy && <Spinner size={13} className="border-royal/30 border-t-royal" />}
          Accept
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => run(() => removeConnection(profile.id, user.id), 'Request declined.')}
        >
          Decline
        </button>
      </div>
    );
  }

  // Outgoing request: I asked, waiting on them.
  if (conn?.status === 'pending' && conn.requestedBy === profile.id) {
    return (
      <div className="flex items-center gap-2">
        <span className="chip border-white/15 bg-white/5 text-xs font-semibold text-white/60">Requested</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => run(() => removeConnection(profile.id, user.id), 'Request withdrawn.')}
        >
          Cancel
        </button>
      </div>
    );
  }

  // No link yet — offer to connect.
  return (
    <button
      type="button"
      className="btn btn-color btn-sm"
      style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }}
      disabled={busy}
      onClick={() => run(() => requestConnection(profile, user), `Connection request sent to ${firstName}.`)}
    >
      {busy && <Spinner size={13} className="border-royal/30 border-t-royal" />}
      Connect
    </button>
  );
}
