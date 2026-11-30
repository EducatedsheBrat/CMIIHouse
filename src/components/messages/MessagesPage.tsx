'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useHouseMembers } from '../../hooks/useStudents';
import { useNotifications } from '../../hooks/useNotifications';
import { useSearchParam } from '../../hooks/useSearchParam';
import { useThreads } from '../../hooks/useThreads';
import { useMessages } from '../../hooks/useMessages';
import { MESSAGE_MAX, markMessagesRead, sendMessage, threadId, threadLink } from '../../lib/messageActions';
import { firestoreErrorMessage } from '../../hooks/usePoints';
import { isHouseId } from '../../lib/constants';
import type { AppUser } from '../../lib/types';
import { Avatar } from '../shared/Avatar';
import { PageHeader } from '../shared/PageHeader';
import { EmptyState, SkeletonRows, Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

function timeLabel(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function MessagesPage() {
  const { profile } = useAuth();
  const houseId = profile?.sorted && isHouseId(profile.houseId) ? profile.houseId : null;
  const { members, loading: membersLoading } = useHouseMembers(houseId);
  const [withId, setWithId] = useSearchParam('with');

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const other = withId ? byId.get(withId) ?? null : null;

  if (!profile) return null;

  return (
    <div>
      <PageHeader eyebrow="Den" title="Messages" subtitle="Private messages with your den-mates." />
      {withId ? (
        other ? (
          <Conversation me={profile} other={other} onBack={() => setWithId(null)} />
        ) : membersLoading ? (
          <SkeletonRows rows={5} />
        ) : (
          <EmptyState title="Not in your den">That person isn’t in your den, so you can’t message them.</EmptyState>
        )
      ) : (
        <ThreadList me={profile} byId={byId} onOpen={(id) => setWithId(id)} loading={membersLoading} />
      )}
    </div>
  );
}

function ThreadList({ me, byId, onOpen, loading }: { me: AppUser; byId: Map<string, AppUser>; onOpen: (id: string) => void; loading: boolean }) {
  const { threads, loading: threadsLoading } = useThreads();
  const { items: notifications } = useNotifications();

  const unreadLinks = useMemo(
    () => new Set(notifications.filter((n) => n.type === 'message' && !n.read).map((n) => n.link)),
    [notifications],
  );

  if (loading || threadsLoading) return <SkeletonRows rows={4} />;
  if (threads.length === 0) {
    return <EmptyState title="No messages yet">Open a den-mate’s profile and tap “Message” to start a conversation.</EmptyState>;
  }

  return (
    <ul className="lq-card divide-y divide-white/10 overflow-hidden">
      {threads.map((t) => {
        const otherId = t.users.find((u) => u !== me.id) ?? '';
        const other = byId.get(otherId);
        const unread = unreadLinks.has(threadLink(otherId)) && t.lastFrom !== me.id;
        return (
          <li key={t.id}>
            <button type="button" onClick={() => onOpen(otherId)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/5">
              <Avatar name={other?.displayName ?? otherId} houseId={other?.houseId} size={42} photoURL={other?.photoURL} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={`truncate ${unread ? 'font-bold' : 'font-semibold'}`}>{other?.displayName ?? 'Den-mate'}</p>
                  {t.lastAt && <span className="shrink-0 text-[11px] text-white/40">{timeLabel(t.lastAt.toMillis())}</span>}
                </div>
                <p className={`truncate text-sm ${unread ? 'text-white/85' : 'text-white/50'}`}>
                  {t.lastFrom === me.id && <span className="text-white/40">You: </span>}
                  {t.lastText}
                </p>
              </div>
              {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-gold" aria-label="Unread" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Conversation({ me, other, onBack }: { me: AppUser; other: AppUser; onBack: () => void }) {
  const id = threadId(me.id, other.id);
  const { messages, loading } = useMessages(id);
  const { items: notifications } = useNotifications();
  const toast = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Mark this conversation's unread pings read whenever new unread ones for it arrive.
  useEffect(() => {
    const link = threadLink(other.id);
    const hasUnread = notifications.some((n) => n.type === 'message' && !n.read && n.link === link);
    if (hasUnread) markMessagesRead(me.id, other.id, notifications).catch(() => undefined);
  }, [notifications, me.id, other.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await sendMessage(me, other, body);
      setText('');
    } catch (err) {
      toast(firestoreErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="lq-card flex h-[calc(100vh-13rem)] min-h-[360px] flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5">
        <button type="button" onClick={onBack} className="rounded-md p-1.5 text-white/60 transition hover:bg-white/5 hover:text-white" aria-label="Back to messages">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <Avatar name={other.displayName} houseId={other.houseId} size={34} photoURL={other.photoURL} />
        <p className="truncate font-semibold">{other.displayName}</p>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-4 scroll-thin">
        {loading ? (
          <SkeletonRows rows={4} height={40} />
        ) : messages.length === 0 ? (
          <p className="pt-8 text-center text-sm text-white/40">Say hello 👋</p>
        ) : (
          messages.map((m) => {
            const mine = m.from === me.id;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${mine ? 'rounded-br-sm bg-gold text-royal-night' : 'rounded-bl-sm bg-white/10 text-white/90'}`}
                >
                  {m.text}
                  {m.createdAt && <span className={`mt-0.5 block text-[10px] ${mine ? 'text-royal-night/55' : 'text-white/40'}`}>{timeLabel(m.createdAt.toMillis())}</span>}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <div className="flex items-end gap-2 border-t border-white/10 p-3">
        <textarea
          className="input max-h-28 min-h-[42px] flex-1 resize-none py-2 text-sm"
          value={text}
          maxLength={MESSAGE_MAX}
          rows={1}
          placeholder={`Message ${other.displayName.split(' ')[0] || other.displayName}…`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="button"
          className="btn btn-color btn-sm"
          style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }}
          disabled={sending || !text.trim()}
          onClick={send}
        >
          {sending ? <Spinner size={14} className="border-royal/30 border-t-royal" /> : 'Send'}
        </button>
      </div>
    </div>
  );
}
