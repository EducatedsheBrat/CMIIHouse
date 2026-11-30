import type { Metadata } from 'next';
import { ProtectedPage } from '../../../components/auth/ProtectedPage';
import { MessagesPage } from '../../../components/messages/MessagesPage';

export const metadata: Metadata = { title: 'Messages' };

export default function Messages() {
  return (
    <ProtectedPage allowedRoles={['student']}>
      <MessagesPage />
    </ProtectedPage>
  );
}
