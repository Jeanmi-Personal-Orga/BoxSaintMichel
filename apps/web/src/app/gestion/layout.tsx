import type { ReactNode } from 'react';
import { SessionWatcher } from '@/lib/session';

export default function ManagementLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionWatcher />
      {children}
    </>
  );
}
