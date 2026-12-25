'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info, X } from 'lucide-react';

const emptySubscribe = () => () => {};

export interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  mode?: 'confirm' | 'alert';
  variant?: 'danger' | 'info';
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  mode = 'confirm',
  variant = 'info',
  title,
  message,
  confirmText,
  cancelText = 'ยกเลิก',
}: ConfirmModalProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!mounted || !isOpen) return null;

  const isDanger = variant === 'danger';
  const resolvedConfirmText =
    confirmText ?? (mode === 'alert' ? 'รับทราบ' : isDanger ? 'ยืนยันการลบ' : 'ยืนยัน');

  const handleConfirmClick = () => {
    if (onConfirm) {
      onConfirm();
    }
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="gw-popover w-full max-w-md rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 fade-in duration-200 relative">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่าง"
          className="cursor-pointer absolute top-4 right-4 w-8 h-8 rounded-xl flex items-center justify-center text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon + Text */}
        <div className="flex items-start gap-4 pr-6">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              isDanger
                ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                : 'bg-[var(--gw-accent-soft)] text-[var(--gw-accent)] border-[var(--gw-border)]'
            }`}
          >
            {isDanger ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
          </div>

          <div className="flex-1 min-w-0 pt-0.5">
            <h3
              id="confirm-modal-title"
              className="text-base font-bold text-[var(--gw-text)] leading-snug"
            >
              {title}
            </h3>
            <p
              id="confirm-modal-desc"
              className="text-xs sm:text-sm text-[var(--gw-text-muted)] mt-1.5 leading-relaxed break-words"
            >
              {message}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 pt-4 border-t border-[var(--gw-border)] flex items-center justify-end gap-2.5">
          {mode === 'confirm' && (
            <button
              type="button"
              onClick={onClose}
              className="gw-button cursor-pointer px-4 py-2 rounded-xl text-xs font-semibold text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]"
            >
              {cancelText}
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirmClick}
            className={`cursor-pointer px-5 py-2 rounded-xl text-xs font-semibold transition-all shadow-xs ${
              isDanger
                ? 'bg-rose-500 hover:bg-rose-600 text-white active:scale-[0.98]'
                : 'gw-button-primary'
            }`}
          >
            {resolvedConfirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
