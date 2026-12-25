'use client';

import React, { useState } from 'react';
import {
  Bold,
  Check,
  Minus,
  Plus,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  NODE_COLOR_PRESETS,
  NODE_SHAPE_OPTIONS,
  TEXT_COLOR_PRESETS,
  getAutoTextColors,
  stepFontSize,
  type NodeFontWeight,
  type NodeShape,
} from '@/lib/mindmapStyles';
import type { Node } from '@xyflow/react';

interface BulkStyleToolbarProps {
  selectedNodes: Node[];
  onBulkUpdate: (patch: Record<string, unknown>) => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

type BulkPopover = 'bg' | 'text' | 'shape' | null;

export default function BulkStyleToolbar({
  selectedNodes,
  onBulkUpdate,
  onBulkDelete,
  onClearSelection,
}: BulkStyleToolbarProps) {
  const [activePopover, setActivePopover] = useState<BulkPopover>(null);

  if (selectedNodes.length < 2) return null;

  const firstData = (selectedNodes[0]?.data ?? {}) as Record<string, unknown>;
  const refColor = String(firstData.color || '#ffffff');
  const refFontSize = String(firstData.fontSize || '14px');
  const allBold = selectedNodes.every(
    (n) => (n.data as Record<string, unknown>)?.fontWeight !== 'normal'
  );
  const deletableCount = selectedNodes.filter((n) => n.id !== 'root').length;

  const togglePopover = (key: Exclude<BulkPopover, null>) => {
    setActivePopover((prev) => (prev === key ? null : key));
  };

  return (
    <div
      className="nodrag nopan absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[95%]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-center gap-1 px-2.5 py-1.5 rounded-2xl bg-white/98 border border-slate-200 shadow-xl text-slate-700">
        {/* Selected count badge */}
        <span className="px-2.5 py-1 rounded-xl bg-[#0f766e]/12 text-[#0f766e] text-xs font-bold whitespace-nowrap">
          เลือกอยู่ {selectedNodes.length} โหนด
        </span>

        <span className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" />

        {/* Background color */}
        <button
          type="button"
          onClick={() => togglePopover('bg')}
          title="เปลี่ยนสีพื้นหลังทั้งหมด"
          aria-label="เปลี่ยนสีพื้นหลังหลายโหนด"
          className={`px-2 py-1 rounded-lg hover:bg-slate-100 flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
            activePopover === 'bg' ? 'bg-slate-100 ring-1 ring-[#0f766e]' : ''
          }`}
        >
          <span
            className="w-4 h-4 rounded-full border border-slate-300 shadow-inner block shrink-0"
            style={{ backgroundColor: refColor }}
          />
          <span className="hidden md:inline">พื้นหลัง</span>
        </button>

        {/* Text color */}
        <button
          type="button"
          onClick={() => togglePopover('text')}
          title="เปลี่ยนสีตัวอักษรทั้งหมด"
          aria-label="เปลี่ยนสีตัวอักษรหลายโหนด"
          className={`px-2 py-1 rounded-lg hover:bg-slate-100 flex items-center gap-1 text-xs font-semibold cursor-pointer ${
            activePopover === 'text' ? 'bg-slate-100 ring-1 ring-[#0f766e]' : ''
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          <span className="hidden md:inline">สีอักษร</span>
        </button>

        {/* Shape */}
        <button
          type="button"
          onClick={() => togglePopover('shape')}
          title="เปลี่ยนรูปร่างกล่องทั้งหมด"
          aria-label="เปลี่ยนรูปร่างกล่องหลายโหนด"
          className={`px-2 py-1 rounded-lg hover:bg-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap ${
            activePopover === 'shape' ? 'bg-slate-100 text-[#0f766e] ring-1 ring-[#0f766e]' : ''
          }`}
        >
          รูปร่าง
        </button>

        <span className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" />

        {/* Font size A- / A+ */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onBulkUpdate({ fontSize: stepFontSize(refFontSize, -1) })}
            title="ลดขนาดตัวอักษรทั้งหมด"
            aria-label="ลดขนาดตัวอักษรทั้งหมด"
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono font-semibold text-slate-600 min-w-[22px] text-center">
            {parseInt(refFontSize, 10) || 14}
          </span>
          <button
            type="button"
            onClick={() => onBulkUpdate({ fontSize: stepFontSize(refFontSize, 1) })}
            title="เพิ่มขนาดตัวอักษรทั้งหมด"
            aria-label="เพิ่มขนาดตัวอักษรทั้งหมด"
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bold toggle */}
        <button
          type="button"
          onClick={() =>
            onBulkUpdate({
              fontWeight: (allBold ? 'normal' : 'bold') as NodeFontWeight,
            })
          }
          title="สลับตัวหนาทั้งหมด"
          aria-label="สลับตัวหนาทั้งหมด"
          className={`p-1.5 rounded-lg cursor-pointer ${
            allBold
              ? 'bg-[#0f766e]/15 text-[#0f766e]'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-slate-200 mx-0.5 hidden sm:block" />

        {/* Delete selected (excluding root) */}
        <button
          type="button"
          onClick={onBulkDelete}
          disabled={deletableCount === 0}
          title={
            deletableCount > 0
              ? `ลบโหนดที่เลือก ${deletableCount} โหนด (ไม่ลบ Root)`
              : 'ไม่สามารถลบโหนด Root ได้'
          }
          aria-label="ลบโหนดที่เลือกทั้งหมด"
          className="px-2 py-1 rounded-lg hover:bg-rose-50 text-rose-500 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">ลบ ({deletableCount})</span>
        </button>

        {/* Clear selection */}
        <button
          type="button"
          onClick={onClearSelection}
          title="ยกเลิกการเลือก"
          aria-label="ยกเลิกการเลือก"
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Background Color Popover */}
      {activePopover === 'bg' && (
        <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xl flex flex-wrap items-center justify-center gap-1.5 max-w-[290px]">
          {NODE_COLOR_PRESETS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onBulkUpdate({ color: c })}
              className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                refColor.toLowerCase() === c.toLowerCase()
                  ? 'ring-2 ring-[#0f766e] ring-offset-1 border-slate-400'
                  : 'border-slate-300'
              }`}
              style={{ backgroundColor: c }}
              title={c}
              aria-label={`เปลี่ยนสีพื้นหลังเป็น ${c}`}
            >
              {refColor.toLowerCase() === c.toLowerCase() && (
                <Check
                  className="w-3 h-3"
                  style={{ color: getAutoTextColors(c).titleColor }}
                />
              )}
            </button>
          ))}
          <label
            className="w-6 h-6 rounded-full border border-dashed border-slate-400 flex items-center justify-center cursor-pointer relative overflow-hidden text-[10px] font-bold text-slate-600 hover:bg-slate-50"
            title="เลือกสีเอง"
          >
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(refColor) ? refColor : '#ffffff'}
              onChange={(e) => onBulkUpdate({ color: e.target.value })}
              className="opacity-0 absolute inset-0 cursor-pointer"
            />
            +
          </label>
        </div>
      )}

      {/* Text Color Popover */}
      {activePopover === 'text' && (
        <div className="p-2 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1.5">
          {TEXT_COLOR_PRESETS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onBulkUpdate({ textColor: opt.value })}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border bg-slate-50 text-slate-700 border-slate-200 hover:bg-[#0f766e] hover:text-white hover:border-[#0f766e] transition-colors"
            >
              {opt.label}
            </button>
          ))}
          <label
            className="w-6 h-6 rounded-md border border-dashed border-slate-400 flex items-center justify-center cursor-pointer relative overflow-hidden text-[10px] font-bold text-slate-600"
            title="เลือกสีตัวอักษรเอง"
          >
            <input
              type="color"
              defaultValue="#0f172a"
              onChange={(e) => onBulkUpdate({ textColor: e.target.value })}
              className="opacity-0 absolute inset-0 cursor-pointer"
            />
            +
          </label>
        </div>
      )}

      {/* Shape Popover */}
      {activePopover === 'shape' && (
        <div className="p-1.5 rounded-xl bg-white border border-slate-200 shadow-xl flex items-center gap-1">
          {NODE_SHAPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onBulkUpdate({ shape: opt.value as NodeShape });
                setActivePopover(null);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap text-slate-700 hover:bg-[#0f766e] hover:text-white transition-colors"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
