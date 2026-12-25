'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Share2,
  Copy,
  Check,
  Globe,
  Users,
  UserPlus,
  Trash2,
  Loader2,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  updateMindMapSharing,
  type ShareAccessLevel,
} from '@/lib/firestore';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  mindMapId: string;
  mindMapTitle: string;
  isPublic?: boolean;
  shareAccess?: ShareAccessLevel;
  sharedWithEmails?: string[];
  canManageSharing?: boolean;
  isDemo?: boolean;
  onSharingChange?: (next: {
    isPublic: boolean;
    shareAccess: ShareAccessLevel;
    sharedWithEmails: string[];
  }) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ShareModal({
  isOpen,
  onClose,
  mindMapId,
  mindMapTitle,
  isPublic: initialIsPublic = false,
  shareAccess: initialShareAccess = 'view',
  sharedWithEmails: initialSharedEmails = [],
  canManageSharing = true,
  isDemo = false,
  onSharingChange,
}: ShareModalProps) {
  const { user } = useAuth();

  const [copied, setCopied] = useState(false);
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [shareAccess, setShareAccess] = useState<ShareAccessLevel>(initialShareAccess);
  const [sharedEmails, setSharedEmails] = useState<string[]>(initialSharedEmails);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setIsPublic(initialIsPublic);
    setShareAccess(initialShareAccess);
    setSharedEmails(initialSharedEmails);
    setInviteEmail('');
    setStatusMsg('');
    setErrorMsg('');
  }, [isOpen, initialIsPublic, initialShareAccess, initialSharedEmails]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const ownerName =
    user?.displayName?.trim() || (user?.email ? user.email.split('@')[0] : 'ผู้ใช้งาน');
  const ownerEmail = user?.email || '';
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/mindmaps/${mindMapId}`
      : `https://mindmap-ai-sigma.vercel.app/mindmaps/${mindMapId}`;

  const persistSharing = async (next: {
    isPublic: boolean;
    shareAccess: ShareAccessLevel;
    sharedWithEmails: string[];
  }) => {
    setErrorMsg('');
    setStatusMsg('');

    if (isDemo || !user || !canManageSharing) {
      onSharingChange?.(next);
      return;
    }

    setIsSaving(true);
    try {
      await updateMindMapSharing(mindMapId, user.uid, {
        ...next,
        ownerName,
        ownerEmail,
      });
      onSharingChange?.(next);
      setStatusMsg('บันทึกการตั้งค่าการแชร์เรียบร้อยแล้ว');
      setTimeout(() => setStatusMsg(''), 2000);
    } catch (err) {
      console.error('[ShareModal] Failed to update sharing:', err);
      setErrorMsg('ไม่สามารถบันทึกการตั้งค่าการแชร์ได้ กรุณาตรวจสอบ Firestore Rules และลองอีกครั้ง');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublic = () => {
    const nextPublic = !isPublic;
    setIsPublic(nextPublic);
    persistSharing({
      isPublic: nextPublic,
      shareAccess,
      sharedWithEmails: sharedEmails,
    });
  };

  const handleChangeAccess = (nextAccess: ShareAccessLevel) => {
    setShareAccess(nextAccess);
    persistSharing({
      isPublic,
      shareAccess: nextAccess,
      sharedWithEmails: sharedEmails,
    });
  };

  const handleAddCollaborator = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const normalized = inviteEmail.trim().toLowerCase();
    if (!normalized) return;
    if (!EMAIL_REGEX.test(normalized)) {
      setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
      return;
    }
    if (ownerEmail && normalized === ownerEmail.toLowerCase()) {
      setErrorMsg('อีเมลนี้เป็นเจ้าของแผนผังอยู่แล้ว');
      return;
    }
    if (sharedEmails.includes(normalized)) {
      setErrorMsg('อีเมลนี้มีสิทธิ์เข้าถึงแผนผังนี้อยู่แล้ว');
      return;
    }

    const nextEmails = [...sharedEmails, normalized];
    setSharedEmails(nextEmails);
    setInviteEmail('');
    persistSharing({
      isPublic,
      shareAccess,
      sharedWithEmails: nextEmails,
    });
  };

  const handleRemoveCollaborator = (emailToRemove: string) => {
    const nextEmails = sharedEmails.filter((email) => email !== emailToRemove);
    setSharedEmails(nextEmails);
    persistSharing({
      isPublic,
      shareAccess,
      sharedWithEmails: nextEmails,
    });
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="gw-popover rounded-2xl w-full max-w-md overflow-hidden shadow-2xl max-h-[90dvh] flex flex-col"
      >
        <div className="p-5 border-b gw-divider flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl gw-badge flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="share-modal-title" className="font-bold text-base text-[var(--gw-text)]">
                แชร์แผนผังความคิด
              </h3>
              <p className="text-xs text-[var(--gw-text-muted)] truncate">{mindMapTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] hover:bg-[var(--gw-accent-soft)] cursor-pointer shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {isDemo && (
            <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-[11px] text-amber-600 dark:text-amber-400">
              แผนผังตัวอย่าง (Demo) ไม่สามารถบันทึกสิทธิ์แชร์ลง Firestore ได้ กรุณาสร้างแผนผังใหม่หรือเปิดจากเอกสารจริง
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-500">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-[var(--gw-positive-bg)] border border-[var(--gw-positive)]/30 flex items-center gap-2 text-xs text-[var(--gw-positive)]">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Public Link Toggle + Access Level */}
          <div
            className="p-3.5 rounded-xl border gw-divider space-y-3"
            style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {isPublic ? (
                  <Globe className="w-4 h-4 text-[var(--gw-accent)] shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-[var(--gw-text-muted)] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--gw-text)]">
                    เปิดแชร์ด้วยลิงก์ (Public Link)
                  </p>
                  <p className="text-[10px] text-[var(--gw-text-muted)]">
                    {isPublic
                      ? 'ทุกคนที่ล็อกอินและมีลิงก์นี้เข้าดูได้'
                      : 'เฉพาะเจ้าของและอีเมลที่เชิญเท่านั้น'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isPublic}
                disabled={!canManageSharing || isSaving}
                onClick={handleTogglePublic}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer disabled:opacity-50 ${
                  isPublic ? 'bg-[var(--gw-accent)]' : 'bg-slate-400/50'
                }`}
                aria-label="เปิดหรือปิดแชร์ด้วยลิงก์"
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    isPublic ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2 border-t gw-divider space-y-2">
              <label className="text-[11px] font-semibold text-[var(--gw-text-muted)] block">
                ระดับสิทธิ์สำหรับผู้ที่ได้รับแชร์
              </label>
              <div className="gw-segment grid grid-cols-2 gap-1.5 p-1 rounded-xl text-xs">
                <button
                  type="button"
                  disabled={!canManageSharing || isSaving}
                  onClick={() => handleChangeAccess('view')}
                  className={`py-2 px-2.5 rounded-lg font-medium transition cursor-pointer disabled:opacity-50 ${
                    shareAccess === 'view'
                      ? 'gw-segment-active font-semibold'
                      : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                  }`}
                >
                  ดูได้อย่างเดียว (Viewer)
                </button>
                <button
                  type="button"
                  disabled={!canManageSharing || isSaving}
                  onClick={() => handleChangeAccess('edit')}
                  className={`py-2 px-2.5 rounded-lg font-medium transition cursor-pointer disabled:opacity-50 ${
                    shareAccess === 'edit'
                      ? 'gw-segment-active font-semibold'
                      : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                  }`}
                >
                  แก้ไขร่วมกันได้ (Editor)
                </button>
              </div>
            </div>
          </div>

          {/* Copy Link input */}
          <div>
            <label className="text-xs font-semibold text-[var(--gw-text-muted)] mb-1.5 block">
              ลิงก์สำหรับแชร์
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="ลิงก์สำหรับแชร์"
                className="gw-search flex-1 h-10 px-3 text-xs rounded-xl text-[var(--gw-text)] select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="gw-button-primary h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    คัดลอกแล้ว!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    คัดลอก
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Invite by Email */}
          {canManageSharing && (
            <form onSubmit={handleAddCollaborator} className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--gw-text-muted)] flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-[var(--gw-accent)]" />
                เชิญผู้ร่วมงานด้วยอีเมล
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  disabled={isSaving}
                  placeholder="friend@gmail.com"
                  className="gw-search flex-1 h-10 px-3 text-xs rounded-xl text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!inviteEmail.trim() || isSaving}
                  className="gw-button-primary h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  เพิ่ม
                </button>
              </div>
            </form>
          )}

          {/* Access list */}
          <div className="pt-1 space-y-2">
            <span className="text-xs font-semibold text-[var(--gw-text-muted)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              ผู้ที่มีสิทธิ์เข้าถึง ({sharedEmails.length + 1})
            </span>

            {/* Owner row */}
            <div
              className="flex items-center justify-between text-xs p-2.5 rounded-xl border gw-divider"
              style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-full bg-[var(--gw-accent)] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                  {ownerName.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--gw-text)] truncate">
                    {ownerName} (คุณ)
                  </p>
                  <p className="text-[10px] text-[var(--gw-text-muted)] truncate">
                    {ownerEmail || 'เจ้าของ (Owner)'}
                  </p>
                </div>
              </div>
              <span className="gw-badge text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0">
                Owner
              </span>
            </div>

            {/* Invited emails */}
            {sharedEmails.map((email) => (
              <div
                key={email}
                className="flex items-center justify-between text-xs p-2.5 rounded-xl border gw-divider gap-2"
                style={{ background: 'rgba(var(--gw-surface-rgb), 0.35)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-[var(--gw-accent-soft)] text-[var(--gw-accent)] flex items-center justify-center font-bold text-[11px] shrink-0">
                    {email.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--gw-text)] truncate">{email}</p>
                    <p className="text-[10px] text-[var(--gw-text-muted)]">
                      {shareAccess === 'edit' ? 'แก้ไขร่วมกันได้ (Editor)' : 'ดูได้อย่างเดียว (Viewer)'}
                    </p>
                  </div>
                </div>
                {canManageSharing && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCollaborator(email)}
                    disabled={isSaving}
                    className="p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0 disabled:opacity-50"
                    title="ลบสิทธิ์การเข้าถึง"
                    aria-label={`ลบ ${email}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div
          className="p-4 border-t gw-divider flex items-center justify-between shrink-0"
          style={{ background: 'rgba(var(--gw-surface-rgb), 0.45)' }}
        >
          <span className="text-[11px] text-[var(--gw-text-muted)] flex items-center gap-1.5">
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--gw-accent)]" />}
            {isSaving ? 'กำลังบันทึก...' : 'อัปเดตอัตโนมัติบน Firestore'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="gw-button-primary px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            เสร็จสิ้น
          </button>
        </div>
      </div>
    </div>
  );
}
