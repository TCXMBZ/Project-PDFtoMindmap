'use client';

import React, { useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowRight,
  Bold,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitBranch,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import {
  BORDER_COLOR_PRESETS,
  BORDER_STYLE_OPTIONS,
  EDGE_COLOR_PRESETS,
  EDGE_PATTERN_OPTIONS,
  EDGE_SHAPE_OPTIONS,
  EDGE_THICKNESS_OPTIONS,
  FONT_SIZE_OPTIONS,
  NODE_COLOR_PRESETS,
  NODE_SHAPE_OPTIONS,
  TEXT_COLOR_PRESETS,
  detectEdgePattern,
  type EdgeShapeType,
  type NodeBorderStyle,
  type NodeFontWeight,
  type NodeShape,
} from '@/lib/mindmapStyles';

const MIN_WIDTH = 200;
const MAX_WIDTH = 420;
const DEFAULT_RIGHT_WIDTH = 304;
const COMPACT_WIDTH = 216;
const STANDARD_WIDTH = 304;
const NODE_EMOJIS = ['💡', '📌', '🎯', '📊', '⚙️', '✅', '🔥', '📚', '🚀', '🧠', '⭐', '🔍'] as const;

function clampWidth(value: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

interface MindMapRightPanelProps {
  selectedNode: Node | null;
  selectedNodes?: Node[];
  selectedEdge?: Edge | null;
  onUpdateNode: (id: string, updatedData: Record<string, unknown>) => void;
  onBulkUpdateNodes?: (updatedData: Record<string, unknown>) => void;
  onBulkDeleteNodes?: () => void;
  onClearSelection?: () => void;
  onDuplicateNode?: (id: string) => void;
  onDeleteNode?: (id: string) => void;
  onExpandNode?: (id: string) => void;
  onAttachImage?: (id: string) => void;
  expandingNodeId?: string | null;
  onUpdateEdge?: (id: string, updates: Partial<Edge> & { resetHandles?: boolean }) => void;
  onDeleteEdge?: (id: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  width?: number;
  onWidthChange?: (w: number) => void;
}

export default function MindMapRightPanel({
  selectedNode,
  selectedNodes = [],
  selectedEdge,
  onUpdateNode,
  onBulkUpdateNodes,
  onBulkDeleteNodes,
  onClearSelection,
  onDuplicateNode,
  onDeleteNode,
  onExpandNode,
  onAttachImage,
  expandingNodeId = null,
  onUpdateEdge,
  onDeleteEdge,
  isCollapsed,
  onToggleCollapse,
  width,
  onWidthChange,
}: MindMapRightPanelProps) {
  const isMultiSelect = selectedNodes.length > 1;
  const activeStyleNode = isMultiSelect ? selectedNodes[0] : selectedNode;
  const nodeData = (activeStyleNode?.data ?? {}) as Record<string, unknown>;
  const [label, setLabel] = useState((nodeData.label as string) || '');
  const [description, setDescription] = useState((nodeData.description as string) || '');
  const [edgeLabelDraft, setEdgeLabelDraft] = useState(
    typeof selectedEdge?.label === 'string' ? selectedEdge.label : ''
  );
  const [imageUrlDraft, setImageUrlDraft] = useState(
    typeof nodeData.imageUrl === 'string' && !nodeData.imageUrl.startsWith('data:')
      ? nodeData.imageUrl
      : ''
  );
  const [savedSuccess, setSavedSuccess] = useState(false);

  const [internalWidth, setInternalWidth] = useState(() =>
    clampWidth(width ?? DEFAULT_RIGHT_WIDTH)
  );
  const [isResizing, setIsResizing] = useState(false);
  const dragStateRef = useRef<{
    startX: number;
    startWidth: number;
    pointerId: number;
  } | null>(null);

  const currentWidth = clampWidth(
    onWidthChange && width !== undefined ? width : internalWidth
  );
  const isCompact = currentWidth <= 240;

  const updateWidth = (next: number) => {
    const clamped = clampWidth(next);
    if (onWidthChange) onWidthChange(clamped);
    if (!onWidthChange || width === undefined) setInternalWidth(clamped);
  };

  const handleToggleWidthPreset = () => {
    updateWidth(isCompact ? STANDARD_WIDTH : COMPACT_WIDTH);
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startWidth: currentWidth,
      pointerId: e.pointerId,
    };
    setIsResizing(true);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    const delta = dragStateRef.current.startX - e.clientX;
    updateWidth(dragStateRef.current.startWidth + delta);
  };

  const handleResizePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
    setIsResizing(false);
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      updateWidth(currentWidth + 16);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      updateWidth(currentWidth - 16);
    }
  };

  const handleApplyNodeText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode) return;
    onUpdateNode(selectedNode.id, {
      label: label.trim() || 'หัวข้อใหม่',
      description,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 1500);
  };

  // Current live node properties (always synced with Floating Toolbar!)
  const currentLevel = String(nodeData.level || 'subtopic');
  const currentColor =
    (nodeData.color as string) || (currentLevel === 'root' ? '#0f766e' : '#ffffff');
  const currentTextColor = (nodeData.textColor as string) || 'auto';
  const currentBorderColor = (nodeData.borderColor as string) || '#e2e8f0';
  const currentBorderStyle: NodeBorderStyle =
    nodeData.borderStyle === 'dashed' || nodeData.borderStyle === 'none'
      ? nodeData.borderStyle
      : 'solid';
  const currentShape: NodeShape =
    nodeData.shape === 'pill' ||
    nodeData.shape === 'rectangle' ||
    nodeData.shape === 'card' ||
    nodeData.shape === 'soft' ||
    nodeData.shape === 'rounded'
      ? nodeData.shape
      : currentLevel === 'branch'
        ? 'card'
        : 'rounded';
  const currentFontSize = (nodeData.fontSize as string) || (currentLevel === 'root' ? '16px' : currentLevel === 'branch' ? '14px' : '12px');
  const currentFontWeight: NodeFontWeight =
    nodeData.fontWeight === 'normal' ? 'normal' : 'bold';

  // Current live edge properties
  const currentEdgeType: EdgeShapeType =
    selectedEdge?.type === 'smoothstep' ||
    selectedEdge?.type === 'straight' ||
    selectedEdge?.type === 'step'
      ? selectedEdge.type
      : 'default';
  const currentEdgePattern = detectEdgePattern(selectedEdge?.style?.strokeDasharray);
  const currentEdgeWidth = Number(selectedEdge?.style?.strokeWidth ?? 1.75);
  const currentEdgeColor =
    typeof selectedEdge?.style?.stroke === 'string' &&
    !selectedEdge.style.stroke.includes('--gw-')
      ? selectedEdge.style.stroke
      : '#64748b';
  const currentHasArrow = Boolean(
    selectedEdge?.markerEnd &&
      typeof selectedEdge.markerEnd === 'object' &&
      (selectedEdge.markerEnd as { type?: string }).type === MarkerType.ArrowClosed
  );
  const currentIsAnimated = Boolean(selectedEdge?.animated);
  const currentIsManual = Boolean(
    (selectedEdge?.data as Record<string, unknown> | undefined)?.manualHandles === true
  );

  const handleApplyEdgeLabel = (nextLabel: string) => {
    if (!selectedEdge) return;
    const trimmed = nextLabel.trim();
    onUpdateEdge?.(selectedEdge.id, {
      label: trimmed || undefined,
      labelStyle: trimmed
        ? { fill: '#0f172a', fontWeight: 600, fontSize: 11 }
        : undefined,
      labelBgStyle: trimmed
        ? { fill: '#ffffff', fillOpacity: 0.95 }
        : undefined,
    });
  };

  return (
    <div
      style={{ '--panel-width': `${currentWidth}px` } as React.CSSProperties}
      className={`gw-panel rounded-2xl relative z-10 flex flex-col h-full ${
        isResizing
          ? 'transition-none'
          : 'transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
      } ${isCollapsed ? 'w-12' : 'w-full md:w-[var(--panel-width)]'}`}
    >
      {/* Toggle Button */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="gw-glass absolute right-2 top-3 md:-left-3 md:right-auto md:top-5 z-30 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 md:w-7 md:h-7 rounded-full flex items-center justify-center text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] cursor-pointer"
        title={isCollapsed ? 'ขยายแผงตั้งค่า' : 'ย่อแผงตั้งค่า'}
        aria-label={isCollapsed ? 'ขยายแผงตั้งค่า' : 'ย่อแผงตั้งค่า'}
      >
        {isCollapsed ? (
          <ChevronLeft className="w-4 h-4 md:w-3.5 md:h-3.5" />
        ) : (
          <ChevronRight className="w-4 h-4 md:w-3.5 md:h-3.5" />
        )}
      </button>

      {/* Desktop Inner-Edge Resize Handle */}
      {!isCollapsed && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="ปรับความกว้างแผงตั้งค่า"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          aria-valuenow={currentWidth}
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerEnd}
          onPointerCancel={handleResizePointerEnd}
          onKeyDown={handleResizeKeyDown}
          className="hidden md:flex items-center justify-center absolute top-14 bottom-4 -left-1.5 w-3 z-20 cursor-col-resize touch-none select-none group/resize focus:outline-none"
        >
          <div
            className={`w-1 h-10 rounded-full transition ${
              isResizing
                ? 'bg-[var(--gw-accent)] opacity-100 scale-y-110'
                : 'bg-[var(--gw-border-strong)] opacity-0 group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100'
            }`}
          />
        </div>
      )}

      {isCollapsed ? (
        <div className="flex flex-col items-center py-5 gap-2">
          <button
            type="button"
            onClick={() => onToggleCollapse()}
            className="w-10 h-10 rounded-lg text-[var(--gw-text-muted)] hover:bg-[var(--gw-accent-soft)] flex items-center justify-center cursor-pointer"
            title="ตั้งค่าโหนด/เส้นโยง"
            aria-label="ตั้งค่าโหนดหรือเส้นโยง"
          >
            {selectedEdge ? <GitBranch className="w-4 h-4" /> : <Sliders className="w-4 h-4" />}
          </button>
        </div>
      ) : (
        <div className="flex flex-col h-full overflow-hidden p-4 space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-3 pr-11 md:pr-0 md:pl-2 border-b gw-divider">
            <div className="flex items-center gap-2 min-w-0">
              {selectedEdge ? (
                <GitBranch className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
              ) : (
                <Sliders className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
              )}
              <h3 className="font-bold text-xs text-[var(--gw-text)] uppercase tracking-wider truncate">
                {isMultiSelect
                  ? `แก้ไขพร้อมกัน (${selectedNodes.length} โหนด)`
                  : selectedEdge
                    ? 'Edge Style'
                    : 'Node Style'}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!selectedEdge && !isMultiSelect && selectedNode && (
                <span className="gw-badge text-[10px] font-semibold px-2 py-0.5 rounded-md">
                  {currentLevel}
                </span>
              )}
              {isMultiSelect && (
                <span className="gw-badge text-[10px] font-semibold px-2 py-0.5 rounded-md">
                  Bulk
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleWidthPreset}
                className="hidden md:inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] transition-colors cursor-pointer"
                title={isCompact ? `ขยายแผง (${STANDARD_WIDTH}px)` : `ย่อแผง (${COMPACT_WIDTH}px)`}
                aria-label="สลับความกว้างแผงตั้งค่า"
              >
                {isCompact ? (
                  <Maximize2 className="w-3.5 h-3.5" />
                ) : (
                  <Minimize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {isMultiSelect ? (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div
                className="p-3 rounded-xl border gw-divider text-xs text-[var(--gw-text-muted)] leading-relaxed"
                style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
              >
                <p className="font-bold text-[var(--gw-text)]">
                  เลือกอยู่ {selectedNodes.length} โหนด
                </p>
                <p className="text-[11px] mt-0.5">
                  ทุกค่าที่ปรับด้านล่างจะถูกนำไปใช้กับทุกโหนดที่เลือกพร้อมกัน (กด Ctrl+Z ย้อนกลับได้)
                </p>
              </div>

              {/* Bulk Shape Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <Square className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  รูปร่างกล่อง
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {NODE_SHAPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onBulkUpdateNodes?.({ shape: opt.value })}
                      className="gw-button min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer hover:bg-[var(--gw-accent)] hover:text-white transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bulk Background Color */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  สีพื้นหลัง
                </label>
                <div className="grid grid-cols-6 gap-1.5">
                  {NODE_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onBulkUpdateNodes?.({ color: c })}
                      aria-label={`เปลี่ยนสีพื้นหลังทั้งหมดเป็น ${c}`}
                      className="h-7 rounded-lg border border-slate-300/60 transition-transform flex items-center justify-center cursor-pointer hover:scale-105"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <label
                    className="h-7 rounded-lg border border-dashed border-[var(--gw-border-strong)] flex items-center justify-center cursor-pointer relative overflow-hidden text-xs font-bold text-[var(--gw-text-muted)]"
                    title="เลือกสีพื้นหลังเอง"
                  >
                    <input
                      type="color"
                      defaultValue="#0f766e"
                      onChange={(e) => onBulkUpdateNodes?.({ color: e.target.value })}
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                    +
                  </label>
                </div>
              </div>

              {/* Bulk Text Color */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)]">สีตัวอักษร</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {TEXT_COLOR_PRESETS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onBulkUpdateNodes?.({ textColor: opt.value })}
                      className="gw-button px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer hover:bg-[var(--gw-accent)] hover:text-white transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                  <label
                    className="w-7 h-7 rounded-lg border border-dashed border-[var(--gw-border-strong)] flex items-center justify-center cursor-pointer relative overflow-hidden text-xs font-bold text-[var(--gw-text-muted)]"
                    title="เลือกสีตัวอักษรเอง"
                  >
                    <input
                      type="color"
                      defaultValue="#0f172a"
                      onChange={(e) => onBulkUpdateNodes?.({ textColor: e.target.value })}
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                    +
                  </label>
                </div>
              </div>

              {/* Bulk Border Style & Color */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)]">เส้นขอบกล่อง</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {BORDER_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onBulkUpdateNodes?.({ borderStyle: opt.value })}
                      className="gw-button min-h-[34px] rounded-xl text-[11px] font-semibold cursor-pointer hover:bg-[var(--gw-accent)] hover:text-white transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-8 gap-1 pt-1">
                  {BORDER_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onBulkUpdateNodes?.({ borderColor: c })}
                      className="h-6 rounded-md border border-slate-300/60 cursor-pointer hover:scale-105 transition-transform"
                      style={{ backgroundColor: c }}
                      aria-label={`เลือกสีขอบ ${c}`}
                    />
                  ))}
                </div>
              </div>

              {/* Bulk Font Size & Weight */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  ขนาดและน้ำหนักตัวอักษร
                </label>
                <div className="grid grid-cols-6 gap-1">
                  {FONT_SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onBulkUpdateNodes?.({ fontSize: opt.value })}
                      className="gw-button min-h-[36px] rounded-lg text-[11px] font-semibold cursor-pointer hover:bg-[var(--gw-accent)] hover:text-white transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onBulkUpdateNodes?.({ fontWeight: 'bold' })}
                    className="gw-button min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Bold className="w-3.5 h-3.5" />
                    ตัวหนา
                  </button>
                  <button
                    type="button"
                    onClick={() => onBulkUpdateNodes?.({ fontWeight: 'normal' })}
                    className="gw-button min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    ตัวปกติ
                  </button>
                </div>
              </div>

              {/* Bulk Actions */}
              <div className="pt-2 border-t gw-divider space-y-2">
                <button
                  type="button"
                  onClick={onBulkDeleteNodes}
                  disabled={selectedNodes.filter((n) => n.id !== 'root').length === 0}
                  className="w-full min-h-[40px] py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" />
                  ลบโหนดที่เลือก ({selectedNodes.filter((n) => n.id !== 'root').length})
                </button>
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="gw-button w-full min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer"
                >
                  ยกเลิกการเลือก
                </button>
              </div>
            </div>
          ) : selectedEdge ? (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {/* Edge Label */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  ข้อความกำกับบนเส้น (Label)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={edgeLabelDraft}
                    onChange={(e) => setEdgeLabelDraft(e.target.value)}
                    onBlur={() => handleApplyEdgeLabel(edgeLabelDraft)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyEdgeLabel(edgeLabelDraft);
                      }
                    }}
                    placeholder='เช่น "ประกอบด้วย", "ส่งผลให้"'
                    className="gw-search flex-1 h-9 px-3 text-xs rounded-xl text-[var(--gw-text)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyEdgeLabel(edgeLabelDraft)}
                    className="gw-button-primary h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Edge Type */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  รูปแบบเส้นโยง
                </label>
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  {EDGE_SHAPE_OPTIONS.map((opt) => {
                    const active = currentEdgeType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdateEdge?.(selectedEdge.id, { type: opt.value })}
                        className={`min-h-[42px] rounded-xl px-2 py-1 text-center transition-colors cursor-pointer flex flex-col items-center justify-center ${
                          active
                            ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                            : 'gw-button text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)]'
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        <span
                          className={`text-[10px] ${
                            active ? 'text-white/80' : 'text-[var(--gw-text-muted)]'
                          }`}
                        >
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Line Pattern + Animated */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)]">ลวดลายเส้น</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {EDGE_PATTERN_OPTIONS.map((opt) => {
                    const active = currentEdgePattern === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdateEdge?.(selectedEdge.id, {
                            style: {
                              ...(selectedEdge.style || {}),
                              strokeDasharray: opt.dasharray,
                            },
                          })
                        }
                        className={`min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer ${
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
                <button
                  type="button"
                  onClick={() =>
                    onUpdateEdge?.(selectedEdge.id, { animated: !currentIsAnimated })
                  }
                  className={`w-full min-h-[38px] mt-1.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    currentIsAnimated
                      ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                      : 'gw-button text-[var(--gw-text)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {currentIsAnimated ? 'เปิดเส้นวิ่งแอนิเมชันแล้ว' : 'เปิดเส้นวิ่งแอนิเมชัน'}
                </button>
              </div>

              {/* Thickness */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)]">ความหนาเส้น</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {EDGE_THICKNESS_OPTIONS.map((opt) => {
                    const active = Math.abs(currentEdgeWidth - opt.value) < 0.4;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdateEdge?.(selectedEdge.id, {
                            style: {
                              ...(selectedEdge.style || {}),
                              strokeWidth: opt.value,
                            },
                          })
                        }
                        className={`min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer ${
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

              {/* Edge Color */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  สีเส้นเชื่อม
                </label>
                <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                  {EDGE_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        onUpdateEdge?.(selectedEdge.id, {
                          style: { ...(selectedEdge.style || {}), stroke: c },
                          ...(currentHasArrow
                            ? { markerEnd: { type: MarkerType.ArrowClosed, color: c } }
                            : {}),
                        })
                      }
                      aria-label={`เลือกสีเส้น ${c}`}
                      className={`h-8 rounded-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-105 ${
                        currentEdgeColor.toLowerCase() === c.toLowerCase()
                          ? 'ring-2 ring-offset-1 ring-[var(--gw-accent)]'
                          : ''
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {currentEdgeColor.toLowerCase() === c.toLowerCase() && (
                        <Check className="w-3.5 h-3.5 text-white" />
                      )}
                    </button>
                  ))}
                  <label
                    className="h-8 rounded-lg border border-dashed border-[var(--gw-border-strong)] flex items-center justify-center cursor-pointer relative overflow-hidden text-xs font-bold text-[var(--gw-text-muted)]"
                    title="เลือกสีเส้นเอง"
                  >
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(currentEdgeColor) ? currentEdgeColor : '#64748b'}
                      onChange={(e) =>
                        onUpdateEdge?.(selectedEdge.id, {
                          style: { ...(selectedEdge.style || {}), stroke: e.target.value },
                          ...(currentHasArrow
                            ? {
                                markerEnd: {
                                  type: MarkerType.ArrowClosed,
                                  color: e.target.value,
                                },
                              }
                            : {}),
                        })
                      }
                      className="opacity-0 absolute inset-0 cursor-pointer"
                    />
                    +
                  </label>
                </div>
              </div>

              {/* Arrow Marker */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  หัวลูกศรปลายเส้น
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge?.(selectedEdge.id, { markerEnd: undefined })
                    }
                    className={`min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${
                      !currentHasArrow
                        ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                        : 'gw-button text-[var(--gw-text)]'
                    }`}
                  >
                    ไม่มีลูกศร
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge?.(selectedEdge.id, {
                        markerEnd: {
                          type: MarkerType.ArrowClosed,
                          color: currentEdgeColor,
                        },
                      })
                    }
                    className={`min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${
                      currentHasArrow
                        ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                        : 'gw-button text-[var(--gw-text)]'
                    }`}
                  >
                    ลูกศรปลายเส้น
                  </button>
                </div>
              </div>

              {/* Auto handle routing info */}
              <div
                className="p-3 rounded-xl border gw-divider text-xs text-[var(--gw-text-muted)] space-y-2"
                style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
              >
                <p className="font-semibold text-[var(--gw-text)]">
                  ฝั่งจุดเชื่อม: {selectedEdge.sourceHandle || 'auto'} →{' '}
                  {selectedEdge.targetHandle || 'auto'}
                </p>
                <p className="text-[11px] leading-relaxed">
                  {currentIsManual
                    ? 'ล็อกฝั่งด้วยตนเองแล้ว (ลากปลายเส้นไปเสียบด้านอื่นได้)'
                    : 'คำนวณฝั่งที่ใกล้ที่สุดอัตโนมัติเมื่อย้ายโหนด'}
                </p>
                <button
                  type="button"
                  onClick={() => onUpdateEdge?.(selectedEdge.id, { resetHandles: true })}
                  className="gw-button w-full py-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  จัดฝั่งใกล้สุดอัตโนมัติ
                </button>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onDeleteEdge?.(selectedEdge.id)}
                  className="w-full min-h-[42px] py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  ลบเส้นโยง (Delete Edge)
                </button>
              </div>
            </div>
          ) : !selectedNode ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[var(--gw-text-muted)]">
              <div className="w-12 h-12 rounded-xl gw-glass flex items-center justify-center mb-3">
                <Sliders className="w-6 h-6 text-[var(--gw-text-muted)]" />
              </div>
              <p className="text-xs font-semibold text-[var(--gw-text)]">ยังไม่ได้เลือกโหนดหรือเส้นโยง</p>
              <p className="text-[11px] mt-1 text-[var(--gw-text-muted)] leading-relaxed">
                คลิกโหนดเพื่อแต่งสไตล์ ดับเบิลคลิกเพื่อแก้ข้อความ หรือคลิกเส้นโยงเพื่อปรับแต่งเส้น
              </p>
            </div>
          ) : (
            <form onSubmit={handleApplyNodeText} className="flex-1 overflow-y-auto space-y-4 pr-1">
              {/* Title Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  ชื่อหัวข้อโหนด
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="gw-search w-full h-10 px-3 text-xs rounded-xl text-[var(--gw-text)] font-medium focus:outline-none"
                  placeholder="ชื่อโหนด..."
                  required
                />
              </div>

              {/* Description Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                  <AlignLeft className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                  คำอธิบาย
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="gw-search w-full px-3 py-2 text-xs rounded-xl text-[var(--gw-text)] focus:outline-none resize-none"
                  placeholder="เพิ่มคำอธิบายสรุป..."
                />
                <button
                  type="submit"
                  className="gw-button-primary w-full h-9 rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savedSuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-white" />
                      อัปเดตข้อความแล้ว!
                    </>
                  ) : (
                    'บันทึกข้อความ'
                  )}
                </button>
              </div>

              <div className="border-t gw-divider pt-3 space-y-4">
                {/* AI Expand Node CTA */}
                {onExpandNode && (
                  <button
                    type="button"
                    disabled={expandingNodeId === selectedNode.id}
                    onClick={() => onExpandNode(selectedNode.id)}
                    className="w-full min-h-[40px] rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {expandingNodeId === selectedNode.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Gemini AI กำลังสร้างหัวข้อย่อย...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        AI ขยายกิ่งย่อย (3–4 ข้อ)
                      </>
                    )}
                  </button>
                )}

                {/* Emoji / Icon Picker */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--gw-text)]">
                      อิโมจิประจำโหนด
                    </label>
                    {Boolean(nodeData.emoji) && (
                      <button
                        type="button"
                        onClick={() => onUpdateNode(selectedNode.id, { emoji: '' })}
                        className="text-[10px] font-semibold text-[var(--gw-text-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        ล้าง
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {NODE_EMOJIS.map((em) => {
                      const active = nodeData.emoji === em;
                      return (
                        <button
                          key={em}
                          type="button"
                          onClick={() =>
                            onUpdateNode(selectedNode.id, { emoji: active ? '' : em })
                          }
                          className={`h-8 rounded-lg text-base flex items-center justify-center cursor-pointer transition ${
                            active
                              ? 'bg-[var(--gw-accent-soft)] ring-2 ring-[var(--gw-accent)]'
                              : 'gw-button hover:scale-105'
                          }`}
                          aria-label={`เลือกอิโมจิ ${em}`}
                        >
                          {em}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Image Attachment */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                    <ImagePlus className="w-3.5 h-3.5 text-sky-500" />
                    รูปภาพประกอบ
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAttachImage?.(selectedNode.id)}
                      className="gw-button flex-1 h-9 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-sky-500" />
                      อัปโหลดรูป
                    </button>
                    {Boolean(nodeData.imageUrl) && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateNode(selectedNode.id, { imageUrl: '', isImageNode: false });
                          setImageUrlDraft('');
                        }}
                        className="h-9 px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="ลบรูปภาพ"
                      >
                        <X className="w-3.5 h-3.5" />
                        ลบรูป
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={imageUrlDraft}
                      onChange={(e) => setImageUrlDraft(e.target.value)}
                      placeholder="หรือวางลิงก์รูปภาพ https://..."
                      className="gw-search flex-1 h-8 px-2.5 text-[11px] rounded-lg text-[var(--gw-text)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const url = imageUrlDraft.trim();
                        if (url) {
                          onUpdateNode(selectedNode.id, { imageUrl: url });
                        }
                      }}
                      className="gw-button-primary h-8 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      ใส่
                    </button>
                  </div>
                </div>

                {/* Shape Picker */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                    <Square className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    รูปร่างกล่อง
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {NODE_SHAPE_OPTIONS.map((opt) => {
                      const active = currentShape === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onUpdateNode(selectedNode.id, { shape: opt.value })}
                          className={`min-h-[38px] rounded-xl text-[11px] font-semibold cursor-pointer ${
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

                {/* Background Color (Live) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    สีพื้นหลัง
                  </label>
                  <div className="grid grid-cols-6 gap-1.5">
                    {NODE_COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateNode(selectedNode.id, { color: c })}
                        aria-label={`เลือกสีพื้นหลัง ${c}`}
                        className={`h-7 rounded-lg border border-slate-300/60 transition-transform flex items-center justify-center cursor-pointer hover:scale-105 ${
                          currentColor.toLowerCase() === c.toLowerCase()
                            ? 'ring-2 ring-offset-1 ring-[var(--gw-accent)]'
                            : ''
                        }`}
                        style={{ backgroundColor: c }}
                      >
                        {currentColor.toLowerCase() === c.toLowerCase() && (
                          <Check
                            className="w-3.5 h-3.5"
                            style={{
                              color: c.toLowerCase() === '#ffffff' || c.toLowerCase() === '#fef3c7'
                                ? '#0f172a'
                                : '#ffffff',
                            }}
                          />
                        )}
                      </button>
                    ))}
                    <label
                      className="h-7 rounded-lg border border-dashed border-[var(--gw-border-strong)] flex items-center justify-center cursor-pointer relative overflow-hidden text-xs font-bold text-[var(--gw-text-muted)]"
                      title="เลือกสีพื้นหลังเอง"
                    >
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(currentColor) ? currentColor : '#ffffff'}
                        onChange={(e) => onUpdateNode(selectedNode.id, { color: e.target.value })}
                        className="opacity-0 absolute inset-0 cursor-pointer"
                      />
                      +
                    </label>
                  </div>
                </div>

                {/* Text Color (Live) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text)]">สีตัวอักษร</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {TEXT_COLOR_PRESETS.map((opt) => {
                      const active = currentTextColor === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onUpdateNode(selectedNode.id, { textColor: opt.value })}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                              : 'gw-button text-[var(--gw-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                    <label
                      className="w-7 h-7 rounded-lg border border-dashed border-[var(--gw-border-strong)] flex items-center justify-center cursor-pointer relative overflow-hidden text-xs font-bold text-[var(--gw-text-muted)]"
                      title="เลือกสีตัวอักษรเอง"
                    >
                      <input
                        type="color"
                        value={
                          /^#[0-9a-f]{6}$/i.test(currentTextColor)
                            ? currentTextColor
                            : '#0f172a'
                        }
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, { textColor: e.target.value })
                        }
                        className="opacity-0 absolute inset-0 cursor-pointer"
                      />
                      +
                    </label>
                  </div>
                </div>

                {/* Border Style & Color (Live) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text)]">เส้นขอบกล่อง</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BORDER_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, { borderStyle: opt.value })
                        }
                        className={`min-h-[34px] rounded-xl text-[11px] font-semibold cursor-pointer ${
                          currentBorderStyle === opt.value
                            ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                            : 'gw-button text-[var(--gw-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-8 gap-1 pt-1">
                    {BORDER_COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, {
                            borderColor: c,
                            borderStyle:
                              currentBorderStyle === 'none' ? 'solid' : currentBorderStyle,
                          })
                        }
                        className={`h-6 rounded-md border border-slate-300/60 cursor-pointer ${
                          currentBorderColor.toLowerCase() === c.toLowerCase()
                            ? 'ring-2 ring-offset-1 ring-[var(--gw-accent)]'
                            : ''
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`เลือกสีขอบ ${c}`}
                      />
                    ))}
                  </div>
                </div>

                {/* Font Size + Bold */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                    ขนาดและน้ำหนักตัวอักษร
                  </label>
                  <div className="grid grid-cols-6 gap-1">
                    {FONT_SIZE_OPTIONS.map((opt) => {
                      const active = currentFontSize === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onUpdateNode(selectedNode.id, { fontSize: opt.value })
                          }
                          className={`min-h-[36px] rounded-lg text-[11px] font-semibold cursor-pointer ${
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
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateNode(selectedNode.id, {
                        fontWeight: currentFontWeight === 'bold' ? 'normal' : 'bold',
                      })
                    }
                    className={`w-full min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      currentFontWeight === 'bold'
                        ? 'bg-[var(--gw-accent)] text-white shadow-xs'
                        : 'gw-button text-[var(--gw-text)]'
                    }`}
                  >
                    <Bold className="w-3.5 h-3.5" />
                    {currentFontWeight === 'bold' ? 'ตัวหนา (Bold เปิดอยู่)' : 'ตัวปกติ (Normal)'}
                  </button>
                </div>

                {/* Quick Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onDuplicateNode?.(selectedNode.id)}
                    className="gw-button flex-1 min-h-[38px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    ทำสำเนา
                  </button>
                  {currentLevel !== 'root' && (
                    <button
                      type="button"
                      onClick={() => onDeleteNode?.(selectedNode.id)}
                      className="min-h-[38px] px-3.5 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/30 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบ
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
