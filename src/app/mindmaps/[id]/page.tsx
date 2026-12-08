import React, { Suspense } from 'react';
import MindMapEditorClient from './MindMapEditorClient';

export function generateStaticParams() {
  return [
    { id: 'mm-1' },
    { id: 'mm-2' },
    { id: 'mm-3' },
    { id: 'mm-4' }
  ];
}

interface PageProps {
  params: Promise<{ id: string }>;
}

async function MindMapEditorContent({ params }: PageProps) {
  const { id } = await params;
  return <MindMapEditorClient id={id} />;
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-[var(--gw-text-muted)]">กำลังโหลด Mind Map...</div>}>
      <MindMapEditorContent params={params} />
    </Suspense>
  );
}
