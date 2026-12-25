'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  BookOpen,
  Tag,
  ListOrdered,
  ArrowRight,
  GitFork,
  MessageSquare,
  CheckCircle2,
  Layers,
  Copy,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { mockDocuments } from '@/data/mockDocuments';
import { useAuth } from '@/hooks/useAuth';
import { getDocumentById } from '@/lib/firestore';
import type { DocumentItem } from '@/types';

interface DocumentAnalyzerClientProps {
  id: string;
}

const CHARS_PER_PAGE = 2200;

export default function DocumentAnalyzerClient({ id }: DocumentAnalyzerClientProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [doc, setDoc] = useState<DocumentItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Viewer state
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [copiedKeyword, setCopiedKeyword] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadDocument() {
      if (authLoading) return;
      setIsLoading(true);
      setNotFound(false);

      // 1. Try Firestore first when user is signed in
      if (user) {
        try {
          const realDoc = await getDocumentById(id, user.uid);
          if (realDoc) {
            if (active) {
              setDoc(realDoc);
              setCurrentPage(1);
              setIsLoading(false);
            }
            return;
          }
        } catch (err) {
          console.warn('[DocumentAnalyzer] Firestore fetch error:', err);
        }
      }

      // 2. Fallback to mock document for demo IDs (doc-1 .. doc-6)
      const fallbackMock = mockDocuments.find((d) => d.id === id);
      if (fallbackMock) {
        if (active) {
          setDoc(fallbackMock);
          setCurrentPage(1);
          setIsLoading(false);
        }
        return;
      }

      if (active) {
        setDoc(null);
        setNotFound(true);
        setIsLoading(false);
      }
    }

    loadDocument();
    return () => {
      active = false;
    };
  }, [id, user, authLoading]);

  const pages = useMemo(() => {
    if (!doc?.extractedText) return [];
    const text = doc.extractedText;
    const chunks: string[] = [];
    for (let i = 0; i < text.length; i += CHARS_PER_PAGE) {
      chunks.push(text.slice(i, i + CHARS_PER_PAGE));
    }
    return chunks;
  }, [doc]);

  const totalPages = pages.length > 0 ? pages.length : doc?.pageCount || 1;

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKeyword(text);
    setTimeout(() => setCopiedKeyword(null), 1500);
  };

  const handleOpenMindMap = () => {
    if (doc?.mindmapId) {
      router.push(`/mindmaps/${doc.mindmapId}`);
      return;
    }
    router.push('/mindmaps');
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="gw-panel rounded-2xl p-16 text-center max-w-xl mx-auto my-12">
          <Loader2 className="w-8 h-8 text-[var(--gw-accent)] animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-[var(--gw-text)]">กำลังโหลดข้อมูลและผลวิเคราะห์เอกสาร...</p>
        </div>
      </AppLayout>
    );
  }

  if (notFound || !doc) {
    return (
      <AppLayout>
        <div className="gw-panel rounded-2xl p-12 text-center max-w-xl mx-auto my-12 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-[var(--gw-text)]">ไม่พบเอกสารนี้</h2>
          <p className="text-xs text-[var(--gw-text-muted)]">
            เอกสารอาจถูกลบไปแล้ว หรือคุณไม่มีสิทธิ์เข้าถึงเอกสารนี้
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              href="/documents"
              className="gw-button px-4 py-2 rounded-xl text-xs font-semibold"
            >
              กลับไปคลังเอกสาร
            </Link>
            <Link
              href="/documents/upload"
              className="gw-button-primary px-4 py-2 rounded-xl text-xs font-semibold"
            >
              อัปโหลดเอกสารใหม่
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6 pb-12">
        {/* Top bar header */}
        <div className="gw-panel gw-reveal flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/documents"
              className="gw-button p-2 rounded-xl text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] cursor-pointer shrink-0"
              title="ย้อนกลับไปคลังเอกสาร"
              aria-label="ย้อนกลับไปคลังเอกสาร"
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-500 border border-rose-500/20">
                  {doc.fileType}
                </span>
                <span className="text-xs text-[var(--gw-text-muted)]">
                  {doc.fileSize} • {doc.uploadDate}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-[var(--gw-text)] mt-0.5 truncate">
                {doc.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href={`/chat?docId=${encodeURIComponent(doc.id)}`}
              className="gw-button px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-[var(--gw-accent)]" />
              สนทนากับ AI
            </Link>

            <button
              type="button"
              onClick={handleOpenMindMap}
              className="gw-button-primary px-5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <GitFork className="w-4 h-4" />
              {doc.mindmapId ? 'เปิด Mind Map' : 'ไปยังคลัง Mind Maps'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 2-Column Split: Document Viewer (Left) & AI Analysis (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Document Preview (Col 1-7) */}
          <div className="lg:col-span-7 gw-panel gw-reveal rounded-2xl flex flex-col h-[420px] sm:h-[560px] lg:h-[750px] overflow-hidden">
            {/* Viewer Toolbar */}
            <div
              className="p-3 sm:p-3.5 border-b gw-divider flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[var(--gw-accent)]" />
                <span className="font-semibold text-[var(--gw-text)]">Document Preview</span>
              </div>

              {/* Page navigation controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="gw-button p-1 rounded-lg disabled:opacity-40 cursor-pointer"
                  aria-label="หน้าก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-medium text-[var(--gw-text-muted)]">
                  หน้า <span className="font-bold text-[var(--gw-text)]">{currentPage}</span> / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="gw-button p-1 rounded-lg disabled:opacity-40 cursor-pointer"
                  aria-label="หน้าถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Zoom controls */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.max(80, z - 10))}
                  className="gw-button p-1.5 rounded-lg cursor-pointer"
                  title="Zoom Out"
                  aria-label="ย่อขนาดเอกสาร"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-[var(--gw-text-muted)] w-10 text-center">
                  {zoomLevel}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.min(140, z + 10))}
                  className="gw-button p-1.5 rounded-lg cursor-pointer"
                  title="Zoom In"
                  aria-label="ขยายขนาดเอกสาร"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Document Render Area */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
              <div
                className="max-w-2xl mx-auto gw-glass p-6 sm:p-8 rounded-xl transition-transform duration-200 ease-out"
                style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
              >
                <div className="border-b gw-divider pb-4 mb-5">
                  <span className="text-[11px] font-bold text-[var(--gw-accent)] tracking-widest uppercase">
                    {doc.fileType.toUpperCase()} • {doc.fileSize}
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--gw-text)] mt-1 break-words">
                    {doc.name}
                  </h2>
                  <p className="text-xs text-[var(--gw-text-muted)] mt-1">
                    อัปโหลดเมื่อ {doc.uploadDate} • ทั้งหมด {doc.pageCount} หน้า
                  </p>
                </div>

                {pages.length > 0 ? (
                  <div className="text-xs sm:text-sm text-[var(--gw-text)] leading-relaxed whitespace-pre-wrap break-words">
                    {pages[currentPage - 1] || pages[0]}
                  </div>
                ) : (
                  <div className="space-y-4 text-xs sm:text-sm text-[var(--gw-text)] leading-relaxed">
                    <p>{doc.overview || 'ไม่มีข้อความตัวอย่างสำหรับเอกสารนี้'}</p>
                    {doc.summary && doc.summary.length > 0 && (
                      <ul className="list-disc list-inside space-y-1.5 text-[var(--gw-text-muted)]">
                        {doc.summary.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: AI Analysis Result (Col 8-12) */}
          <div className="lg:col-span-5 space-y-5">
            {/* AI Summary Card */}
            <div className="gw-panel gw-reveal rounded-2xl p-6 space-y-6">
              <div className="flex items-center justify-between border-b gw-divider pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl gw-badge flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-[var(--gw-text)]">AI Analysis Summary</h3>
                    <p className="text-[11px] text-[var(--gw-text-muted)]">
                      {doc.mindmapId ? 'วิเคราะห์โดย Gemini AI เรียบร้อยแล้ว' : 'ตัวอย่างผลการวิเคราะห์'}
                    </p>
                  </div>
                </div>

                <span className="gw-positive text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                  พร้อมใช้งาน
                </span>
              </div>

              {/* Document Overview */}
              <div>
                <h4 className="text-xs font-bold text-[var(--gw-text-muted)] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  ภาพรวมเอกสาร (Overview)
                </h4>
                <p
                  className="text-xs sm:text-sm text-[var(--gw-text)] p-3.5 rounded-xl border gw-divider leading-relaxed"
                  style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
                >
                  {doc.overview || 'ยังไม่มีภาพรวมเอกสาร'}
                </p>
              </div>

              {/* Main Topics */}
              {doc.topics && doc.topics.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-[var(--gw-text-muted)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    หัวข้อหลักที่ตรวจพบ (Main Topics)
                  </h4>
                  <div className="space-y-2">
                    {doc.topics.map((topic, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border gw-divider hover:border-[var(--gw-accent)]/50 transition-colors"
                        style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-md gw-badge font-bold text-[11px] flex items-center justify-center shrink-0">
                            {i + 1}
                          </span>
                          <span className="text-xs font-semibold text-[var(--gw-text)] truncate">{topic}</span>
                        </div>
                        <span className="text-[10px] text-[var(--gw-text-muted)] shrink-0">กิ่ง Mind Map</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Keywords */}
              {doc.keywords && doc.keywords.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-[var(--gw-text-muted)] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    คำสำคัญ (Keywords)
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {doc.keywords.map((kw, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleCopy(kw)}
                        className="gw-badge px-2.5 py-1 rounded-lg text-xs font-medium hover:bg-[var(--gw-accent)] hover:text-white transition-colors flex items-center gap-1 group cursor-pointer"
                        title="คลิกเพื่อคัดลอก"
                      >
                        #{kw}
                        {copiedKeyword === kw ? (
                          <Check className="w-3 h-3 text-[var(--gw-positive)] group-hover:text-white" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Summary Points */}
              {doc.summary && doc.summary.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-[var(--gw-text-muted)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <ListOrdered className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    ประเด็นสรุปสาระสำคัญ (Key Takeaways)
                  </h4>
                  <div className="space-y-2">
                    {doc.summary.map((item, i) => (
                      <div key={i} className="flex items-start gap-2.5 text-xs text-[var(--gw-text)] leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-[var(--gw-positive)] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Big CTA */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleOpenMindMap}
                  className="gw-button-primary w-full py-3.5 rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition flex items-center justify-center gap-2 group cursor-pointer"
                >
                  <GitFork className="w-4 h-4 group-hover:rotate-12 transition-transform" />
                  เปิดใน Mind Map Editor ทันที
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
