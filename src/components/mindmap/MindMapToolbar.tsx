'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
  Share2,
  Save,
  Sparkles,
  Edit2,
  LayoutGrid,
  Shuffle,
  Sun,
  Moon,
  Eye,
} from 'lucide-react';
import { useGlass } from '@/components/layout/GlassContext';

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

interface MindMapToolbarProps {
  title: string;
  onTitleChange: (newTitle: string) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSave: () => void;
  saveStatus: SaveStatus;
  onOpenExport: () => void;
  onOpenShare: () => void;
  onAiGenerate: () => void;
  isAiGenerating: boolean;
  onAutoLayout?: () => void;
  onShuffleStyle?: () => void;
  activeThemeName?: string;
  readOnly?: boolean;
  canShare?: boolean;
}

export default function MindMapToolbar({
  title,
  onTitleChange,
  onZoomIn,
  onZoomOut,
  onFitView,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onSave,
  saveStatus,
  onOpenExport,
  onOpenShare,
  onAiGenerate,
  isAiGenerating,
  onAutoLayout,
  onShuffleStyle,
  activeThemeName,
  readOnly = false,
  canShare = true,
}: MindMapToolbarProps) {
  const { theme, toggleTheme } = useGlass();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [currentTitle, setCurrentTitle] = useState(title);

  const handleTitleSubmit = () => {
    setIsEditingTitle(false);
    if (currentTitle.trim()) {
      onTitleChange(currentTitle.trim());
    } else {
      setCurrentTitle(title);
    }
  };

  const renderSaveBadge = () => {
    if (saveStatus === 'saving') {
      return (
        <span className="gw-badge hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0">
          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
          กำลังบันทึก...
        </span>
      );
    }
    if (saveStatus === 'error') {
      return (
        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-rose-500/15 text-rose-500 border border-rose-500/30">
          <AlertCircle className="w-3 h-3 shrink-0" />
          บันทึกไม่สำเร็จ
        </span>
      );
    }
    if (saveStatus === 'dirty') {
      return (
        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          ยังไม่บันทึก
        </span>
      );
    }
    return (
      <span className="gw-positive hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        บันทึกแล้ว
      </span>
    );
  };

  return (
    <div className="gw-glass min-h-[56px] rounded-2xl px-3 sm:px-4 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 z-20 max-w-full">
      {/* Left: Back & Title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <Link
          href="/mindmaps"
          className="gw-button min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] p-2 rounded-xl text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] shrink-0 flex items-center justify-center gap-2 cursor-pointer"
          title="กลับไปหน้ารวม Mind Maps"
          aria-label="กลับไปหน้ารวม Mind Maps"
        >
          <ChevronLeft className="w-5 h-5" />
        </Link>

        <div className="flex items-center gap-2 min-w-0">
          {!readOnly && isEditingTitle ? (
            <input
              type="text"
              value={currentTitle}
              onChange={(e) => setCurrentTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={(e) => e.key === 'Enter' && handleTitleSubmit()}
              autoFocus
              className="gw-search min-h-[44px] sm:min-h-[36px] text-sm font-bold text-[var(--gw-text)] px-2.5 py-1 rounded-lg outline-none"
            />
          ) : readOnly ? (
            <span className="min-h-[44px] sm:min-h-[36px] flex items-center text-sm sm:text-base font-bold text-[var(--gw-text)] truncate max-w-[180px] sm:max-w-xs md:max-w-md">
              {title}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCurrentTitle(title);
                setIsEditingTitle(true);
              }}
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2 text-sm sm:text-base font-bold text-[var(--gw-text)] hover:text-[var(--gw-accent)] transition-colors truncate max-w-[180px] sm:max-w-xs md:max-w-md group cursor-pointer"
              title="คลิกเพื่อเปลี่ยนชื่อ"
            >
              <span className="truncate">{title}</span>
              <Edit2 className="w-3.5 h-3.5 text-[var(--gw-text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </button>
          )}

          {readOnly ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
              <Eye className="w-3 h-3 shrink-0" />
              โหมดดูอย่างเดียว
            </span>
          ) : (
            renderSaveBadge()
          )}
        </div>
      </div>

      {/* Center: Controls (Undo/Redo & Zoom) */}
      <div className="gw-segment flex items-center gap-1 p-1 rounded-xl">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="min-h-[44px] sm:min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] disabled:opacity-40 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          title="เลิกทำ (Undo)"
          aria-label="เลิกทำ"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className="min-h-[44px] sm:min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] disabled:opacity-40 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          title="ทำซ้ำ (Redo)"
          aria-label="ทำซ้ำ"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-[1px] h-4 bg-[var(--gw-border)] mx-1" />

        <button
          type="button"
          onClick={onZoomOut}
          className="min-h-[44px] sm:min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          title="ย่อมุมมอง (Zoom Out)"
          aria-label="ย่อมุมมอง"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          className="min-h-[44px] sm:min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          title="ขยายมุมมอง (Zoom In)"
          aria-label="ขยายมุมมอง"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onFitView}
          className="min-h-[44px] sm:min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          title="จัดพอดีหน้าจอ (Fit View)"
          aria-label="จัดพอดีหน้าจอ"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          className="gw-button min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] p-2 rounded-xl flex items-center justify-center text-[var(--gw-text)] cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {!readOnly && onAutoLayout && (
          <button
            type="button"
            onClick={onAutoLayout}
            className="gw-button min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 cursor-pointer"
            title="จัดเรียงผังอัตโนมัติ (ไม่ทับกัน)"
            aria-label="จัดเรียงผังอัตโนมัติ"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
            <span className="hidden sm:inline">จัดเรียง</span>
          </button>
        )}

        {!readOnly && onShuffleStyle && (
          <button
            type="button"
            onClick={onShuffleStyle}
            className="gw-button min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 cursor-pointer"
            title={
              activeThemeName
                ? `สุ่มรูปแบบ (ปัจจุบัน: ${activeThemeName})`
                : 'สุ่มรูปแบบสี รูปร่าง และการจัดเรียง'
            }
            aria-label="สุ่มรูปแบบ Mind Map"
          >
            <Shuffle className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
            <span className="hidden sm:inline">สุ่มรูปแบบ</span>
          </button>
        )}

        {/* AI Generate Mind Map button */}
        {!readOnly && (
          <button
            type="button"
            onClick={onAiGenerate}
            disabled={isAiGenerating}
            className="gw-button-primary flex min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold items-center gap-1.5 sm:gap-2 shadow-xs cursor-pointer disabled:opacity-60"
            title="จัดโครงสร้างอัตโนมัติด้วย AI"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{isAiGenerating ? 'กำลังวิเคราะห์...' : 'AI Generate'}</span>
            <span className="sm:hidden">{isAiGenerating ? '...' : 'AI'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="gw-button min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer"
          title="ส่งออก Mind Map"
        >
          <Download className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
          <span className="hidden sm:inline">Export</span>
        </button>

        {canShare && (
          <button
            type="button"
            onClick={onOpenShare}
            className="gw-button min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer"
            title="แชร์ลิงก์"
          >
            <Share2 className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
            <span className="hidden sm:inline">Share</span>
          </button>
        )}

        {!readOnly && (
          <button
            type="button"
            onClick={onSave}
            disabled={saveStatus === 'saving'}
            className="gw-button-primary min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
          >
            {saveStatus === 'saving' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>Save</span>
          </button>
        )}
      </div>
    </div>
  );
}
