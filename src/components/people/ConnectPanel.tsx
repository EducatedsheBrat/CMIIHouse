'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../hooks/useAuth';
import { useConnections } from '../../hooks/useConnections';
import { acceptConnection, removeConnection, requestConnection } from '../../lib/connectionActions';
import { getContactCard } from '../../lib/profileActions';
import { threadLink } from '../../lib/messageActions';
import { firestoreErrorMessage } from '../../hooks/usePoints';
import type { AppUser, ContactCard } from '../../lib/types';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

/**
 * The connect/contact hub on a member's profile card. For a student viewing another student it
 * shows **Connect** first (connect to share contact + message); once accepted it becomes the
 * shared **Contact**. Staff and the owner just see the contact (if any). Renders nothing when
 * there's nothing to show (e.g. a student viewing with no connection and no actions available).
 */
export function ConnectPanel({ user, onNavigate }: { user: AppUser; onNavigate?: () => void }) {
  const { profile, role } = useAuth();
  const { byOther } = useConnections();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<ContactCard | null>(null);

  const isStaff = role === 'admin' || role === 'faculty' || role === 'viewer';
  const isSelf = profile?.id === user.id;
  const canConnect = !!profile && profile.role === 'student' && profile.sorted && !!profile.houseId && !isSelf && user.role === 'student';
  const sameHouse = !!profile && !!profile.houseId && profile.houseId === user.houseId; // housemates can message without connecting
  const conn = profile ? byOther.get(user.id) : undefined;
  const connected = conn?.status === 'accepted';
  const allowedContact = isStaff || isSelf || connected;

  useEffect(() => {
    if (!allowedContact) return;
    let live = true;
    getContactCard(user.id).then((c) => {
      if (live) setCard(c);
    });
    return () => {
      live = false;
    };
  }, [allowedContact, user.id]);

  const first = user.displayName.split(' ')[0] || user.displayName;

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

  const goMessage = () => {
    onNavigate?.();
    router.push(threadLink(user.id));
  };

  const messageBtn = (
    <button type="button" className="btn btn-ghost btn-sm" onClick={goMessage}>
      Message
    </button>
  );

  const contactRows = (c: ContactCard) => (
    <div className="mt-2 space-y-1.5 text-sm">
      {c.email && (
        <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-white/85 hover:text-white">
          <span aria-hidden className="text-emerald-300/70">✉</span>
          <span className="truncate">{c.email}</span>
        </a>
      )}
      {c.phone && (
        <a href={`tel:${c.phone}`} className="flex items-center gap-2 text-white/85 hover:text-white">
          <span aria-hidden className="text-emerald-300/70">☎</span>
          <span className="truncate">{c.phone}</span>
        </a>
      )}
    </div>
  );

  const hasContact = !!card && (!!card.email || !!card.phone);

  // --- Connected (or staff/self): show the shared contact, plus Message for students ---
  if (allowedContact && (hasContact || connected)) {
    return (
      <div className="mt-4 rounded-lg border border-emerald-400/25 bg-emerald-400/5 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
            {connected && !isSelf ? 'Contact · shared with you' : 'Contact'}
          </p>
          {connected && !isSelf && (
            <button
              type="button"
              className="font-heading text-[10px] font-bold uppercase tracking-[0.12em] text-white/40 hover:text-white/70 disabled:opacity-50"
              disabled={busy}
              onClick={() => run(() => removeConnection(profile!.id, user.id), `Removed your connection with ${first}.`)}
            >
              Disconnect
            </button>
          )}
        </div>
        {hasContact ? contactRows(card!) : <p className="mt-1 text-sm text-white/45">Connected — {first} hasn’t shared contact details.</p>}
        {canConnect && <div className="mt-3">{messageBtn}</div>}
      </div>
    );
  }

  // --- Student viewer, not yet connected: the Connect hub ---
  if (canConnect) {
    // Incoming request: they asked me.
    if (conn?.status === 'pending' && conn.requestedTo === profile!.id) {
      return (
        <div className="mt-4 rounded-lg border border-gold/40 bg-gold/5 p-3">
          <p className="font-semibold">{first} wants to connect</p>
          <p className="mt-0.5 text-xs text-white/55">Accept to share contact info and message each other.</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="btn btn-color btn-sm"
              style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }}
              disabled={busy}
              onClick={() => run(() => acceptConnection(profile!, user), `You and ${first} are connected.`)}
            >
              {busy && <Spinner size={13} className="border-royal/30 border-t-royal" />}
              Accept
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => removeConnection(profile!.id, user.id), 'Request declined.')}>
              Decline
            </button>
            {sameHouse && messageBtn}
          </div>
        </div>
      );
    }

    // Outgoing request: I asked, waiting.
    if (conn?.status === 'pending' && conn.requestedBy === profile!.id) {
      return (
        <div className="mt-4 rounded-lg border border-white/15 bg-white/5 p-3">
          <p className="font-semibold text-white/80">Request sent</p>
          <p className="mt-0.5 text-xs text-white/50">{sameHouse ? 'They’ll share contact info once they accept.' : `You can message once ${first} accepts.`}</p>
          <div className="mt-3 flex gap-2">
            {sameHouse && messageBtn}
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => removeConnection(profile!.id, user.id), 'Request withdrawn.')}>
              Cancel request
            </button>
          </div>
        </div>
      );
    }

    // No link yet: prompt to connect.
    return (
      <div className="mt-4 rounded-lg border border-gold/40 bg-gold/5 p-3">
        <p className="font-semibold">{sameHouse ? `Message ${first}` : `Connect with ${first}`}</p>
        <p className="mt-0.5 text-xs text-white/55">{sameHouse ? 'Message your housemate, or connect to share contact info.' : 'Connect to share contact info and message each other.'}</p>
        <div className="mt-3 flex gap-2">
          {sameHouse && messageBtn}
          <button
            type="button"
            className="btn btn-color btn-sm"
            style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }}
            disabled={busy}
            onClick={() => run(() => requestConnection(profile!, user), `Connection request sent to ${first}.`)}
          >
            {busy && <Spinner size={13} className="border-royal/30 border-t-royal" />}
            Connect
          </button>
        </div>
      </div>
    );
  }

  return null;
}
