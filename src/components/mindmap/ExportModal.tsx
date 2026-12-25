'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  FileImage,
  FileText,
  Code,
  Check,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  getNodesBounds,
  getViewportForBounds,
  type Edge,
  type Node,
} from '@xyflow/react';
import { estimateNodeSize } from '@/lib/mindmapLayouts';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  mindMapTitle: string;
  nodes?: Node[];
  edges?: Edge[];
  canvasRef?: React.RefObject<HTMLDivElement | null>;
}

type ExportQuality = 2 | 3;

const BOUNDS_PADDING_PX = 96;
const MAX_CANVAS_EDGE_PX = 4800; // Safe max dimension for browser canvas across devices

function toSafeFilename(title: string): string {
  const cleaned = title.trim().replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, '_');
  return cleaned || 'mindmap';
}

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Ensure every node has reliable width/height so `getNodesBounds` produces tight,
 * accurate bounds even if a node has not reported DOM measurements yet.
 */
function ensureMeasuredNodes(nodes: Node[]): Node[] {
  return nodes.map((n) => {
    const hasMeasured =
      typeof n.measured?.width === 'number' &&
      n.measured.width > 0 &&
      typeof n.measured?.height === 'number' &&
      n.measured.height > 0;
    if (hasMeasured) return n;
    const est = estimateNodeSize(n);
    return {
      ...n,
      measured: {
        width: est.width,
        height: est.height,
      },
    };
  });
}

export default function ExportModal({
  isOpen,
  onClose,
  mindMapTitle,
  nodes = [],
  edges = [],
  canvasRef,
}: ExportModalProps) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [quality, setQuality] = useState<ExportQuality>(2);

  const handleClose = React.useCallback(() => {
    setErrorMsg('');
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const captureUltraHdCanvas = async (
    pixelRatio: ExportQuality
  ): Promise<{ dataUrl: string; width: number; height: number }> => {
    const viewportEl =
      (canvasRef?.current?.querySelector('.react-flow__viewport') as HTMLElement | null) ||
      (document.querySelector('.react-flow__viewport') as HTMLElement | null);

    if (!viewportEl) {
      throw new Error('ไม่พบพื้นที่แคนวาสสำหรับส่งออกรูปภาพ');
    }

    if (nodes.length === 0) {
      throw new Error('ยังไม่มีโหนดในแผนผังสำหรับส่งออก');
    }

    const measuredNodes = ensureMeasuredNodes(nodes);
    const rawBounds = getNodesBounds(measuredNodes);

    const paddedBounds = {
      x: rawBounds.x - BOUNDS_PADDING_PX,
      y: rawBounds.y - BOUNDS_PADDING_PX,
      width: Math.max(200, rawBounds.width + BOUNDS_PADDING_PX * 2),
      height: Math.max(160, rawBounds.height + BOUNDS_PADDING_PX * 2),
    };

    // Scale >= 1.0 whenever possible; cap total canvas pixels safely for browser memory
    const maxSafeLogicalDim =
      pixelRatio === 3 ? Math.floor(MAX_CANVAS_EDGE_PX * 0.72) : MAX_CANVAS_EDGE_PX;
    const longestSide = Math.max(paddedBounds.width, paddedBounds.height);
    const fitScale = longestSide > maxSafeLogicalDim ? maxSafeLogicalDim / longestSide : 1;

    const exportWidth = Math.max(480, Math.round(paddedBounds.width * fitScale));
    const exportHeight = Math.max(320, Math.round(paddedBounds.height * fitScale));

    const viewport = getViewportForBounds(
      paddedBounds,
      exportWidth,
      exportHeight,
      0.2,
      2,
      0
    );

    const dataUrl = await toPng(viewportEl, {
      cacheBust: true,
      pixelRatio,
      backgroundColor: '#ffffff',
      width: exportWidth,
      height: exportHeight,
      style: {
        width: `${exportWidth}px`,
        height: `${exportHeight}px`,
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        transformOrigin: '0 0',
      },
      filter: (el) => {
        if (!(el instanceof HTMLElement)) return true;
        return (
          !el.classList.contains('react-flow__controls') &&
          !el.classList.contains('react-flow__minimap') &&
          !el.classList.contains('react-flow__panel') &&
          !el.classList.contains('react-flow__node-toolbar') &&
          !el.classList.contains('react-flow__resize-control')
        );
      },
    });

    return { dataUrl, width: exportWidth, height: exportHeight };
  };

  const handleExport = async (format: string) => {
    setErrorMsg('');
    setDownloading(format);
    const filenameBase = toSafeFilename(mindMapTitle);

    try {
      if (format === 'json') {
        const cleanNodes = nodes.map((n) => {
          const data =
            n.data && typeof n.data === 'object'
              ? { ...(n.data as Record<string, unknown>) }
              : {};
          delete data.onAddChild;
          delete data.onUpdateNode;
          delete data.onDuplicateNode;
          delete data.onDeleteNode;
          delete data.readOnly;
          return {
            id: n.id,
            type: n.type || 'custom',
            position: n.position,
            ...(typeof n.width === 'number' ? { width: n.width } : {}),
            ...(typeof n.height === 'number' ? { height: n.height } : {}),
            ...(n.style ? { style: n.style } : {}),
            data,
          };
        });
        const payload = JSON.stringify(
          {
            title: mindMapTitle,
            exportedAt: new Date().toISOString(),
            nodes: cleanNodes,
            edges,
          },
          null,
          2
        );
        const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        triggerDownload(url, `${filenameBase}.json`);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (format === 'png') {
        const { dataUrl } = await captureUltraHdCanvas(quality);
        triggerDownload(dataUrl, `${filenameBase}_${quality}x.png`);
      } else if (format === 'pdf') {
        const { dataUrl, width, height } = await captureUltraHdCanvas(quality);
        const pdf = new jsPDF({
          orientation: width >= height ? 'landscape' : 'portrait',
          unit: 'px',
          format: [width, height],
          hotfixes: ['px_scaling'],
        });
        pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
        pdf.save(`${filenameBase}.pdf`);
      }

      setDownloaded(format);
      setTimeout(() => setDownloaded(null), 2000);
    } catch (err) {
      console.error('[ExportModal] Export failed:', err);
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถส่งออกไฟล์ได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setDownloading(null);
    }
  };

  const exportOptions = [
    {
      id: 'png',
      name: `รูปภาพ Ultra-HD (PNG ${quality}x)`,
      desc: 'พอดีกรอบโหนดทั้งหมด ไม่มีขอบขาวส่วนเกิน ตัวหนังสือคมชัด',
      icon: FileImage,
      color: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20',
    },
    {
      id: 'pdf',
      name: 'เอกสาร PDF (สัดส่วนพอดีผัง)',
      desc: 'ความละเอียดสูง ปรับขนาดหน้าตรงตามอัตราส่วนแผนผัง พร้อมพิมพ์',
      icon: FileText,
      color: 'bg-rose-500/15 text-rose-500 border border-rose-500/20',
    },
    {
      id: 'json',
      name: 'โครงสร้างข้อมูล MindMap (JSON)',
      desc: 'ส่งออกเพื่อนำไปเปิดบนโปรแกรมอื่นหรือสำรองข้อมูลสำเนา',
      icon: Code,
      color: 'gw-badge',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        className="gw-popover rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
      >
        <div className="p-5 border-b gw-divider flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl gw-badge flex items-center justify-center">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 id="export-modal-title" className="font-bold text-base text-[var(--gw-text)]">
                ส่งออก Mind Map
              </h3>
              <p className="text-xs text-[var(--gw-text-muted)] truncate max-w-[260px]">
                {mindMapTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-500">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Resolution / Quality Selector */}
          <div
            className="p-3 rounded-xl border gw-divider flex items-center justify-between gap-3"
            style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--gw-text)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--gw-accent)] shrink-0" />
              <span>ความคมชัด PNG / PDF</span>
            </div>
            <div className="gw-segment inline-flex items-center p-0.5 rounded-lg gap-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setQuality(2)}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  quality === 2
                    ? 'gw-segment-active'
                    : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                }`}
              >
                Standard 2x
              </button>
              <button
                type="button"
                onClick={() => setQuality(3)}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  quality === 3
                    ? 'gw-segment-active'
                    : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                }`}
              >
                Ultra HD 3x
              </button>
            </div>
          </div>

          {exportOptions.map((opt) => {
            const Icon = opt.icon;
            const isThisDownloading = downloading === opt.id;
            const isThisDownloaded = downloaded === opt.id;

            return (
              <div
                key={opt.id}
                className="p-4 rounded-xl border gw-divider hover:border-[var(--gw-accent)] transition flex items-center justify-between gap-3 group"
                style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl ${opt.color} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs text-[var(--gw-text)] group-hover:text-[var(--gw-accent)] transition-colors">
                      {opt.name}
                    </h4>
                    <p className="text-[11px] text-[var(--gw-text-muted)] mt-0.5 leading-relaxed">
                      {opt.desc}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleExport(opt.id)}
                  disabled={Boolean(downloading)}
                  className="gw-button px-3.5 py-1.5 rounded-lg group-hover:bg-[var(--gw-accent)] group-hover:text-white group-hover:border-[var(--gw-accent)] text-xs font-semibold transition shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isThisDownloading ? (
                    'กำลังส่งออก...'
                  ) : isThisDownloaded ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--gw-positive)] group-hover:text-white" />
                      สำเร็จ!
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      ดาวน์โหลด
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div
          className="p-4 border-t gw-divider flex items-center justify-between"
          style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
        >
          <span className="text-[11px] text-[var(--gw-text-muted)]">
            แคปทั้ง {nodes.length} โหนดอัตโนมัติ (ไม่ขึ้นกับมุมซูมบนจอ)
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="gw-button px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
