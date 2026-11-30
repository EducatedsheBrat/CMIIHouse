import type { Metadata } from 'next';
import { EventJoin } from '../../components/event/EventJoin';

export const metadata: Metadata = { title: 'Join the House — Sorting Ceremony' };

/** Standalone sign-up page for Demo Day / events: just the invitation and the Join QR. */
export default function EventPage() {
  return <EventJoin />;
}
