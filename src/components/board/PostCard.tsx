'use client';

import { POST_TYPE_META, isHouseId } from '../../lib/constants';
import { rgba } from '../../lib/utils';
import type { BoardPost } from '../../lib/types';
import { HouseBadge } from '../shared/HouseBadge';

function formatDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function PostCard({ post, canManage, onEdit, onDelete }: { post: BoardPost; canManage: boolean; onEdit: () => void; onDelete: () => void }) {
  const meta = POST_TYPE_META[post.type] ?? POST_TYPE_META.job;
  const deadlineDate = post.deadline ? post.deadline.toDate() : null;
  // eslint-disable-next-line react-hooks/purity -- a deadline is "past" relative to the current moment
  const closed = !!deadlineDate && deadlineDate.getTime() < Date.now();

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

      {(post.link || post.contactEmail) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {post.link && (
            <a href={post.link} target="_blank" rel="noopener noreferrer" className="btn btn-color btn-sm" style={{ ['--btn' as string]: meta.color, color: '#0F1B2D' }}>
              Apply / learn more
            </a>
          )}
          {post.contactEmail && (
            <a href={`mailto:${post.contactEmail}`} className="btn btn-ghost btn-sm">✉ {post.contactEmail}</a>
          )}
        </div>
      )}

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
