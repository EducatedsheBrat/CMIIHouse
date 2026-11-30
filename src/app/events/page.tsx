import { redirect } from 'next/navigation';

/** Alias so both /events and /event reach the standalone Join-QR page. */
export default function EventsAlias() {
  redirect('/event');
}
