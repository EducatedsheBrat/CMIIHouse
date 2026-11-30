'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BADGES, PROFILE_LIMITS, PROFILE_VISIBILITIES, type ProfileVisibility } from '../../lib/constants';
import { getContactCard, updateMyContact, updateMyProfile } from '../../lib/profileActions';
import { removeAvatar, uploadAvatar } from '../../lib/avatarActions';
import { rgba } from '../../lib/utils';
import type { AppUser } from '../../lib/types';
import { Avatar } from '../shared/Avatar';
import { TagInput } from '../shared/TagInput';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';

const SELF_BADGES = BADGES.filter((b) => b.grant === 'self');
const VIS_LABEL: Record<ProfileVisibility, string> = {
  den: 'My house only',
  house: 'My house only', // alias — reserved for future house/den split
  app: 'Everyone in CMII',
};

/** Student self-edit of bio, hardware/software skills, availability badges, and visibility. */
export function ProfileEditor({ user, onClose }: { user: AppUser; onClose: () => void }) {
  const toast = useToast();
  const [bio, setBio] = useState(user.bio ?? '');
  const [software, setSoftware] = useState<string[]>(user.skillsSoftware);
  const [hardware, setHardware] = useState<string[]>(user.skillsHardware);
  const [selfBadges, setSelfBadges] = useState<string[]>(user.selfBadges);
  const [visibility, setVisibility] = useState<ProfileVisibility>(user.profileVisibility === 'app' ? 'app' : 'den');
  // Contact shared with accepted connections. Prefilled from any existing card, else sensible defaults.
  const [shareEmail, setShareEmail] = useState(false);
  const [emailVal, setEmailVal] = useState(user.email);
  const [sharePhone, setSharePhone] = useState(false);
  const [phoneVal, setPhoneVal] = useState(user.phone ?? '');
  const [photoURL, setPhotoURL] = useState<string | null | undefined>(user.photoURL);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onPickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    setPhotoBusy(true);
    try {
      const url = await uploadAvatar(user.id, file);
      setPhotoURL(url);
      toast('Photo updated.', 'success');
    } catch (err) {
      toast((err as Error).message || 'Could not upload that photo.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const onRemovePhoto = async () => {
    setPhotoBusy(true);
    try {
      await removeAvatar(user.id);
      setPhotoURL(null);
      toast('Photo removed.', 'success');
    } catch {
      toast('Could not remove the photo.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  useEffect(() => {
    let live = true;
    getContactCard(user.id).then((card) => {
      if (!live || !card) return;
      if (card.email) {
        setShareEmail(true);
        setEmailVal(card.email);
      }
      if (card.phone) {
        setSharePhone(true);
        setPhoneVal(card.phone);
      }
    });
    return () => {
      live = false;
    };
  }, [user.id]);

  const toggleBadge = (id: string) =>
    setSelfBadges((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < PROFILE_LIMITS.selfBadges ? [...prev, id] : prev,
    );

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateMyProfile(user.id, {
        bio,
        skillsSoftware: software,
        skillsHardware: hardware,
        selfBadges,
        profileVisibility: visibility,
      });
      await updateMyContact(user.id, {
        email: shareEmail ? emailVal : '',
        phone: sharePhone ? phoneVal : '',
      });
      toast('Profile updated.', 'success');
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
        aria-labelledby="profile-editor-title"
        className="parchment max-h-[90vh] w-full max-w-md overflow-y-auto p-6 animate-pop-in scroll-thin"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="profile-editor-title" className="font-display text-xl font-bold">Edit your profile</h2>
        <p className="mt-1 text-sm text-parchment-ink/75">Share what you make and what you’re looking for.</p>
        <div className="my-3 h-px bg-gradient-to-r from-transparent via-gold-dark/60 to-transparent" />

        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={user.displayName} houseId={user.houseId} size={64} photoURL={photoURL} />
            <div className="flex flex-col gap-1.5">
              <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onPickPhoto} />
              <button
                type="button"
                className="btn btn-color btn-sm self-start"
                style={{ ['--btn' as string]: '#1A2940', color: '#fff' }}
                disabled={photoBusy}
                onClick={() => fileInput.current?.click()}
              >
                {photoBusy && <Spinner size={13} className="border-white/30 border-t-white" />}
                {photoURL ? 'Change photo' : 'Upload photo'}
              </button>
              {photoURL && (
                <button
                  type="button"
                  className="self-start font-heading text-[11px] font-bold uppercase tracking-[0.14em] text-parchment-ink/55 hover:text-parchment-ink disabled:opacity-50"
                  disabled={photoBusy}
                  onClick={onRemovePhoto}
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="profile-bio">About you</label>
            <textarea
              id="profile-bio"
              className="input min-h-[72px] resize-y text-sm"
              value={bio}
              maxLength={PROFILE_LIMITS.bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A sentence or two about your work and interests."
            />
            <p className="mt-1 text-right text-[11px] text-parchment-ink/50">{bio.length}/{PROFILE_LIMITS.bio}</p>
          </div>

          <div>
            <p className="mb-1.5 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Software skills</p>
            <TagInput tags={software} onChange={setSoftware} placeholder="Premiere, Unreal, Figma…" parchment />
          </div>

          <div>
            <p className="mb-1.5 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Hardware skills</p>
            <TagInput tags={hardware} onChange={setHardware} placeholder="Camera, lighting, 3D printing…" parchment />
          </div>

          <div>
            <p className="mb-2 font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Availability</p>
            <div className="flex flex-wrap gap-2">
              {SELF_BADGES.map((b) => {
                const on = selfBadges.includes(b.id);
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

          <div className="rounded-lg border border-gold-dark/30 bg-gold/5 p-3">
            <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70">Contact for connections</p>
            <p className="mt-1 text-[11px] leading-relaxed text-parchment-ink/55">Only housemates you’ve accepted as connections can see this. Leave unchecked to keep it private.</p>
            <div className="mt-3 space-y-3">
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-parchment-ink">
                  <input type="checkbox" className="h-4 w-4 accent-gold-dark" checked={shareEmail} onChange={(e) => setShareEmail(e.target.checked)} />
                  Share my email
                </label>
                {shareEmail && (
                  <input
                    type="email"
                    className="input mt-1.5 text-sm"
                    value={emailVal}
                    maxLength={120}
                    onChange={(e) => setEmailVal(e.target.value)}
                    placeholder="you@example.com"
                    aria-label="Email to share"
                  />
                )}
              </div>
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-parchment-ink">
                  <input type="checkbox" className="h-4 w-4 accent-gold-dark" checked={sharePhone} onChange={(e) => setSharePhone(e.target.checked)} />
                  Share my phone
                </label>
                {sharePhone && (
                  <input
                    type="tel"
                    className="input mt-1.5 text-sm"
                    value={phoneVal}
                    maxLength={40}
                    onChange={(e) => setPhoneVal(e.target.value)}
                    placeholder="(555) 555-5555"
                    aria-label="Phone to share"
                  />
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-heading text-[11px] font-semibold uppercase tracking-[0.16em] text-parchment-ink/70" htmlFor="profile-visibility">Who can see this</label>
            <select
              id="profile-visibility"
              className="input text-sm"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}
            >
              {PROFILE_VISIBILITIES.filter((v) => v !== 'house').map((v) => (
                <option key={v} value={v}>{VIS_LABEL[v]}</option>
              ))}
            </select>
          </div>
        </div>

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
            disabled={busy}
            onClick={save}
          >
            {busy && <Spinner size={14} className="border-white/30 border-t-white" />}
            Save profile
          </button>
        </div>
      </div>
    </div>
  );
}
