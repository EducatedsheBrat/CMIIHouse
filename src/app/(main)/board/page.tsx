import type { Metadata } from 'next';
import { ProtectedPage } from '../../../components/auth/ProtectedPage';
import { BoardPage } from '../../../components/board/BoardPage';

export const metadata: Metadata = { title: 'Opportunity Board' };

export default function Board() {
  return (
    <ProtectedPage>
      <BoardPage />
    </ProtectedPage>
  );
}
