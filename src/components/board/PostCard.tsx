'use client';

import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { expressInterest } from '../../lib/boardActions';
import { firestoreErrorMessage } from '../../hooks/usePoints';
import { POST_TYPE_META, isHouseId } from '../../lib/constants';
import { rgba } from '../../lib/utils';
import type { BoardPost } from '../../lib/types';
import { HouseBadge } from '../shared/HouseBadge';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';
import { InterestsSection } from './InterestsSection';

function formatDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function PostCard({ post, canManage, onEdit, onDelete }: { post: BoardPost; canManage: boolean; onEdit: () => void; onDelete: () => void }) {
  const { profile, role } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const meta = POST_TYPE_META[post.type] ?? POST_TYPE_META.job;
  const deadlineDate = post.deadline ? post.deadline.toDate() : null;
  const meetingDate = post.meetingDate ? post.meetingDate.toDate() : null;
  // eslint-disable-next-line react-hooks/purity -- a deadline is "past" relative to the current moment
  const closed = !!deadlineDate && deadlineDate.getTime() < Date.now();

  const canInterest = role === 'student' && !!profile && post.postedBy !== profile.id;

  const interest = async () => {
    if (!profile) return;
    setSending(true);
    try {
      await expressInterest(post, profile);
      setSent(true);
      toast(`${post.postedByName} will be notified of your interest.`, 'success');
    } catch (err) {
      toast(firestoreErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <article className="lq-card p-5" style={{ borderColor: rgba(meta.color, 0.3) }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="chip text-[11px] font-heading font-bold uppercase tracking-wider" style={{ borderColor: meta.color, background: rgba(meta.color, 0.16), color: meta.color }}>
            {meta.label}
          </span>
          <h3 className="mt-2 font-display text-lg font-bold leading-snug">{post.title}</h3>
        </div>
        {canManage && (
          <div className="flex shrink-0 gap-1">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onEdit}>Edit</button>
            <button type="button" className="btn btn-ghost btn-sm text-red-300 hover:text-red-200" onClick={onDelete}>Delete</button>
          </div>
        )}
      </div>

      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-white/80">{post.description}</p>

      {post.imageUrl && (
        <a href={post.imageUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block overflow-hidden rounded-lg border border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.imageUrl} alt={`Flyer for ${post.title}`} loading="lazy" className="max-h-80 w-full bg-black/20 object-contain" />
        </a>
      )}

      {(meetingDate || post.location) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/75">
          {meetingDate && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="text-gold-light/80">📅</span>
              {formatDate(meetingDate)}
            </span>
          )}
          {post.location && (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span aria-hidden className="text-gold-light/80">📍</span>
              <span className="truncate">{post.location}</span>
            </span>
          )}
        </div>
      )}

      {(post.link || canInterest) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canInterest &&
            (sent ? (
              <span className="chip border-emerald-400/40 bg-emerald-400/10 text-xs font-semibold text-emerald-300">✓ Interest sent</span>
            ) : (
              <button type="button" className="btn btn-color btn-sm" style={{ ['--btn' as string]: meta.color, color: '#0F1B2D' }} disabled={sending} onClick={interest}>
                {sending && <Spinner size={13} className="border-royal/30 border-t-royal" />}
                I’m interested
              </button>
            ))}
          {post.link && (
            <a href={post.link} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
              Apply / learn more
            </a>
          )}
        </div>
      )}

      {canManage && <InterestsSection post={post} />}

      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/8 pt-3 text-xs text-white/50">
        <span>Posted by <span className="text-white/75">{post.postedByName}</span></span>
        {isHouseId(post.postedByHouse) && <HouseBadge houseId={post.postedByHouse} size="xs" />}
        {deadlineDate && (
          <span className={`ml-auto font-semibold ${closed ? 'text-white/40' : 'text-gold-light'}`}>
            {closed ? 'Closed' : `Apply by ${formatDate(deadlineDate)}`}
          </span>
        )}
      </div>
    </article>
  );
}
