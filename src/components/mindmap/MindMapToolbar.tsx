'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  PaintBucket,
  ImagePlus,
  Minimize2,
  RotateCcw,
  Check,
  Sun,
  Moon,
  Eye,
} from 'lucide-react';
import { useGlass } from '@/components/layout/GlassContext';
import {
  CANVAS_BG_PRESETS,
  CANVAS_PATTERN_OPTIONS,
  DEFAULT_CANVAS_BG_COLOR,
  DEFAULT_CANVAS_BG_PATTERN,
  isLightColor,
  type CanvasBgPattern,
} from '@/lib/mindmapStyles';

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
  canvasBgColor?: string;
  canvasBgPattern?: CanvasBgPattern;
  onCanvasBgColorChange?: (color: string) => void;
  onCanvasBgPatternChange?: (pattern: CanvasBgPattern) => void;
  onAddImage?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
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
  canvasBgColor = DEFAULT_CANVAS_BG_COLOR,
  canvasBgPattern = DEFAULT_CANVAS_BG_PATTERN,
  onCanvasBgColorChange,
  onCanvasBgPatternChange,
  onAddImage,
  isFullscreen = false,
  onToggleFullscreen,
  readOnly = false,
  canShare = true,
}: MindMapToolbarProps) {
  const { theme, toggleTheme } = useGlass();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [currentTitle, setCurrentTitle] = useState(title);
  const [bgPopoverOpen, setBgPopoverOpen] = useState(false);
  const bgPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!bgPopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (bgPopoverRef.current && !bgPopoverRef.current.contains(e.target as Node)) {
        setBgPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBgPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [bgPopoverOpen]);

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

        {/* Canvas Background Color & Pattern Popover */}
        {!readOnly && onCanvasBgColorChange && onCanvasBgPatternChange && (
          <div ref={bgPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setBgPopoverOpen((o) => !o)}
              className={`gw-button min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 cursor-pointer ${
                bgPopoverOpen ? 'ring-2 ring-[var(--gw-accent)]/40' : ''
              }`}
              title="ปรับพื้นหลัง Canvas (สีและลายตาราง)"
              aria-label="ปรับพื้นหลัง Canvas"
              aria-expanded={bgPopoverOpen}
            >
              <PaintBucket className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
              <span className="hidden sm:inline">พื้นหลัง</span>
              <span
                className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                style={{ backgroundColor: canvasBgColor }}
              />
            </button>

            {bgPopoverOpen && (
              <div className="gw-popover absolute right-0 top-full mt-2 w-72 rounded-2xl p-4 shadow-2xl z-50 space-y-3.5 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--gw-text)]">
                    พื้นหลังแคนวาส (Canvas Background)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onCanvasBgColorChange(DEFAULT_CANVAS_BG_COLOR);
                      onCanvasBgPatternChange(DEFAULT_CANVAS_BG_PATTERN);
                    }}
                    className="text-[11px] font-semibold text-[var(--gw-text-muted)] hover:text-[var(--gw-accent)] inline-flex items-center gap-1 cursor-pointer"
                    title="รีเซ็ตพื้นหลังเริ่มต้น"
                  >
                    <RotateCcw className="w-3 h-3" />
                    รีเซ็ต
                  </button>
                </div>

                {/* Color Presets + Custom Picker */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-[var(--gw-text-muted)] block">
                    สีพื้นหลัง
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {CANVAS_BG_PRESETS.map((preset) => {
                      const active =
                        canvasBgColor.toLowerCase() === preset.color.toLowerCase();
                      const light = isLightColor(preset.color);
                      return (
                        <button
                          key={preset.color}
                          type="button"
                          onClick={() => onCanvasBgColorChange(preset.color)}
                          title={preset.label}
                          aria-label={`เลือกสีพื้นหลัง ${preset.label}`}
                          className={`h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-transform hover:scale-105 ${
                            active
                              ? 'ring-2 ring-[var(--gw-accent)] ring-offset-1 border-slate-400'
                              : 'border-slate-300/80'
                          }`}
                          style={{ backgroundColor: preset.color }}
                        >
                          {active && (
                            <Check
                              className="w-3.5 h-3.5"
                              style={{ color: light ? '#0f172a' : '#ffffff' }}
                            />
                          )}
                        </button>
                      );
                    })}
                    <label
                      className="h-8 rounded-lg border border-dashed border-[var(--gw-border-strong)] flex items-center justify-center cursor-pointer relative overflow-hidden text-xs font-bold text-[var(--gw-text-muted)] hover:border-[var(--gw-accent)]"
                      title="เลือกสีเอง"
                    >
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(canvasBgColor) ? canvasBgColor : '#f8fafc'}
                        onChange={(e) => onCanvasBgColorChange(e.target.value)}
                        className="opacity-0 absolute inset-0 cursor-pointer"
                      />
                      +
                    </label>
                  </div>
                </div>

                {/* Pattern Picker */}
                <div className="space-y-1.5 pt-1 border-t gw-divider">
                  <label className="text-[11px] font-semibold text-[var(--gw-text-muted)] block pt-1">
                    ลายพื้นหลัง
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CANVAS_PATTERN_OPTIONS.map((opt) => {
                      const active = canvasBgPattern === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onCanvasBgPatternChange(opt.value)}
                          className={`min-h-[34px] rounded-xl text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                              : 'gw-button text-[var(--gw-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Add Image button */}
        {!readOnly && onAddImage && (
          <button
            type="button"
            onClick={onAddImage}
            className="gw-button min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            title="เพิ่มรูปภาพลงบน Canvas (หรือกด Ctrl+V วางรูป)"
            aria-label="เพิ่มรูปภาพ"
          >
            <ImagePlus className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden sm:inline">เพิ่มรูป</span>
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

        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="gw-button min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            title={isFullscreen ? 'ออกจากโหมดนำเสนอเต็มจอ (Esc)' : 'โหมดนำเสนอเต็มจอ'}
            aria-label={isFullscreen ? 'ออกจากโหมดเต็มจอ' : 'เปิดโหมดเต็มจอ'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
            )}
            <span className="hidden xl:inline">{isFullscreen ? 'ออกเต็มจอ' : 'เต็มจอ'}</span>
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
