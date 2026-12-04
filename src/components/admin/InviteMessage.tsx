'use client';

import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../shared/Toast';

/** The app doesn't send email — admins paste this into their own mail. */
export function inviteText(name: string, kind: 'student' | 'staff' = 'staff', sender = '') {
  const first = name.trim().split(/\s+/)[0] || 'there';
  const url = typeof window === 'undefined' ? '' : window.location.origin;
  if (kind === 'student') {
    return {
      subject: 'You’re on the CMII House Points rolls',
      body: `Hi ${first},\n\nYou’ve been added to CMII House Points, the points system for the Creative Media Industries Institute.\n\nTo set up your account:\n\n1. Go to ${url}/join (or scan the Join QR code at the ceremony)\n2. On the “I’m on the roster” tab, enter the email this message was sent to, and your Panther ID\n3. Choose a 6-digit PIN — you’ll sign in with your email and PIN from now on\n\nYou’ll start out in the lobby. At the sorting ceremony you’ll be placed in one of four houses: Lumina, Doron, Asé or Kaizen. After that, you’ll earn points for your house and can see the leaderboard and your own progress.\n\nIf it says your Panther ID doesn’t match, reply to this email and I’ll check your details.\n\n${sender}\n`,
    };
  }
  return {
    subject: 'Welcome to CMII House',
    body: `Hi ${first},\n\nWelcome to CMII House, the house points system for the Creative Media Industries Institute. Setting up takes about a minute:\n\n1. Go to ${url}/join (or scan the Join QR code)\n2. Tap “Create account”, then enter your name, your email (any email is fine), and a 6-digit PIN you choose\n3. That’s it — you’re in. You’ll sign in with your email and PIN from now on.\n\nThere’s no confirmation email to wait for. You’ll come in as a regular member at first — once you’ve signed up, just let me know and I’ll switch on your faculty access (awarding points, rosters, and the sorting ceremony).\n\nIf anything looks off, reply to this email and I’ll sort it out.\n\n${sender}\n`,
  };
}

export function InviteMessage({ name, email, kind = 'staff' }: { name: string; email: string; kind?: 'student' | 'staff' }) {
  const toast = useToast();
  const { profile } = useAuth();
  const [copied, setCopied] = useState(false);
  const { subject, body } = inviteText(name, kind, profile?.displayName);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Couldn’t copy — select the message and copy it by hand.', 'error');
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-gold/25 bg-royal/50 p-3 animate-fade-up">
      <p className="mb-1.5 font-heading text-[10px] font-bold uppercase tracking-[0.16em] text-gold-light">Invite {name.trim()}</p>
      <pre className="whitespace-pre-wrap text-xs text-white/65">{body}</pre>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn btn-gold btn-sm" onClick={copy}>
          {copied ? 'Copied ✓' : 'Copy invite'}
        </button>
        <a className="btn btn-ghost btn-sm" href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>
          Open in email
        </a>
      </div>
    </div>
  );
}
