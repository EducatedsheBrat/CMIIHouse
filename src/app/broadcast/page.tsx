import type { Metadata } from 'next';
import { ProtectedPage } from '../../components/auth/ProtectedPage';
import { BroadcastCeremony } from '../../components/ceremony/BroadcastCeremony';

export const metadata: Metadata = { title: 'Broadcast' };

export default function BroadcastPage() {
  return (
    <ProtectedPage allowedRoles={['faculty', 'admin', 'viewer']}>
      <BroadcastCeremony />
    </ProtectedPage>
  );
}
