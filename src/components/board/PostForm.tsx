'use client';

import { useEffect, useRef, useState } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { POST_LIMITS, POST_TYPES, POST_TYPE_META, type PostType } from '../../lib/constants';
import { createPost, updatePost, uploadBoardImage, type PostInput } from '../../lib/boardActions';
import { rgba } from '../../lib/utils';
import type { AppUser, BoardPost } from '../../lib/types';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

function toDateInput(ts?: Timestamp | null): string {
  if (!ts) return '';
  const d = ts.toDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Create or edit an opportunity. Pass `post` to edit; omit to create. */
export function PostForm({ author, post, onClose }: { author: AppUser; post?: BoardPost; onClose: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<PostType>(post?.type ?? 'job');
  const [title, setTitle] = useState(post?.title ?? '');
  const [description, setDescription] = useState(post?.description ?? '');
  const [link, setLink] = useState(post?.link ?? '');
  const [deadline, setDeadline] = useState(toDateInput(post?.deadline));
  const [meetingDate, setMeetingDate] = useState(toDateInput(post?.meetingDate));
  const [location, setLocation] = useState(post?.location ?? '');
  // Image: `savedUrl/savedPath` is the already-uploaded image (on edit); `file` is a freshly
  // picked one not yet uploaded; `preview` is its local object URL. Clearing sets all to null/empty.
  const [savedUrl, setSavedUrl] = useState<string | null>(post?.imageUrl ?? null);
  const [savedPath, setSavedPath] = useState<string | null>(post?.imagePath ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Release the local preview object URL when it's replaced or the form unmounts.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const shownImage = preview ?? savedUrl;

  const pickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // allow re-picking the same file
    if (!f) return;
    if (!f.type.startsWith('image/')) { setError('Please choose an image file (JPG, PNG, or WebP).'); return; }
    if (f.size > 5 * 1024 * 1024) { setError('That image is larger than 5 MB. Please choose a smaller one.'); return; }
    setError(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const clearImage = () => {
    setFile(null);
    setPreview(null);
    setSavedUrl(null);
    setSavedPath(null);
  };

  const save = async () => {
    if (!title.trim() || !description.trim()) {
      setError('A title and a description are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let imageUrl = savedUrl;
      let imagePath = savedPath;
      if (file) {
        const up = await uploadBoardImage(author, file);
        imageUrl = up.url;
        imagePath = up.path;
      }
      const input: PostInput = {
        type,
        title,
        description,
        link,
        deadline: deadline ? new Date(`${deadline}T00:00:00`) : null,
        meetingDate: meetingDate ? new Date(`${meetingDate}T00:00:00`) : null,
        location,
        imageUrl,
        imagePath,
      };
      if (post) await updatePost(post.id, input, post.imagePath);
      else await createPost(author, input);
      toast(post ? 'Post updated.' : 'Posted to the board.', 'success');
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
        aria-labelledby="post-form-title"
        className="parchment max-h-[90vh] w-full max-w-md overflow-y-auto p-6 animate-pop-in scroll-thin"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="post-form-title" className="font-display text-xl font-bold text-parchment-ink">{post ? 'Edit opportunity' : 'Post an opportunity'}</h2>
        <p className="mt-1 text-sm text-parchment-ink/75">Share an opportunity with every CMII student.</p>
        <div className="my-3 h-px bg-gradient-to-r from-transparent via-gold-dark/60 to-transparent" />

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Type</p>
            <div className="flex flex-wrap gap-2">
              {POST_TYPES.map((t) => {
                const on = type === t;
                const meta = POST_TYPE_META[t];
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className="chip flex-1 whitespace-nowrap text-sm font-heading font-semibold uppercase tracking-wider transition"
                    style={on ? { borderColor: meta.color, background: rgba(meta.color, 0.18), color: meta.color } : { borderColor: 'rgba(43,34,20,0.2)', color: 'rgba(43,34,20,0.55)' }}
                    aria-pressed={on}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="post-title">Title</label>
            <input id="post-title" className="input text-sm" value={title} maxLength={POST_LIMITS.title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Student videographer — CMII event" />
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="post-desc">Description</label>
            <textarea id="post-desc" className="input min-h-[96px] resize-y text-sm" value={description} maxLength={POST_LIMITS.description} onChange={(e) => setDescription(e.target.value)} placeholder="What it is, who it's for, and what you're looking for." />
            <p className="mt-1 text-right text-[11px] text-parchment-ink/50">{description.length}/{POST_LIMITS.description}</p>
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="post-link">Apply link <span className="text-parchment-ink/45">(optional)</span></label>
            <input id="post-link" type="url" className="input text-sm" value={link} maxLength={POST_LIMITS.link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="post-deadline">Deadline <span className="text-parchment-ink/45">(optional)</span></label>
            <input id="post-deadline" type="date" className="input text-sm" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="post-meeting">Meeting day <span className="text-parchment-ink/45">(optional)</span></label>
            <input id="post-meeting" type="date" className="input text-sm" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} />
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="post-location">Location <span className="text-parchment-ink/45">(optional)</span></label>
            <input id="post-location" className="input text-sm" value={location} maxLength={POST_LIMITS.location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. CMII 210, or a meeting link" />
          </div>

          <div>
            <p className="mb-1.5 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Image / flyer <span className="text-parchment-ink/45">(optional)</span></p>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickImage} />
            {shownImage ? (
              <div className="relative overflow-hidden rounded-lg border border-gold-dark/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shownImage} alt="Post image preview" className="max-h-56 w-full object-contain bg-black/5" />
                <div className="flex justify-end gap-2 border-t border-gold-dark/30 bg-black/5 p-2">
                  <button type="button" className="btn btn-ghost btn-sm text-parchment-ink/80" onClick={() => fileRef.current?.click()} disabled={busy}>Replace</button>
                  <button type="button" className="btn btn-ghost btn-sm text-red-700/90" onClick={clearImage} disabled={busy}>Remove</button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-gold-dark/50 py-6 text-sm font-heading font-semibold uppercase tracking-wider text-parchment-ink/60 transition hover:border-gold-dark hover:text-parchment-ink/85"
              >
                + Add an image
              </button>
            )}
            <p className="mt-1 text-[11px] text-parchment-ink/50">JPG, PNG, or WebP · up to 5 MB</p>
          </div>
        </div>

        {error && <p className="mt-3 rounded-md bg-red-700/10 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="font-heading text-xs font-bold uppercase tracking-[0.14em] text-parchment-ink/60 hover:text-parchment-ink" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-color" style={{ ['--btn' as string]: '#1A2940', color: '#fff' }} disabled={busy} onClick={save}>
            {busy && <Spinner size={14} className="border-white/30 border-t-white" />}
            {post ? 'Save changes' : 'Post'}
          </button>
        </div>
      </div>
    </div>
  );
}
