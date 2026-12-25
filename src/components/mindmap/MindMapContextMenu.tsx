'use client';

import React, { useEffect, useRef } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';

export interface ContextMenuState {
  type: 'node' | 'pane';
  x: number;
  y: number;
  nodeId?: string;
  flowPosition?: { x: number; y: number };
}

interface MindMapContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
  isRoot?: boolean;
  hasChildren?: boolean;
  isCollapsedBranch?: boolean;
  isExpanding?: boolean;
  onAddChild?: () => void;
  onExpandAi?: () => void;
  onAttachImage?: () => void;
  onDuplicateNode?: () => void;
  onToggleCollapse?: () => void;
  onDeleteNode?: () => void;
  onAddNodeAtPosition?: () => void;
  onAddImageNodeAtPosition?: () => void;
  onAutoLayout?: () => void;
  onShuffleStyle?: () => void;
  onFitView?: () => void;
}

export default function MindMapContextMenu({
  menu,
  onClose,
  isRoot = false,
  hasChildren = false,
  isCollapsedBranch = false,
  isExpanding = false,
  onAddChild,
  onExpandAi,
  onAttachImage,
  onDuplicateNode,
  onToggleCollapse,
  onDeleteNode,
  onAddNodeAtPosition,
  onAddImageNodeAtPosition,
  onAutoLayout,
  onShuffleStyle,
  onFitView,
}: MindMapContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const menuW = 224;
  const menuH = menu.type === 'node' ? 270 : 210;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.min(Math.max(8, menu.x), vw - menuW - 8);
  const top = Math.min(Math.max(8, menu.y), vh - menuH - 8);

  const run = (fn?: () => void) => {
    fn?.();
    onClose();
  };

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left, top }}
      className="gw-popover fixed z-[90] w-56 rounded-2xl p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100 space-y-0.5 text-xs"
    >
      {menu.type === 'node' ? (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => run(onAddChild)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <Plus className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
            เพิ่มโหนดลูก
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={isExpanding}
            onClick={() => run(onExpandAi)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-semibold disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            {isExpanding ? 'กำลังขยายกิ่ง...' : 'AI ขยายกิ่งย่อย'}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => run(onAttachImage)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <ImagePlus className="w-4 h-4 text-sky-500 shrink-0" />
            แนบรูปภาพ
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => run(onDuplicateNode)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <Copy className="w-4 h-4 text-[var(--gw-text-muted)] shrink-0" />
            ทำสำเนา (Ctrl+D)
          </button>

          {hasChildren && (
            <button
              type="button"
              role="menuitem"
              onClick={() => run(onToggleCollapse)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
            >
              {isCollapsedBranch ? (
                <ChevronRight className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
              )}
              {isCollapsedBranch ? 'กางกิ่งนี้' : 'พับกิ่งนี้'}
            </button>
          )}

          {!isRoot && (
            <>
              <div className="my-1 border-t gw-divider" />
              <button
                type="button"
                role="menuitem"
                onClick={() => run(onDeleteNode)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-rose-500 hover:bg-rose-500/12 cursor-pointer font-semibold"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                ลบโหนด
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => run(onAddNodeAtPosition)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <Plus className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
            เพิ่มโหนดใหม่ตรงนี้
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => run(onAddImageNodeAtPosition)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <ImagePlus className="w-4 h-4 text-sky-500 shrink-0" />
            เพิ่มโหนดรูปภาพ
          </button>

          <div className="my-1 border-t gw-divider" />

          <button
            type="button"
            role="menuitem"
            onClick={() => run(onAutoLayout)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <LayoutGrid className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
            จัดเรียงแผนผัง
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => run(onShuffleStyle)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <Shuffle className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
            สุ่มรูปแบบ
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => run(onFitView)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer font-medium"
          >
            <Maximize2 className="w-4 h-4 text-[var(--gw-text-muted)] shrink-0" />
            จัดพอดีหน้าจอ (Fit View)
          </button>
        </>
      )}
    </div>
  );
}
