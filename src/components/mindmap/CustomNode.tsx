'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Handle,
  NodeResizer,
  NodeToolbar,
  Position,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  Bold,
  Check,
  Copy,
  Database,
  FileText,
  FolderTree,
  ImageOff,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import {
  BORDER_COLOR_PRESETS,
  BORDER_STYLE_OPTIONS,
  NODE_COLOR_PRESETS,
  NODE_SHAPE_OPTIONS,
  TEXT_COLOR_PRESETS,
  getAutoTextColors,
  stepFontSize,
  type NodeBorderStyle,
  type NodeFontWeight,
  type NodeShape,
} from '@/lib/mindmapStyles';

export type CustomNodeType = Node<
  {
    label: string;
    description?: string;
    level: 'root' | 'branch' | 'subtopic';
    color?: string;
    textColor?: string;
    borderColor?: string;
    borderStyle?: NodeBorderStyle;
    shape?: NodeShape;
    fontSize?: string;
    fontWeight?: NodeFontWeight;
    emoji?: string;
    imageUrl?: string;
    isImageNode?: boolean;
    isCollapsed?: boolean;
    readOnly?: boolean;
    hideToolbar?: boolean;
    hasChildren?: boolean;
    hiddenCount?: number;
    isExpanding?: boolean;
    onAddChild?: (nodeId: string) => void;
    onUpdateNode?: (nodeId: string, updatedData: Record<string, unknown>) => void;
    onDuplicateNode?: (nodeId: string) => void;
    onDeleteNode?: (nodeId: string) => void;
    onExpandNode?: (nodeId: string) => void;
    onToggleCollapse?: (nodeId: string) => void;
    onAttachImage?: (nodeId: string) => void;
  },
  'custom'
>;

type ActivePopover = 'bg' | 'text' | 'border' | 'shape' | null;

const HANDLE_SIDES: Array<{ id: 'left' | 'right' | 'top' | 'bottom'; position: Position }> = [
  { id: 'left', position: Position.Left },
  { id: 'right', position: Position.Right },
  { id: 'top', position: Position.Top },
  { id: 'bottom', position: Position.Bottom },
];

function getShapeRadiusClass(shape: NodeShape): string {
  switch (shape) {
    case 'pill':
      return 'rounded-full px-6 py-3';
    case 'rectangle':
      return 'rounded-sm px-4 py-3';
    case 'card':
      return 'rounded-xl px-4 py-3';
    case 'soft':
      return 'rounded-2xl px-4 py-3';
    case 'rounded':
    default:
      return 'rounded-2xl px-4 py-3';
  }
}

function CustomNodeComponent({ id, data, selected, width }: NodeProps<CustomNodeType>) {
  const isRoot = data.level === 'root';
  const isBranch = data.level === 'branch';
  const isReadOnly = Boolean(data.readOnly);

  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(data.label || '');
  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [failedImgUrl, setFailedImgUrl] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '';
  const imageFailed = Boolean(imageUrl && failedImgUrl === imageUrl);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  // Resolve visual styling with crisp WYSIWYG light-locked defaults
  const shape: NodeShape = data.shape || (isBranch ? 'card' : 'rounded');
  const borderStyle: NodeBorderStyle = data.borderStyle || 'solid';
  const fontWeight: NodeFontWeight = data.fontWeight || 'bold';

  const hasExplicitColor = Boolean(data.color && data.color.trim());
  const defaultBg = isRoot
    ? '#0f766e'
    : shape === 'soft'
      ? '#fef3c7'
      : '#ffffff';
  const bgColor = hasExplicitColor ? String(data.color) : defaultBg;

  const autoColors = getAutoTextColors(bgColor);
  const resolvedTextColor =
    data.textColor && data.textColor !== 'auto'
      ? data.textColor
      : autoColors.titleColor;
  const resolvedDescColor =
    data.textColor && data.textColor !== 'auto'
      ? data.textColor
      : autoColors.descColor;
  const resolvedIconColor =
    data.textColor && data.textColor !== 'auto'
      ? data.textColor
      : autoColors.iconColor;

  const defaultBorderColor = isRoot
    ? '#0d9488'
    : shape === 'soft'
      ? '#fcd34d'
      : '#e2e8f0';
  const resolvedBorderColor = data.borderColor || defaultBorderColor;
  const accentLeftColor =
    data.borderColor || (hasExplicitColor && bgColor.toUpperCase() !== '#FFFFFF' ? bgColor : '#0f766e');

  const boxStyle: React.CSSProperties = {
    backgroundColor: bgColor,
    borderStyle: borderStyle === 'none' ? 'none' : borderStyle,
    borderWidth:
      borderStyle === 'none' ? 0 : isRoot ? 2 : 1,
    borderColor: borderStyle === 'none' ? 'transparent' : resolvedBorderColor,
    borderLeftWidth:
      shape === 'card' && borderStyle !== 'none'
        ? 6
        : borderStyle === 'none'
          ? 0
          : isRoot
            ? 2
            : 1,
    borderLeftColor:
      shape === 'card' && borderStyle !== 'none'
        ? accentLeftColor
        : borderStyle === 'none'
          ? 'transparent'
          : resolvedBorderColor,
  };

  const badgeIcon = isRoot ? (
    <Database className="w-4 h-4 shrink-0" style={{ color: resolvedIconColor }} />
  ) : isBranch ? (
    <FolderTree className="w-3.5 h-3.5 shrink-0" style={{ color: resolvedIconColor }} />
  ) : (
    <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: resolvedIconColor }} />
  );

  const commitInlineEdit = () => {
    const trimmed = draftLabel.trim();
    if (trimmed && trimmed !== data.label) {
      data.onUpdateNode?.(id, { label: trimmed });
    }
    setIsEditing(false);
  };

  const cancelInlineEdit = () => {
    setDraftLabel(data.label || '');
    setIsEditing(false);
  };

  const handleStartEdit = (e: React.MouseEvent) => {
    if (isReadOnly) return;
    e.stopPropagation();
    setDraftLabel(data.label || '');
    setActivePopover(null);
    setIsEditing(true);
  };

  const togglePopover = (key: Exclude<ActivePopover, null>) => {
    setActivePopover((prev) => (prev === key ? null : key));
  };

  const showInteractiveChrome = selected && !isReadOnly;

  return (
    <div
      onDoubleClick={handleStartEdit}
      className={`group/node relative z-10 w-full h-full min-w-[160px] min-h-[58px] ${
        width ? '' : 'max-w-[260px]'
      } transition-[box-shadow,transform] duration-150 ${
        isEditing ? 'cursor-text' : 'cursor-grab active:cursor-grabbing'
      } ${getShapeRadiusClass(shape)} ${
        isRoot ? 'shadow-xl' : isBranch ? 'shadow-md' : 'shadow-sm'
      } ${selected && !isReadOnly ? 'ring-4 ring-[#0f766e]/35 shadow-2xl' : ''}`}
      style={boxStyle}
    >
      {/* Box Resizer (drag corners/edges to resize freely) */}
      <NodeResizer
        isVisible={showInteractiveChrome}
        minWidth={160}
        minHeight={58}
        lineClassName="!border-[#0f766e]"
        handleClassName="!w-2.5 !h-2.5 !bg-white !border-2 !border-[#0f766e] !rounded-xs"
      />

      {/* Canva-style Floating Quick Toolbar above the selected node */}
      <NodeToolbar
        isVisible={showInteractiveChrome && !isEditing && !data.hideToolbar}
        position={Position.Top}
        offset={12}
        className="z-50"
      >
        <div
          className="nodrag nopan flex flex-col items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-white/98 border border-slate-200 shadow-lg text-slate-700">
            {/* Background Color */}
            <button
              type="button"
              onClick={() => togglePopover('bg')}
              title="สีพื้นหลัง"
              aria-label="เปลี่ยนสีพื้นหลังโหนด"
              className={`p-1.5 rounded-lg hover:bg-slate-100 flex items-center gap-1 cursor-pointer ${
                activePopover === 'bg' ? 'bg-slate-100 ring-1 ring-[#0f766e]' : ''
              }`}
            >
              <span
                className="w-4 h-4 rounded-full border border-slate-300 shadow-inner block"
                style={{ backgroundColor: bgColor }}
              />
            </button>

            {/* Text Color */}
            <button
              type="button"
              onClick={() => togglePopover('text')}
              title="สีตัวอักษร"
              aria-label="เปลี่ยนสีตัวอักษร"
              className={`p-1.5 rounded-lg hover:bg-slate-100 flex flex-col items-center cursor-pointer ${
                activePopover === 'text' ? 'bg-slate-100 ring-1 ring-[#0f766e]' : ''
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span
                className="w-3.5 h-0.5 rounded-full -mt-0.5"
                style={{
                  backgroundColor:
                    data.textColor && data.textColor !== 'auto'
                      ? data.textColor
                      : '#0f766e',
                }}
              />
            </button>

            {/* Border Style & Color */}
            <button
              type="button"
              onClick={() => togglePopover('border')}
              title="สีและสไตล์ขอบ"
              aria-label="ปรับสีและสไตล์ขอบ"
              className={`p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer ${
                activePopover === 'border' ? 'bg-slate-100 ring-1 ring-[#0f766e]' : ''
              }`}
            >
              <Square
                className="w-3.5 h-3.5"
                style={{
                  strokeDasharray: borderStyle === 'dashed' ? '3 2' : undefined,
                  opacity: borderStyle === 'none' ? 0.35 : 1,
                }}
              />
            </button>

            {/* Box Shape */}
            <button
              type="button"
              onClick={() => togglePopover('shape')}
              title="รูปร่างกล่อง"
              aria-label="เปลี่ยนรูปร่างกล่อง"
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold hover:bg-slate-100 cursor-pointer whitespace-nowrap ${
                activePopover === 'shape'
                  ? 'bg-slate-100 text-[#0f766e] ring-1 ring-[#0f766e]'
                  : 'text-slate-600'
              }`}
            >
              {NODE_SHAPE_OPTIONS.find((s) => s.value === shape)?.label || 'รูปร่าง'}
            </button>

            <span className="w-px h-5 bg-slate-200 mx-0.5" />

            {/* Font Size A- / A+ */}
            <button
              type="button"
              onClick={() =>
                data.onUpdateNode?.(id, {
                  fontSize: stepFontSize(data.fontSize, -1),
                })
              }
              title="ลดขนาดตัวอักษร"
              aria-label="ลดขนาดตัวอักษร"
              className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer text-slate-700"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono font-semibold text-slate-600 min-w-[22px] text-center">
              {parseInt(String(data.fontSize || '14'), 10) || 14}
            </span>
            <button
              type="button"
              onClick={() =>
                data.onUpdateNode?.(id, {
                  fontSize: stepFontSize(data.fontSize, 1),
                })
              }
              title="เพิ่มขนาดตัวอักษร"
              aria-label="เพิ่มขนาดตัวอักษร"
              className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer text-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            {/* Bold toggle */}
            <button
              type="button"
              onClick={() =>
                data.onUpdateNode?.(id, {
                  fontWeight: fontWeight === 'bold' ? 'normal' : 'bold',
                })
              }
              title="ตัวหนา (Bold)"
              aria-label="สลับตัวหนา"
              className={`p-1.5 rounded-lg cursor-pointer ${
                fontWeight === 'bold'
                  ? 'bg-[#0f766e]/15 text-[#0f766e]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Bold className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-5 bg-slate-200 mx-0.5" />

            {/* AI Expand Node */}
            <button
              type="button"
              disabled={Boolean(data.isExpanding)}
              onClick={() => data.onExpandNode?.(id)}
              title="AI ขยายกิ่งย่อย"
              aria-label="ให้ AI ขยายกิ่งย่อย"
              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {data.isExpanding ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>{data.isExpanding ? 'กำลังคิด...' : 'AI ขยายกิ่ง'}</span>
            </button>

            {/* Attach Image */}
            <button
              type="button"
              onClick={() => data.onAttachImage?.(id)}
              title="แนบรูปภาพ"
              aria-label="แนบรูปภาพในโหนด"
              className="p-1.5 rounded-lg hover:bg-sky-50 text-sky-600 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>

            {/* Duplicate */}
            <button
              type="button"
              onClick={() => data.onDuplicateNode?.(id)}
              title="ทำสำเนา (Ctrl+D)"
              aria-label="ทำสำเนาโหนด"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>

            {/* Add Child */}
            <button
              type="button"
              onClick={() => data.onAddChild?.(id)}
              title="เพิ่มโหนดลูก"
              aria-label="เพิ่มโหนดลูก"
              className="p-1.5 rounded-lg hover:bg-emerald-50 text-[#0f766e] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>

            {/* Delete */}
            {!isRoot && (
              <button
                type="button"
                onClick={() => data.onDeleteNode?.(id)}
                title="ลบโหนด"
                aria-label="ลบโหนด"
                className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sub-popover for Background Color */}
          {activePopover === 'bg' && (
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xl flex flex-wrap items-center gap-1.5 max-w-[260px]">
              {NODE_COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => data.onUpdateNode?.(id, { color: c })}
                  className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                    bgColor.toLowerCase() === c.toLowerCase()
                      ? 'ring-2 ring-[#0f766e] ring-offset-1 border-slate-400'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                  aria-label={`เลือกสีพื้นหลัง ${c}`}
                >
                  {bgColor.toLowerCase() === c.toLowerCase() && (
                    <Check
                      className="w-3 h-3"
                      style={{ color: getAutoTextColors(c).titleColor }}
                    />
                  )}
                </button>
              ))}
              <label
                className="w-6 h-6 rounded-full border border-dashed border-slate-400 flex items-center justify-center cursor-pointer overflow-hidden text-[10px] font-bold text-slate-600 hover:bg-slate-50"
                title="เลือกสีเอง"
              >
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(bgColor) ? bgColor : '#ffffff'}
                  onChange={(e) => data.onUpdateNode?.(id, { color: e.target.value })}
                  className="w-8 h-8 cursor-pointer opacity-0 absolute"
                />
                +
              </label>
            </div>
          )}

          {/* Sub-popover for Text Color */}
          {activePopover === 'text' && (
            <div className="p-2 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1.5">
              {TEXT_COLOR_PRESETS.map((opt) => {
                const isActive = (data.textColor || 'auto') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => data.onUpdateNode?.(id, { textColor: opt.value })}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                      isActive
                        ? 'bg-[#0f766e] text-white border-[#0f766e]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
              <label
                className="w-6 h-6 rounded-md border border-slate-300 flex items-center justify-center cursor-pointer relative overflow-hidden"
                style={{
                  backgroundColor:
                    data.textColor && data.textColor !== 'auto'
                      ? data.textColor
                      : resolvedTextColor,
                }}
                title="เลือกสีตัวอักษรเอง"
              >
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(resolvedTextColor) ? resolvedTextColor : '#0f172a'}
                  onChange={(e) => data.onUpdateNode?.(id, { textColor: e.target.value })}
                  className="opacity-0 absolute inset-0 cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* Sub-popover for Border Style & Color */}
          {activePopover === 'border' && (
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xl space-y-2 max-w-[250px]">
              <div className="flex items-center gap-1">
                {BORDER_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => data.onUpdateNode?.(id, { borderStyle: opt.value })}
                    className={`flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                      borderStyle === opt.value
                        ? 'bg-[#0f766e] text-white border-[#0f766e]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {BORDER_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      data.onUpdateNode?.(id, { borderColor: c, borderStyle: borderStyle === 'none' ? 'solid' : borderStyle })
                    }
                    className={`w-5 h-5 rounded-full border cursor-pointer ${
                      resolvedBorderColor.toLowerCase() === c.toLowerCase()
                        ? 'ring-2 ring-[#0f766e] ring-offset-1 border-slate-500'
                        : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`เลือกสีขอบ ${c}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Sub-popover for Box Shape */}
          {activePopover === 'shape' && (
            <div className="p-1.5 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1">
              {NODE_SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    data.onUpdateNode?.(id, { shape: opt.value });
                    setActivePopover(null);
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    shape === opt.value
                      ? 'bg-[#0f766e] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </NodeToolbar>

      {/* 4-direction handles (compatible with ConnectionMode.Loose) */}
      {HANDLE_SIDES.map(({ id: handleId, position }) => (
        <Handle
          key={handleId}
          id={handleId}
          type="source"
          position={position}
          className={`!w-3 !h-3 !bg-[#0f766e] !border-2 !border-white rounded-full touch-none transition-[opacity,transform,box-shadow] duration-150 hover:!opacity-100 hover:scale-125 hover:ring-4 hover:ring-[#0f766e]/30 ${
            showInteractiveChrome ? 'opacity-100' : 'opacity-0 group-hover/node:opacity-90'
          }`}
        />
      ))}

      {/* Node Content */}
      <div className="relative z-10 flex flex-col gap-2 h-full">
        {imageUrl && (
          <div className="w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70">
            {imageFailed ? (
              <div className="h-24 flex flex-col items-center justify-center gap-1 text-[10px] text-slate-500 p-2 text-center">
                <ImageOff className="w-4 h-4 text-slate-400" />
                <span>โหลดรูปภาพไม่ได้</span>
              </div>
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={imageUrl}
                alt={data.label || 'Mind map image'}
                onError={() => setFailedImgUrl(imageUrl)}
                className="w-full max-h-[240px] object-contain block bg-white"
              />
            )}
          </div>
        )}

        <div className="flex items-start gap-2 min-w-0">
          {!data.isImageNode && (
            <div className="mt-0.5 shrink-0">
              {data.emoji ? (
                <span className="text-base leading-none select-none">{data.emoji}</span>
              ) : (
                badgeIcon
              )}
            </div>
          )}
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <textarea
                ref={inputRef}
                value={draftLabel}
                rows={Math.max(1, Math.ceil(draftLabel.length / 22))}
                onChange={(e) => setDraftLabel(e.target.value)}
                onBlur={commitInlineEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    commitInlineEdit();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelInlineEdit();
                  }
                }}
                className="nodrag nopan w-full bg-white/90 text-slate-900 border border-[#0f766e] rounded-md px-1.5 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f766e]/30 resize-none leading-snug"
                style={{
                  fontSize: data.fontSize || (isRoot ? '16px' : isBranch ? '14px' : '12px'),
                  fontWeight: fontWeight === 'bold' ? 700 : 400,
                }}
              />
            ) : (
              <p
                className={`leading-snug break-words ${
                  fontWeight === 'bold' ? 'font-bold' : 'font-normal'
                } ${isRoot ? 'text-base' : isBranch ? 'text-sm' : 'text-xs'}`}
                style={{
                  fontSize: data.fontSize,
                  color: resolvedTextColor,
                }}
                title={isReadOnly ? undefined : 'ดับเบิลคลิกเพื่อแก้ไขข้อความ'}
              >
                {data.label}
              </p>
            )}
            {data.description && !isEditing && (
              <p
                className="text-[11px] mt-1 line-clamp-3 leading-relaxed break-words"
                style={{ color: resolvedDescColor }}
              >
                {data.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Collapse / Expand Branch Toggle (works even in Read-only mode!) */}
      {data.hasChildren && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            data.onToggleCollapse?.(id);
          }}
          title={
            data.isCollapsed
              ? `กางกิ่ง (ซ่อนอยู่ ${data.hiddenCount || 0} โหนด)`
              : 'พับกิ่งนี้'
          }
          aria-label={data.isCollapsed ? 'กางกิ่ง' : 'พับกิ่ง'}
          className={`nodrag nopan react-flow__panel absolute -top-2.5 -right-2.5 z-20 h-6 min-w-[24px] px-1.5 rounded-full text-[10px] font-bold shadow-md border-2 border-white flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
            data.isCollapsed
              ? 'bg-amber-500 text-white'
              : 'bg-slate-700 text-white opacity-85 hover:opacity-100'
          }`}
        >
          {data.isCollapsed ? `+${data.hiddenCount || ''}` : '−'}
        </button>
      )}

      {/* Quick Add Child floating button */}
      {showInteractiveChrome && !isEditing && !data.hideToolbar && (
        <button
          type="button"
          aria-label="เพิ่มโหนดลูก"
          title="เพิ่มโหนดลูก"
          onClick={(e) => {
            e.stopPropagation();
            data.onAddChild?.(id);
          }}
          className="nodrag nopan absolute -bottom-4 right-3 z-20 min-w-[28px] min-h-[28px] rounded-full bg-[#0f766e] hover:bg-[#0d9488] text-white shadow-lg border-2 border-white flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export default memo(CustomNodeComponent);
