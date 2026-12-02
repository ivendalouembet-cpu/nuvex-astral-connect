import { createFileRoute } from '@tanstack/react-router';
import { AuthGate } from '@/features/auth/AuthGate';
import { VouchersPage } from '@/features/vouchers/VouchersPage';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [{ title: 'Nuvex ASTRAL Connect — Tableau de bord' }],
  }),
  component: () => <AuthGate>{(session) => <VouchersPage session={session} />}</AuthGate>,
});
