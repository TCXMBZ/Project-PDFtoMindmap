'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { BrainCircuit, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const PUBLIC_ROUTES = ['/login'];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

function AuthLoadingScreen({ message }: { message: string }) {
  return (
    <div className="gw-root min-h-screen flex items-center justify-center p-4">
      <div className="gw-glass rounded-3xl px-8 py-7 flex flex-col items-center gap-3 text-center max-w-xs w-full">
        <div className="w-12 h-12 rounded-2xl bg-[var(--gw-accent)] text-white flex items-center justify-center shadow-sm">
          <BrainCircuit className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--gw-text)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--gw-accent)]" />
          <span>{message}</span>
        </div>
        <p className="text-xs text-[var(--gw-text-muted)]">MindMap AI Workspace</p>
      </div>
    </div>
  );
}

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const onPublicRoute = isPublicRoute(pathname);

  useEffect(() => {
    if (loading) return;

    if (!user && !onPublicRoute) {
      router.replace('/login');
    } else if (user && onPublicRoute) {
      router.replace('/dashboard');
    }
  }, [loading, user, onPublicRoute, router]);

  if (loading) {
    return <AuthLoadingScreen message="กำลังตรวจสอบสถานะการเข้าสู่ระบบ..." />;
  }

  if (!user && !onPublicRoute) {
    return <AuthLoadingScreen message="กำลังพาคุณไปหน้าเข้าสู่ระบบ..." />;
  }

  if (user && onPublicRoute) {
    return <AuthLoadingScreen message="กำลังเข้าสู่พื้นที่ทำงาน..." />;
  }

  return <>{children}</>;
}
