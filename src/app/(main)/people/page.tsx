import type { Metadata } from 'next';
import { ProtectedPage } from '../../../components/auth/ProtectedPage';
import { PeoplePage } from '../../../components/people/PeoplePage';

export const metadata: Metadata = { title: 'People' };

export default function People() {
  return (
    <ProtectedPage>
      <PeoplePage />
    </ProtectedPage>
  );
}
