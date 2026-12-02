'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { usePosts } from '../../hooks/usePosts';
import { deletePost } from '../../lib/boardActions';
import { firestoreErrorMessage } from '../../hooks/usePoints';
import { POST_TYPES, POST_TYPE_META, type PostType } from '../../lib/constants';
import { rgba } from '../../lib/utils';
import type { BoardPost } from '../../lib/types';
import { PageHeader } from '../shared/PageHeader';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { EmptyState, SkeletonRows } from '../shared/States';
import { useToast } from '../shared/Toast';
import { PostCard } from './PostCard';
import { PostForm } from './PostForm';

export function BoardPage() {
  const { profile, role } = useAuth();
  const { posts, loading } = usePosts();
  const toast = useToast();
  const [filter, setFilter] = useState<PostType | 'all'>('all');
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState<BoardPost | null>(null);
  const [deleting, setDeleting] = useState<BoardPost | null>(null);

  // Staff (faculty/admins) and den leaders may post; everyone else just reads the board.
  const canPost = role === 'admin' || role === 'faculty' || (role === 'student' && !!profile?.leader);

  const visible = useMemo(() => (filter === 'all' ? posts : posts.filter((p) => p.type === filter)), [posts, filter]);

  if (!profile) return null;

  return (
    <div>
      <PageHeader
        eyebrow="CMII"
        title="Opportunity Board"
        subtitle={`Jobs, projects, and gigs shared across CMII. ${canPost ? 'Post one for every student to see.' : 'Posted by CMII staff and house leaders.'}`}
        actions={canPost && (
          <button type="button" className="btn btn-color btn-sm" style={{ ['--btn' as string]: '#D4A843', color: '#1A2940' }} onClick={() => setComposing(true)}>
            + Post
          </button>
        )}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {(['all', ...POST_TYPES] as const).map((t) => {
          const on = filter === t;
          const label = t === 'all' ? 'All' : t === 'studyAbroad' ? 'Study Abroad' : `${POST_TYPE_META[t].label}s`;
          const color = t === 'all' ? '#D4A843' : POST_TYPE_META[t].color;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className="chip text-xs font-heading font-semibold uppercase tracking-wider transition"
              style={on ? { borderColor: color, background: rgba(color, 0.18), color } : { borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' }}
              aria-pressed={on}
            >
              {label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <SkeletonRows rows={4} height={120} />
      ) : visible.length === 0 ? (
        <EmptyState title={posts.length === 0 ? 'Nothing posted yet' : 'No posts of this type'}>
          {canPost && posts.length === 0 ? 'Be the first to post an opportunity.' : undefined}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {visible.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              canManage={role === 'admin' || post.postedBy === profile.id}
              onEdit={() => setEditing(post)}
              onDelete={() => setDeleting(post)}
            />
          ))}
        </div>
      )}

      {composing && <PostForm author={profile} onClose={() => setComposing(false)} />}
      {editing && <PostForm author={profile} post={editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={!!deleting}
        title="Delete this post?"
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deletePost(deleting);
            toast('Post deleted.', 'success');
          } catch (err) {
            toast(firestoreErrorMessage(err), 'error');
            throw err;
          }
        }}
        onClose={() => setDeleting(null)}
      >
        “{deleting?.title}” will be removed from the board for everyone.
      </ConfirmDialog>
    </div>
  );
}
