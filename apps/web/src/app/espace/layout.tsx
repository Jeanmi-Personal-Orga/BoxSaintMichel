import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { TenantFrame } from '@/components/tenant-space/tenant-frame';
import { SessionWatcher } from '@/lib/session';

export const metadata: Metadata = { title: 'Mon box · Loumybox' };

export default function TenantLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionWatcher />
      <TenantFrame>{children}</TenantFrame>
    </>
  );
}
