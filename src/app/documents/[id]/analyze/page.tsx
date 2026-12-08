import React, { Suspense } from 'react';
import DocumentAnalyzerClient from './DocumentAnalyzerClient';

export function generateStaticParams() {
  return [
    { id: 'doc-1' },
    { id: 'doc-2' },
    { id: 'doc-3' },
    { id: 'doc-4' },
    { id: 'doc-5' },
    { id: 'doc-6' }
  ];
}

interface PageProps {
  params: Promise<{ id: string }>;
}

async function DocumentAnalyzerContent({ params }: PageProps) {
  const { id } = await params;
  return <DocumentAnalyzerClient id={id} />;
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-[var(--gw-text-muted)]">กำลังโหลดเอกสาร...</div>}>
      <DocumentAnalyzerContent params={params} />
    </Suspense>
  );
}
