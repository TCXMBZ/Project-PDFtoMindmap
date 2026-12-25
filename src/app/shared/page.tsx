'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  GitFork,
  ArrowRight,
  Clock,
  UserCheck,
  Search,
  Loader2,
  Eye,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/hooks/useAuth';
import {
  getSharedMindMapsForUser,
  type SharedMindMapItem,
} from '@/lib/firestore';

type AccessFilter = 'all' | 'edit' | 'view';

export default function SharedPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<SharedMindMapItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AccessFilter>('all');

  useEffect(() => {
    let active = true;
    async function loadShared() {
      if (authLoading) return;
      if (!user?.email) {
        if (active) {
          setItems([]);
          setIsLoading(false);
        }
        return;
      }

      setIsLoading(true);
      setErrorMsg('');
      try {
        const result = await getSharedMindMapsForUser(user.email);
        if (active) setItems(result);
      } catch (err) {
        console.error('[SharedPage] Failed to load shared mind maps:', err);
        if (active) {
          setErrorMsg(
            'ไม่สามารถโหลดรายการแผนผังที่แชร์ได้ กรุณาตรวจสอบ Firestore Rules และลองใหม่อีกครั้ง'
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadShared();
    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter = filter === 'all' || item.shareAccess === filter;
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.ownerName.toLowerCase().includes(q) ||
        item.ownerEmail.toLowerCase().includes(q) ||
        item.documentName.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [items, query, filter]);

  return (
    <AppLayout>
      <div className="space-y-6 pb-10">
        {/* Header Panel */}
        <div className="gw-panel gw-reveal rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="gw-badge inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full">
                <Users className="w-3.5 h-3.5" />
                Collaboration
              </span>
              <h1 className="text-2xl font-extrabold text-[var(--gw-text)] mt-2 tracking-tight">
                Shared with me
              </h1>
              <p className="text-sm text-[var(--gw-text-muted)] mt-1">
                แผนผังความคิดที่อาจารย์หรือเพื่อนร่วมทีมแชร์ให้กับ{' '}
                <strong className="text-[var(--gw-text)]">{user?.email || 'บัญชีของคุณ'}</strong>
              </p>
            </div>

            {/* Filter Segment */}
            <div
              className="gw-segment inline-flex items-center p-1 rounded-xl gap-1 self-start sm:self-center"
              role="tablist"
              aria-label="กรองตามสิทธิ์การเข้าถึง"
            >
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'edit', label: 'Editor' },
                  { id: 'view', label: 'Viewer' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      active
                        ? 'gw-segment-active'
                        : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Bar */}
          <div className="gw-search rounded-xl px-3.5 py-2.5 flex items-center gap-2.5">
            <Search className="w-4 h-4 text-[var(--gw-text-subtle)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อแผนผังความคิด, ชื่อผู้แชร์ หรืออีเมล..."
              className="w-full bg-transparent text-xs sm:text-sm text-[var(--gw-text)] placeholder:text-[var(--gw-text-subtle)] focus:outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-500">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Shared Items Grid */}
        {isLoading ? (
          <div className="gw-panel rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--gw-accent)]" />
            <p className="text-xs font-medium text-[var(--gw-text-muted)]">
              กำลังโหลดแผนผังที่แชร์ให้คุณ...
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="gw-panel gw-reveal rounded-2xl p-12 text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl gw-badge flex items-center justify-center mx-auto mb-2">
              <Users className="w-7 h-7" />
            </div>
            <p className="font-bold text-base text-[var(--gw-text)]">
              {items.length === 0
                ? 'ยังไม่มีแผนผังความคิดที่แชร์ให้คุณ'
                : 'ไม่พบรายการที่ตรงกับการค้นหา'}
            </p>
            <p className="text-xs text-[var(--gw-text-muted)] max-w-md mx-auto leading-relaxed">
              {items.length === 0
                ? 'เมื่อเพื่อนหรืออาจารย์กดปุ่ม Share ใน Mind Map Editor และเพิ่มอีเมลของคุณ แผนผังจะแสดงที่นี่โดยอัตโนมัติ'
                : 'ลองเปลี่ยนคำค้นหาหรือเลือกกรองสิทธิ์ทั้งหมด'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredItems.map((item) => {
              const isEditor = item.shareAccess === 'edit';
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => router.push(`/mindmaps/${item.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      router.push(`/mindmaps/${item.id}`);
                    }
                  }}
                  className="gw-panel gw-reveal rounded-2xl p-5 hover:-translate-y-0.5 hover:border-[var(--gw-accent)] transition cursor-pointer flex flex-col justify-between group focus-visible:outline-2 focus-visible:outline-[var(--gw-accent)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                      <span className="gw-badge inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold">
                        <GitFork className="w-3.5 h-3.5" />
                        {item.nodeCount} โหนด
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          isEditor
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                            : 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25'
                        }`}
                      >
                        {isEditor ? <Edit3 className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        {isEditor ? 'Editor' : 'Viewer'}
                      </span>
                    </div>

                    <h3 className="font-bold text-base text-[var(--gw-text)] group-hover:text-[var(--gw-accent)] transition-colors leading-snug line-clamp-2">
                      {item.title}
                    </h3>

                    <p className="text-xs text-[var(--gw-text-muted)] mt-1.5 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[var(--gw-positive)] shrink-0" />
                      <span className="truncate">
                        แชร์โดย:{' '}
                        <span className="font-medium text-[var(--gw-text)]">
                          {item.ownerName || item.ownerEmail || 'สมาชิก MindMap AI'}
                        </span>
                      </span>
                    </p>

                    <p className="text-[11px] text-[var(--gw-text-subtle)] mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      แก้ไขล่าสุด {item.lastModified}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-[var(--gw-border)] flex items-center justify-between text-xs font-semibold text-[var(--gw-accent)]">
                    <span>{isEditor ? 'เปิดแก้ไขร่วมกัน' : 'เปิดดูแผนผัง'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
