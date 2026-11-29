import type { Metadata } from 'next';
import { JoinScreen } from '../../components/auth/JoinScreen';

export const metadata: Metadata = { title: 'Join the House' };

/** Full-bleed account setup page (the QR code's destination), outside the (main) chrome. */
export default function JoinPage() {
  return <JoinScreen />;
}
