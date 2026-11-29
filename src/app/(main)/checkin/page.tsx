import type { Metadata } from 'next';
import { ProtectedPage } from '../../../components/auth/ProtectedPage';
import { CheckInView } from '../../../components/ceremony/CheckInView';

export const metadata: Metadata = { title: 'Ceremony Check-in' };

export default function CheckInPage() {
  return (
    <ProtectedPage allowedRoles={['faculty', 'admin']}>
      <CheckInView />
    </ProtectedPage>
  );
}
