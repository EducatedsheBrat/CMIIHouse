import type { Metadata } from 'next';
import { BroadcastDemo } from '../../../components/ceremony/BroadcastDemo';

export const metadata: Metadata = { title: 'Broadcast Demo' };

/** No-login rehearsal of the broadcast feed: sample students, nothing is saved. */
export default function BroadcastDemoPage() {
  return <BroadcastDemo />;
}
