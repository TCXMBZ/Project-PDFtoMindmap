'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Upload,
  MessageSquare,
  FileText,
  GitFork,
  Sparkles,
  Users,
  ArrowRight,
  HardDrive,
  Layers,
  Loader2,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import StatCard from '@/components/dashboard/StatCard';
import ActivityChart from '@/components/dashboard/ActivityChart';
import RecentDocumentsTable from '@/components/dashboard/RecentDocumentsTable';
import RecentMindMapsGrid from '@/components/dashboard/RecentMindMapsGrid';
import { useAuth } from '@/hooks/useAuth';
import {
  createBlankMindMap,
  getUserDocuments,
  getUserMindMaps,
  getSharedMindMapsForUser,
  deleteUserDocument,
} from '@/lib/firestore';
import type { DocumentItem, MindMapItem } from '@/types';

const STORAGE_LIMIT_MB = 500;

function parseFileSizeToBytes(sizeLabel: string): number {
  const match = sizeLabel.trim().match(/^([\d.]+)\s*(B|KB|MB|GB)$/i);
  if (!match) return 0;
  const value = parseFloat(match[1]);
  if (Number.isNaN(value)) return 0;
  const unit = match[2].toUpperCase();
  if (unit === 'B') return value;
  if (unit === 'KB') return value * 1024;
  if (unit === 'MB') return value * 1024 * 1024;
  if (unit === 'GB') return value * 1024 * 1024 * 1024;
  return 0;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [mindmaps, setMindmaps] = useState<MindMapItem[]>([]);
  const [sharedCount, setSharedCount] = useState(0);
  const [isCreatingMap, setIsCreatingMap] = useState(false);

  const displayName =
    user?.displayName?.trim() ||
    (user?.email ? user.email.split('@')[0] : 'ผู้ใช้งาน');
  const firstName = displayName.split(' ')[0];

  useEffect(() => {
    let active = true;
    async function loadDashboardData() {
      if (authLoading) return;
      if (!user) {
        if (active) {
          setDocuments([]);
          setMindmaps([]);
        }
        return;
      }
      try {
        const [docs, maps, shared] = await Promise.all([
          getUserDocuments(user.uid),
          getUserMindMaps(user.uid),
          user.email ? getSharedMindMapsForUser(user.email).catch(() => []) : Promise.resolve([]),
        ]);
        if (active) {
          setDocuments(docs);
          setMindmaps(maps);
          setSharedCount(shared.length);
        }
      } catch (err) {
        console.error('[DashboardPage] Failed to load Firestore data:', err);
      }
    }
    loadDashboardData();
    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const handleDeleteDocument = async (docId: string) => {
    const target = documents.find((d) => d.id === docId);
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    if (target?.mindmapId) {
      setMindmaps((prev) => prev.filter((m) => m.id !== target.mindmapId));
    }
    try {
      await deleteUserDocument(docId, target?.storagePath, target?.mindmapId);
    } catch (err) {
      console.error('[DashboardPage] Failed to delete document:', err);
      if (target) {
        setDocuments((prev) => [target, ...prev]);
      }
    }
  };

  const totalSummaries = documents.filter((d) => Boolean(d.overview)).length;
  const totalUsedBytes = documents.reduce((sum, d) => sum + parseFileSizeToBytes(d.fileSize), 0);
  const totalLimitBytes = STORAGE_LIMIT_MB * 1024 * 1024;
  const usedPercent = Math.min(100, Math.round((totalUsedBytes / totalLimitBytes) * 1000) / 10);

  const handleCreateNewMindMap = async () => {
    if (!user || isCreatingMap) {
      if (!user) router.push('/login');
      return;
    }
    setIsCreatingMap(true);
    try {
      const newId = await createBlankMindMap(user.uid, 'แผนผังความคิดใหม่', {
        displayName: user.displayName || undefined,
        email: user.email || undefined,
      });
      router.push(`/mindmaps/${newId}`);
    } catch (err) {
      console.error('[DashboardPage] Failed to create mind map:', err);
      setIsCreatingMap(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6 pb-8">
        {/* Top Header Row */}
        <div className="gw-panel gw-reveal rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="gw-badge inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                สวัสดีคุณ {firstName}
              </span>
              <span className="text-xs font-medium text-[var(--gw-text-subtle)]">
                Student Plan Free
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--gw-text)] mt-2 tracking-tight">
              Overview
            </h1>
            <p className="text-sm text-[var(--gw-text-muted)] mt-1">
              จัดการเอกสารและสร้าง Mind Map ด้วยพลังของ AI เพื่อการเรียนรู้ที่มีประสิทธิภาพ
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href="/documents/upload"
              className="cursor-pointer gw-button px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2"
            >
              <Upload className="w-4 h-4 text-[var(--gw-accent)]" />
              อัปโหลดเอกสาร
            </Link>
            <button
              type="button"
              onClick={handleCreateNewMindMap}
              disabled={isCreatingMap}
              className="cursor-pointer gw-button-primary px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-60"
            >
              {isCreatingMap ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Create New Mind Map
            </button>
          </div>
        </div>

        {/* Overview Asymmetric Grid (0.82fr 1.5fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[0.82fr_1.5fr] gap-5 items-stretch">
          {/* Left Hero Summary Panel */}
          <div className="gw-panel gw-reveal rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[var(--gw-accent-soft)] text-[var(--gw-accent)] border border-[var(--gw-border)] flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base text-[var(--gw-text)]">
                      Workspace Summary
                    </h2>
                    <p className="text-xs text-[var(--gw-text-muted)]">
                      ภาพรวมคลังความรู้ของคุณ
                    </p>
                  </div>
                </div>
                <span className="gw-positive px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                  Active
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl p-3 bg-[rgba(var(--gw-surface-rgb),0.48)] border border-[var(--gw-border)]">
                  <p className="text-[11px] text-[var(--gw-text-muted)]">เอกสาร</p>
                  <p className="text-lg font-bold text-[var(--gw-text)] mt-0.5">
                    {documents.length}
                  </p>
                </div>
                <div className="rounded-xl p-3 bg-[rgba(var(--gw-surface-rgb),0.48)] border border-[var(--gw-border)]">
                  <p className="text-[11px] text-[var(--gw-text-muted)]">Mind Maps</p>
                  <p className="text-lg font-bold text-[var(--gw-text)] mt-0.5">
                    {mindmaps.length}
                  </p>
                </div>
                <div className="rounded-xl p-3 bg-[rgba(var(--gw-surface-rgb),0.48)] border border-[var(--gw-border)]">
                  <p className="text-[11px] text-[var(--gw-text-muted)]">AI สรุป</p>
                  <p className="text-lg font-bold text-[var(--gw-text)] mt-0.5">{totalSummaries}</p>
                </div>
              </div>

              {/* Storage mini-card */}
              <div className="mt-4 rounded-xl p-3.5 bg-[rgba(var(--gw-surface-rgb),0.48)] border border-[var(--gw-border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--gw-text)] inline-flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    พื้นที่จัดเก็บ
                  </span>
                  <span className="text-[var(--gw-text-muted)]">
                    {formatBytes(totalUsedBytes)} / {STORAGE_LIMIT_MB} MB
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[rgba(var(--gw-surface-rgb),0.6)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--gw-accent)] transition-[width] duration-300"
                    style={{ width: `${usedPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Quick Workspace Links */}
            <div className="space-y-2 pt-2 border-t border-[var(--gw-border)]">
              <Link
                href="/documents"
                className="cursor-pointer flex items-center justify-between p-2.5 rounded-xl hover:bg-[rgba(var(--gw-surface-rgb),0.55)] transition-colors group"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--gw-text)]">
                  <FileText className="w-4 h-4 text-[var(--gw-accent)]" />
                  จัดการเอกสารทั้งหมด
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--gw-text-subtle)] group-hover:text-[var(--gw-accent)] group-hover:translate-x-0.5 transition" />
              </Link>
              <Link
                href="/mindmaps"
                className="cursor-pointer flex items-center justify-between p-2.5 rounded-xl hover:bg-[rgba(var(--gw-surface-rgb),0.55)] transition-colors group"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--gw-text)]">
                  <GitFork className="w-4 h-4 text-[var(--gw-accent)]" />
                  คลัง Mind Maps
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--gw-text-subtle)] group-hover:text-[var(--gw-accent)] group-hover:translate-x-0.5 transition" />
              </Link>
              <Link
                href="/chat"
                className="cursor-pointer flex items-center justify-between p-2.5 rounded-xl hover:bg-[rgba(var(--gw-surface-rgb),0.55)] transition-colors group"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--gw-text)]">
                  <MessageSquare className="w-4 h-4 text-[var(--gw-accent)]" />
                  ถาม AI จากเอกสาร
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--gw-text-subtle)] group-hover:text-[var(--gw-accent)] group-hover:translate-x-0.5 transition" />
              </Link>
            </div>
          </div>

          {/* Right Activity Chart Panel */}
          <div className="gw-reveal">
            <ActivityChart documents={documents} mindmaps={mindmaps} />
          </div>
        </div>

        {/* 4 Statistics Cards */}
        <div className="gw-reveal grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Documents"
            value={`${documents.length} ไฟล์`}
            change="ข้อมูลจาก Firestore"
            icon={FileText}
            iconBg="bg-sky-500/12"
            iconColor="text-sky-500"
          />
          <StatCard
            title="Total Mind Maps"
            value={`${mindmaps.length} แผนผัง`}
            change="สร้างด้วย Gemini AI"
            icon={GitFork}
            iconBg="bg-[var(--gw-accent-soft)]"
            iconColor="text-[var(--gw-accent)]"
          />
          <StatCard
            title="AI Summaries"
            value={`${totalSummaries} สรุป`}
            change="พร้อมเปิดดูทันที"
            icon={Sparkles}
            iconBg="bg-amber-500/12"
            iconColor="text-amber-500"
          />
          <StatCard
            title="Shared Mind Maps"
            value={`${sharedCount} แผนผัง`}
            change="ที่แชร์ให้คุณ"
            icon={Users}
            iconBg="bg-emerald-500/12"
            iconColor="text-emerald-500"
          />
        </div>

        {/* Lower Asymmetric Grid (1.3fr 1fr) */}
        <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_1fr] gap-5 items-stretch">
          <div className="gw-reveal h-full">
            <RecentDocumentsTable
              documents={documents}
              onDelete={handleDeleteDocument}
            />
          </div>
          <div className="gw-reveal h-full">
            <RecentMindMapsGrid mindmaps={mindmaps} compact />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
