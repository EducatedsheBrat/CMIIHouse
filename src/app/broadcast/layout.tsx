import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Broadcast' };

/** Bare layout for the livestream feed: no header, no navigation, no padding. */
export default function BroadcastLayout({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 overflow-hidden bg-royal-night">{children}</div>;
}
