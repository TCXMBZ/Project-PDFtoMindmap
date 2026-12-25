'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  GitFork,
  Plus,
  Search,
  Clock,
  ArrowRight,
  Trash2,
  FolderOpen,
  Loader2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import AppLayout from '@/components/layout/AppLayout';
import type { MindMapItem } from '@/types';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { useAuth } from '@/hooks/useAuth';
import {
  createBlankMindMap,
  deleteUserMindMap,
  getUserMindMaps,
} from '@/lib/firestore';

export default function MindMapsListPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [mindmaps, setMindmaps] = useState<MindMapItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (authLoading) return;
      if (!user) {
        if (active) {
          setMindmaps([]);
          setIsLoading(false);
        }
        return;
      }
      setIsLoading(true);
      setErrorMsg('');
      try {
        const items = await getUserMindMaps(user.uid);
        if (active) setMindmaps(items);
      } catch (err) {
        console.error('[MindMapsListPage] Failed to load mind maps:', err);
        if (active) setErrorMsg('ไม่สามารถโหลดรายการแผนผังความคิดได้ กรุณาลองใหม่อีกครั้ง');
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const filtered = mindmaps.filter(
    (m) =>
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.documentName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCreateBlank = async () => {
    if (!user || isCreating) return;
    setIsCreating(true);
    setErrorMsg('');
    try {
      const newId = await createBlankMindMap(user.uid, 'แผนผังความคิดใหม่', {
        displayName: user.displayName || undefined,
        email: user.email || undefined,
      });
      router.push(`/mindmaps/${newId}`);
    } catch (err) {
      console.error('[MindMapsListPage] Failed to create blank mind map:', err);
      setErrorMsg('ไม่สามารถสร้างแผนผังความคิดใหม่ได้ กรุณาลองใหม่อีกครั้ง');
      setIsCreating(false);
    }
  };

  const handleDelete = (id: string, title: string) => {
    setPendingDelete({ id, title });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const target = mindmaps.find((m) => m.id === pendingDelete.id);
    setMindmaps((prev) => prev.filter((m) => m.id !== pendingDelete.id));
    setPendingDelete(null);

    try {
      await deleteUserMindMap(target?.id || pendingDelete.id);
    } catch (err) {
      console.error('[MindMapsListPage] Failed to delete mind map:', err);
      setErrorMsg('ไม่สามารถลบแผนผังความคิดได้ กรุณาลองใหม่อีกครั้ง');
      if (target) {
        setMindmaps((prev) => [target, ...prev]);
      }
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="gw-panel gw-reveal flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl">
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--gw-text)] tracking-tight">
              My Mind Maps
            </h1>
            <p className="text-sm text-[var(--gw-text-muted)] mt-1">
              แผนผังความคิดทั้งหมดที่คุณสร้างหรือ AI สร้างขึ้นอัตโนมัติจากเอกสาร (Cloud Firestore)
            </p>
          </div>

          <button
            type="button"
            onClick={handleCreateBlank}
            disabled={isCreating || !user}
            className="gw-button-primary px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm self-start sm:self-auto cursor-pointer disabled:opacity-60"
          >
            {isCreating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                กำลังสร้าง...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                New Mind Map
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs font-medium text-rose-500">
            {errorMsg}
          </div>
        )}

        {/* Search */}
        <div className="gw-panel gw-reveal p-4 rounded-2xl flex items-center justify-between gap-4">
          <div className="gw-search relative flex-1 rounded-xl">
            <Search className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="ค้นหา Mind Map ตามชื่อหรือเอกสารอ้างอิง..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-4 text-xs md:text-sm bg-transparent focus:outline-none text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)]"
            />
          </div>
          <span className="text-xs text-[var(--gw-text-muted)] hidden sm:inline">
            แสดง {filtered.length} จาก {mindmaps.length} รายการ
          </span>
        </div>

        {/* Loading / Empty / Cards Grid */}
        {isLoading ? (
          <div className="gw-panel rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--gw-accent)]" />
            <p className="text-xs font-medium text-[var(--gw-text-muted)]">
              กำลังโหลดแผนผังความคิดของคุณ...
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="gw-panel gw-reveal rounded-2xl p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl gw-badge flex items-center justify-center mx-auto">
              <GitFork className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[var(--gw-text)]">
                {mindmaps.length === 0 ? 'ยังไม่มีแผนผังความคิด' : 'ไม่พบแผนผังที่ค้นหา'}
              </h3>
              <p className="text-xs text-[var(--gw-text-muted)] mt-1">
                {mindmaps.length === 0
                  ? 'สร้างแผนผังเปล่าใหม่ หรืออัปโหลดเอกสารเพื่อให้ Gemini AI สรุปและสร้างให้อัตโนมัติ'
                  : 'ลองเปลี่ยนคำค้นหา หรือสร้าง Mind Map ใหม่'}
              </p>
            </div>
            {mindmaps.length === 0 && (
              <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
                <Link
                  href="/documents/upload"
                  className="gw-button px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4 text-[var(--gw-accent)]" />
                  อัปโหลดเอกสารให้ AI สร้าง
                </Link>
                <button
                  type="button"
                  onClick={handleCreateBlank}
                  disabled={isCreating || !user}
                  className="gw-button-primary px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  สร้าง Mind Map เปล่า
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="gw-panel gw-reveal rounded-2xl p-5 hover:border-[var(--gw-accent)] transition flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="gw-badge inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold">
                      <GitFork className="w-3.5 h-3.5" />
                      {item.nodeCount} โหนด
                    </span>
                    <span className="text-[11px] text-[var(--gw-text-muted)] flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.lastModified}
                    </span>
                  </div>

                  <h3 className="font-bold text-base text-[var(--gw-text)] group-hover:text-[var(--gw-accent)] transition-colors line-clamp-2">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--gw-text-muted)] mt-1 flex items-center gap-1 truncate">
                    <FolderOpen className="w-3.5 h-3.5 text-[var(--gw-text-muted)] shrink-0" />
                    {item.documentName || 'สร้างเองบนแคนวาส'}
                  </p>

                  {/* Node Preview Pills */}
                  {item.previewNodes.length > 0 && (
                    <div className="mt-4 pt-3 border-t gw-divider flex flex-wrap gap-1.5">
                      {item.previewNodes.map((n, i) => (
                        <span
                          key={i}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-lg border gw-divider text-[var(--gw-text-muted)] max-w-full truncate"
                          style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
                        >
                          • {n}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t gw-divider flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id, item.title)}
                    className="p-2 text-[var(--gw-text-muted)] hover:text-[var(--gw-danger)] rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="ลบแผนผัง"
                    aria-label={`ลบแผนผัง ${item.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => router.push(`/mindmaps/${item.id}`)}
                    className="gw-button-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    เปิดแก้ไข
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        mode="confirm"
        variant="danger"
        title="ยืนยันการลบแผนผังความคิด"
        message={
          pendingDelete
            ? `คุณต้องการลบแผนผังความคิด "${pendingDelete.title}" ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`
            : ''
        }
        confirmText="ลบแผนผัง"
      />
    </AppLayout>
  );
}
