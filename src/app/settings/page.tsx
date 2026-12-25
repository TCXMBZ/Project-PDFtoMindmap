'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { updateProfile } from 'firebase/auth';
import {
  User,
  Shield,
  Palette,
  Sliders,
  Check,
  Save,
  HardDrive,
  Sparkles,
  Camera,
  Sun,
  Moon,
  RotateCcw,
  Image as ImageIcon,
  Settings as SettingsIcon,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import {
  useGlass,
  GLASS_LIMITS,
  GLASS_PRESETS,
  getMatchingPreset,
  GlassPresetName,
} from '@/components/layout/GlassContext';
import { mockUser } from '@/data/mockUser';
import { useAuth } from '@/hooks/useAuth';
import { sendPasswordReset, getAuthErrorMessage } from '@/lib/auth';
import {
  getUserDocuments,
  getUserMindMaps,
  getUserProfile,
  updateUserProfile,
} from '@/lib/firestore';
import type { DocumentItem } from '@/types';

type SettingsTab = 'profile' | 'account' | 'appearance' | 'preferences';

const WALLPAPER_PRESETS = [
  { label: 'Default Gradient', url: '' },
  {
    label: 'Emerald Mist',
    url: 'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=1600&q=80',
  },
  {
    label: 'Minimal Studio',
    url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80',
  },
];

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

function SettingsContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const initialTab: SettingsTab =
    initialTabParam === 'account' ||
    initialTabParam === 'appearance' ||
    initialTabParam === 'preferences'
      ? initialTabParam
      : 'profile';

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Glass & Theme Context
  const {
    glass,
    updateGlass,
    resetGlass,
    theme,
    setTheme,
    backgroundImage,
    setBackgroundImage,
  } = useGlass();

  const { user, refreshUser } = useAuth();

  // Form State
  const [name, setName] = useState(
    user?.displayName?.trim() || (user?.email ? user.email.split('@')[0] : '')
  );
  const [email, setEmail] = useState(user?.email || '');
  const [photoURL, setPhotoURL] = useState<string>(user?.photoURL || '');
  const [institution, setInstitution] = useState('');
  const [bio, setBio] = useState('');

  // Preferences State
  const [aiLanguage, setAiLanguage] = useState<'th' | 'en'>('th');
  const [autoSaveCanvas, setAutoSaveCanvas] = useState(true);
  const [emailNotif, setEmailNotif] = useState(true);

  // Account real stats
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [mindmapsCount, setMindmapsCount] = useState(0);
  const [loadedUid, setLoadedUid] = useState<string | null>(null);
  const isLoadingProfile = Boolean(user?.uid && loadedUid !== user.uid);

  // Save & feedback state
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resetStatus, setResetStatus] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // Avatar modal state & broken-image fallback tracking
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [avatarDraftUrl, setAvatarDraftUrl] = useState('');
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const [failedDraftPhotoUrl, setFailedDraftPhotoUrl] = useState<string | null>(null);

  const profilePhotoFailed = Boolean(photoURL && failedPhotoUrl === photoURL);
  const draftPhotoTrimmed = avatarDraftUrl.trim();
  const draftPhotoFailed = Boolean(draftPhotoTrimmed && failedDraftPhotoUrl === draftPhotoTrimmed);

  // Load real profile, preferences & storage stats from Firestore
  useEffect(() => {
    if (!user?.uid) return;

    let active = true;
    const currentUid = user.uid;

    Promise.all([
      getUserProfile(currentUid).catch(() => null),
      getUserDocuments(currentUid).catch(() => []),
      getUserMindMaps(currentUid).catch(() => []),
    ]).then(([profile, userDocs, userMaps]) => {
      if (!active) return;

      setEmail(user.email || '');
      setName(
        profile?.displayName?.trim() ||
          user.displayName?.trim() ||
          (user.email ? user.email.split('@')[0] : '')
      );
      setPhotoURL(profile?.photoURL ?? user.photoURL ?? '');
      setInstitution(profile?.institution || '');
      setBio(profile?.bio || '');

      if (profile?.preferences) {
        setAiLanguage(profile.preferences.aiLanguage);
        setAutoSaveCanvas(profile.preferences.autoSaveCanvas);
        setEmailNotif(profile.preferences.emailNotif);
      }

      setDocs(userDocs);
      setMindmapsCount(userMaps.length);
      setLoadedUid(currentUid);
    });

    return () => {
      active = false;
    };
  }, [user?.uid, user?.displayName, user?.email, user?.photoURL]);

  const totalUsedBytes = docs.reduce((sum, d) => sum + parseFileSizeToBytes(d.fileSize), 0);
  const totalLimitBytes = STORAGE_LIMIT_MB * 1024 * 1024;
  const usedPercent = Math.min(100, Math.round((totalUsedBytes / totalLimitBytes) * 1000) / 10);
  const remainingBytes = Math.max(0, totalLimitBytes - totalUsedBytes);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSavingProfile) return;
    setProfileFeedback(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setProfileFeedback({ type: 'err', text: 'กรุณากรอกชื่อ - นามสกุล' });
      return;
    }

    setIsSavingProfile(true);
    try {
      await updateProfile(user, { displayName: trimmedName });
      await updateUserProfile(user.uid, {
        displayName: trimmedName,
        institution,
        bio,
      });
      await refreshUser();
      setProfileFeedback({ type: 'ok', text: 'บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว!' });
      setTimeout(() => setProfileFeedback(null), 3000);
    } catch (err) {
      console.error('[SettingsPage] Failed to save profile:', err);
      setProfileFeedback({ type: 'err', text: getAuthErrorMessage(err) });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSavePreferences = async () => {
    if (!user || isSavingPrefs) return;
    setPrefsFeedback(null);
    setIsSavingPrefs(true);
    try {
      await updateUserProfile(user.uid, {
        preferences: {
          aiLanguage,
          autoSaveCanvas,
          emailNotif,
        },
      });
      setPrefsFeedback({ type: 'ok', text: 'บันทึกการตั้งค่าระบบเรียบร้อยแล้ว!' });
      setTimeout(() => setPrefsFeedback(null), 3000);
    } catch (err) {
      console.error('[SettingsPage] Failed to save preferences:', err);
      setPrefsFeedback({
        type: 'err',
        text: 'ไม่สามารถบันทึกการตั้งค่าได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleOpenAvatarModal = () => {
    setAvatarDraftUrl(photoURL);
    setAvatarModalOpen(true);
  };

  const handleApplyAvatar = async (nextUrl: string | null) => {
    if (!user || isSavingAvatar) return;
    setIsSavingAvatar(true);
    setProfileFeedback(null);
    try {
      const cleaned = nextUrl?.trim() || '';
      await updateProfile(user, { photoURL: cleaned });
      await updateUserProfile(user.uid, { photoURL: cleaned || null });
      setPhotoURL(cleaned);
      await refreshUser();
      setAvatarModalOpen(false);
      setProfileFeedback({ type: 'ok', text: 'อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว!' });
      setTimeout(() => setProfileFeedback(null), 3000);
    } catch (err) {
      console.error('[SettingsPage] Failed to update avatar:', err);
      setProfileFeedback({ type: 'err', text: 'ไม่สามารถอัปเดตรูปโปรไฟล์ได้ กรุณาตรวจสอบ URL' });
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const handlePasswordReset = async () => {
    const targetEmail = (user?.email || email).trim();
    if (!targetEmail || isResetting) return;
    setResetStatus('');
    setIsResetting(true);
    try {
      await sendPasswordReset(targetEmail);
      setResetStatus(`ส่งลิงก์เปลี่ยนรหัสผ่านไปยัง ${targetEmail} แล้ว`);
    } catch (error) {
      setResetStatus(getAuthErrorMessage(error));
    } finally {
      setIsResetting(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: 'profile', label: 'ข้อมูลส่วนตัว (Profile)', icon: User },
    { id: 'account', label: 'บัญชีและการจัดเก็บ (Account)', icon: Shield },
    { id: 'appearance', label: 'หน้าตาและกระจก (Appearance)', icon: Palette },
    { id: 'preferences', label: 'การตั้งค่าระบบ (Preferences)', icon: Sliders },
  ];

  const isPresetActive = (presetName: GlassPresetName) =>
    getMatchingPreset(glass) === presetName;

  return (
    <AppLayout>
      <div className="max-w-5xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="gw-panel gw-reveal rounded-2xl p-5 sm:p-6 flex items-start justify-between gap-4">
          <div>
            <span className="gw-badge inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full">
              <SettingsIcon className="w-3.5 h-3.5" />
              Workspace Settings
            </span>
            <h1 className="text-2xl font-extrabold text-[var(--gw-text)] mt-2 tracking-tight">
              Settings & Preferences
            </h1>
            <p className="text-sm text-[var(--gw-text-muted)] mt-1">
              จัดการโปรไฟล์ผู้ใช้งาน การจัดเก็บข้อมูล รูปแบบกระจก ธีม และการตั้งค่า AI (เชื่อม Firestore จริง)
            </p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="gw-segment gw-reveal grid grid-cols-2 lg:grid-cols-4 gap-1.5 p-1.5 rounded-2xl">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`cursor-pointer flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                  isActive
                    ? 'gw-segment-active'
                    : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Profile */}
        {activeTab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="gw-panel gw-reveal rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[var(--gw-border)]">
              <div className="relative w-20 h-20 shrink-0">
                {photoURL && !profilePhotoFailed ? (
                  <img
                    src={photoURL}
                    alt={name || 'User Avatar'}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedPhotoUrl(photoURL)}
                    className="w-20 h-20 rounded-full object-cover ring-4 ring-[var(--gw-accent-soft)]"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-[var(--gw-accent)] text-white text-2xl font-bold flex items-center justify-center ring-4 ring-[var(--gw-accent-soft)]">
                    {(name.charAt(0) || email.charAt(0) || 'U').toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleOpenAvatarModal}
                  className="cursor-pointer absolute bottom-0 right-0 p-1.5 rounded-full gw-button-primary shadow-sm"
                  title="เปลี่ยนรูปโปรไฟล์"
                  aria-label="เปลี่ยนรูปภาพประจำตัว"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <h3 className="font-bold text-base text-[var(--gw-text)]">
                  {name || 'ผู้ใช้งาน MindMap AI'}
                </h3>
                <p className="text-xs text-[var(--gw-text-muted)]">{email}</p>
                <div className="gw-badge mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold">
                  <Sparkles className="w-3 h-3" />
                  {mockUser.plan}
                </div>
              </div>
            </div>

            {isLoadingProfile ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--gw-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--gw-accent)]" />
                กำลังโหลดข้อมูลโปรไฟล์จาก Firestore...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text-muted)]">
                    ชื่อ - นามสกุล
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[rgba(var(--gw-surface-rgb),0.55)] border border-[var(--gw-border)] rounded-xl text-[var(--gw-text)] focus:outline-none focus:border-[var(--gw-accent)]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--gw-text-muted)]">
                    อีเมล (บัญชีเข้าสู่ระบบ)
                  </label>
                  <input
                    type="email"
                    value={email}
                    readOnly
                    disabled
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[rgba(var(--gw-surface-rgb),0.35)] border border-[var(--gw-border)] rounded-xl text-[var(--gw-text-muted)] cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold text-[var(--gw-text-muted)]">
                    สถาบัน / สถานศึกษา
                  </label>
                  <input
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="เช่น วิทยาลัยเทคนิค / มหาวิทยาลัย"
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[rgba(var(--gw-surface-rgb),0.55)] border border-[var(--gw-border)] rounded-xl text-[var(--gw-text)] focus:outline-none focus:border-[var(--gw-accent)]"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold text-[var(--gw-text-muted)]">
                    ข้อมูลแนะนำตัวย่อ
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="สาขาวิชา ความสนใจ หรือข้อมูลสั้นๆ เกี่ยวกับคุณ"
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[rgba(var(--gw-surface-rgb),0.55)] border border-[var(--gw-border)] rounded-xl text-[var(--gw-text)] focus:outline-none focus:border-[var(--gw-accent)] resize-none"
                  />
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[var(--gw-border)] flex items-center justify-between gap-3 flex-wrap">
              {profileFeedback ? (
                <span
                  className={`text-xs font-semibold flex items-center gap-1.5 ${
                    profileFeedback.type === 'ok'
                      ? 'text-[var(--gw-positive)]'
                      : 'text-rose-500'
                  }`}
                >
                  {profileFeedback.type === 'ok' ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  {profileFeedback.text}
                </span>
              ) : (
                <span className="text-xs text-[var(--gw-text-subtle)]">
                  แก้ไขข้อมูลแล้วกดปุ่มบันทึกเพื่ออัปเดต Firebase Auth & Firestore
                </span>
              )}

              <button
                type="submit"
                disabled={isSavingProfile || isLoadingProfile}
                className="cursor-pointer gw-button-primary px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-60"
              >
                {isSavingProfile ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {isSavingProfile ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Account */}
        {activeTab === 'account' && (
          <div className="gw-panel gw-reveal rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-4">
              <h3 className="font-bold text-base text-[var(--gw-text)] flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-[var(--gw-accent)]" />
                พื้นที่จัดเก็บเอกสารจริง (Cloud Storage & Firestore)
              </h3>
              <div className="p-4 rounded-xl bg-[rgba(var(--gw-surface-rgb),0.5)] border border-[var(--gw-border)] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--gw-text)]">
                    ใช้งานแล้ว {formatBytes(totalUsedBytes)}
                  </span>
                  <span className="text-[var(--gw-text-muted)]">
                    จากทั้งหมด {STORAGE_LIMIT_MB} MB
                  </span>
                </div>
                <div className="w-full bg-[rgba(var(--gw-surface-rgb),0.6)] h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[var(--gw-accent)] h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${Math.max(usedPercent, docs.length > 0 ? 1 : 0)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--gw-text-muted)] flex-wrap gap-2">
                  <span>เหลือพื้นที่อีก {formatBytes(remainingBytes)}</span>
                  <span>
                    เอกสารทั้งหมด {docs.length} ไฟล์ • Mind Maps {mindmapsCount} แผนผัง
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--gw-border)] space-y-3">
              <h4 className="font-bold text-sm text-[var(--gw-text)]">
                ความปลอดภัยของบัญชี
              </h4>
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={isResetting}
                className="cursor-pointer gw-button px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-60"
              >
                {isResetting ? 'กำลังส่งอีเมล...' : 'ส่งอีเมลเปลี่ยนรหัสผ่าน (Reset Password)'}
              </button>
              {resetStatus && (
                <p className="text-xs font-medium text-[var(--gw-accent)]">{resetStatus}</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Glass & Theme Appearance */}
        {activeTab === 'appearance' && (
          <div className="gw-panel gw-reveal rounded-2xl p-6 sm:p-8 space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-[var(--gw-text)]">
                  Glass & Theme Appearance
                </h3>
                <p className="text-xs text-[var(--gw-text-muted)] mt-0.5">
                  ปรับแต่งโหมดสี ความเบลอของกระจก ความโปร่งแสง และภาพพื้นหลังได้แบบเรียลไทม์
                </p>
              </div>
              <button
                type="button"
                onClick={resetGlass}
                className="cursor-pointer gw-button px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                รีเซ็ตค่าเริ่มต้น
              </button>
            </div>

            {/* Theme Mode */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-[var(--gw-text-muted)] uppercase tracking-wider">
                โหมดสี (Theme Mode)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`cursor-pointer p-4 rounded-xl border text-left flex items-center justify-between transition ${
                    theme === 'light'
                      ? 'border-[var(--gw-accent)] bg-[var(--gw-accent-soft)]'
                      : 'border-[var(--gw-border)] bg-[rgba(var(--gw-surface-rgb),0.45)] hover:border-[var(--gw-border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center">
                      <Sun className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-xs text-[var(--gw-text)]">Light Mode</p>
                      <p className="text-[11px] text-[var(--gw-text-muted)] mt-0.5">
                        โทนสว่างอบอุ่น สบายตา
                      </p>
                    </div>
                  </div>
                  {theme === 'light' && (
                    <Check className="w-4 h-4 text-[var(--gw-accent)]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`cursor-pointer p-4 rounded-xl border text-left flex items-center justify-between transition ${
                    theme === 'dark'
                      ? 'border-[var(--gw-accent)] bg-[var(--gw-accent-soft)]'
                      : 'border-[var(--gw-border)] bg-[rgba(var(--gw-surface-rgb),0.45)] hover:border-[var(--gw-border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                      <Moon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-xs text-[var(--gw-text)]">Dark Mode</p>
                      <p className="text-[11px] text-[var(--gw-text-muted)] mt-0.5">
                        โทนมืด Emerald-Slate ถนอมสายตา
                      </p>
                    </div>
                  </div>
                  {theme === 'dark' && (
                    <Check className="w-4 h-4 text-[var(--gw-accent)]" />
                  )}
                </button>
              </div>
            </div>

            {/* Glass Presets */}
            <div className="space-y-2.5 pt-4 border-t border-[var(--gw-border)]">
              <label className="text-xs font-semibold text-[var(--gw-text-muted)] uppercase tracking-wider">
                รูปแบบกระจกสำเร็จรูป (Glass Presets)
              </label>
              <div className="gw-segment inline-flex items-center p-1 rounded-xl gap-1">
                {(['Clear', 'Frosted', 'Solid'] as GlassPresetName[]).map((preset) => {
                  const active = isPresetActive(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateGlass(GLASS_PRESETS[preset])}
                      className={`cursor-pointer px-4 py-2 rounded-lg text-xs font-semibold transition ${
                        active
                          ? 'gw-segment-active'
                          : 'text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Glass Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[var(--gw-border)]">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--gw-text)]">Blur (ความเบลอ)</span>
                  <span className="text-[var(--gw-text-muted)]">{glass.blur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={glass.blur}
                  onChange={(e) => updateGlass({ blur: Number(e.target.value) })}
                  className="w-full accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--gw-text)]">
                    Opacity (ความทึบผิว)
                  </span>
                  <span className="text-[var(--gw-text-muted)]">
                    {Math.round(glass.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={GLASS_LIMITS.opacity.min}
                  max={GLASS_LIMITS.opacity.max}
                  step={GLASS_LIMITS.opacity.step}
                  value={glass.opacity}
                  onChange={(e) => updateGlass({ opacity: Number(e.target.value) })}
                  className="w-full accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--gw-text)]">
                    Saturation (ความอิ่มสี)
                  </span>
                  <span className="text-[var(--gw-text-muted)]">{glass.saturation}%</span>
                </div>
                <input
                  type="range"
                  min={GLASS_LIMITS.saturation.min}
                  max={GLASS_LIMITS.saturation.max}
                  step={GLASS_LIMITS.saturation.step}
                  value={glass.saturation}
                  onChange={(e) => updateGlass({ saturation: Number(e.target.value) })}
                  className="w-full accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--gw-text)]">
                    Tint Strength (สีเคลือบกระจก)
                  </span>
                  <span className="text-[var(--gw-text-muted)]">
                    {Math.round(glass.tint * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={GLASS_LIMITS.tint.min}
                  max={GLASS_LIMITS.tint.max}
                  step={GLASS_LIMITS.tint.step}
                  value={glass.tint}
                  onChange={(e) => updateGlass({ tint: Number(e.target.value) })}
                  className="w-full accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--gw-text)]">
                    Edge Highlight (แสงขอบกระจก)
                  </span>
                  <span className="text-[var(--gw-text-muted)]">
                    {Math.round(glass.edge * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={glass.edge}
                  onChange={(e) => updateGlass({ edge: Number(e.target.value) })}
                  className="w-full accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>
            </div>

            {/* Background URL */}
            <div className="space-y-3 pt-4 border-t border-[var(--gw-border)]">
              <label className="text-xs font-semibold text-[var(--gw-text)] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[var(--gw-accent)]" />
                Background Wallpaper URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  value={backgroundImage}
                  onChange={(e) => setBackgroundImage(e.target.value)}
                  placeholder="วาง URL รูปภาพพื้นหลัง หรือเว้นว่างเพื่อใช้ Gradient เริ่มต้น"
                  className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-[rgba(var(--gw-surface-rgb),0.55)] border border-[var(--gw-border)] rounded-xl text-[var(--gw-text)] placeholder:text-[var(--gw-text-subtle)] focus:outline-none focus:border-[var(--gw-accent)]"
                />
                {backgroundImage && (
                  <button
                    type="button"
                    onClick={() => setBackgroundImage('')}
                    className="cursor-pointer gw-button px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
                  >
                    ล้างพื้นหลัง
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {WALLPAPER_PRESETS.map((wp) => {
                  const active = backgroundImage === wp.url;
                  return (
                    <button
                      key={wp.label}
                      type="button"
                      onClick={() => setBackgroundImage(wp.url)}
                      className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        active
                          ? 'border-[var(--gw-accent)] bg-[var(--gw-accent-soft)] text-[var(--gw-accent)]'
                          : 'border-[var(--gw-border)] bg-[rgba(var(--gw-surface-rgb),0.45)] text-[var(--gw-text-muted)] hover:text-[var(--gw-text)]'
                      }`}
                    >
                      {wp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography Info */}
            <div className="pt-4 border-t border-[var(--gw-border)] space-y-2">
              <label className="text-xs font-semibold text-[var(--gw-text-muted)]">
                ฟอนต์หลักที่ใช้ในระบบ
              </label>
              <div className="p-3 bg-[rgba(var(--gw-surface-rgb),0.5)] rounded-xl text-xs text-[var(--gw-text-muted)] border border-[var(--gw-border)]">
                <strong className="text-[var(--gw-text)]">Sarabun</strong> (ภาษาไทย) &{' '}
                <strong className="text-[var(--gw-text)]">Inter</strong> (ภาษาอังกฤษ / โค้ด)
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Preferences */}
        {activeTab === 'preferences' && (
          <div className="gw-panel gw-reveal rounded-2xl p-6 sm:p-8 space-y-6">
            <h3 className="font-bold text-base text-[var(--gw-text)]">
              การตั้งค่าการทำงานของ AI และพื้นที่ทำงาน
            </h3>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[rgba(var(--gw-surface-rgb),0.5)] border border-[var(--gw-border)]">
                <div>
                  <p className="font-bold text-[var(--gw-text)]">
                    ภาษาหลักในการสรุปเนื้อหา
                  </p>
                  <p className="text-[11px] text-[var(--gw-text-muted)] mt-0.5">
                    ภาษาที่ AI จะใช้สร้าง Mind Map และข้อความสรุป
                  </p>
                </div>
                <select
                  value={aiLanguage}
                  onChange={(e) => setAiLanguage(e.target.value as 'th' | 'en')}
                  className="cursor-pointer px-3 py-1.5 rounded-lg bg-[rgba(var(--gw-surface-rgb),0.8)] border border-[var(--gw-border)] font-semibold text-[var(--gw-accent)] focus:outline-none"
                >
                  <option value="th">ภาษาไทย (Thai)</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[rgba(var(--gw-surface-rgb),0.5)] border border-[var(--gw-border)]">
                <div>
                  <p className="font-bold text-[var(--gw-text)]">
                    บันทึกการแก้ไขอัตโนมัติ (Auto-save Canvas)
                  </p>
                  <p className="text-[11px] text-[var(--gw-text-muted)] mt-0.5">
                    บันทึกตำแหน่งโหนดและเส้นโยงลง Firestore อัตโนมัติทุกครั้งที่มีการแก้ไข
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoSaveCanvas}
                  onChange={(e) => setAutoSaveCanvas(e.target.checked)}
                  className="w-4 h-4 accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[rgba(var(--gw-surface-rgb),0.5)] border border-[var(--gw-border)]">
                <div>
                  <p className="font-bold text-[var(--gw-text)]">การแจ้งเตือนทางอีเมล</p>
                  <p className="text-[11px] text-[var(--gw-text-muted)] mt-0.5">
                    รับแจ้งเตือนเมื่อมีผู้แชร์แผนผังความคิดให้คุณ
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={emailNotif}
                  onChange={(e) => setEmailNotif(e.target.checked)}
                  className="w-4 h-4 accent-[var(--gw-accent)] cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--gw-border)] flex items-center justify-between gap-3 flex-wrap">
              {prefsFeedback ? (
                <span
                  className={`text-xs font-semibold flex items-center gap-1.5 ${
                    prefsFeedback.type === 'ok'
                      ? 'text-[var(--gw-positive)]'
                      : 'text-rose-500'
                  }`}
                >
                  {prefsFeedback.type === 'ok' ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  {prefsFeedback.text}
                </span>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={handleSavePreferences}
                disabled={isSavingPrefs}
                className="cursor-pointer gw-button-primary px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-60"
              >
                {isSavingPrefs ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {isSavingPrefs ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Avatar URL Modal */}
      {avatarModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAvatarModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="gw-popover rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
          >
            <div className="p-5 border-b gw-divider flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl gw-badge flex items-center justify-center">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[var(--gw-text)]">เปลี่ยนรูปโปรไฟล์</h3>
                  <p className="text-[11px] text-[var(--gw-text-muted)]">วางลิงก์รูปภาพ (URL) หรือใช้ตัวอักษรย่อ</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAvatarModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-col items-center gap-2">
                {draftPhotoTrimmed && !draftPhotoFailed ? (
                  <img
                    src={draftPhotoTrimmed}
                    alt="Avatar Preview"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedDraftPhotoUrl(draftPhotoTrimmed)}
                    className="w-20 h-20 rounded-full object-cover ring-4 ring-[var(--gw-accent-soft)]"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-[var(--gw-accent)] text-white text-2xl font-bold flex items-center justify-center ring-4 ring-[var(--gw-accent-soft)]">
                    {(name.charAt(0) || email.charAt(0) || 'U').toUpperCase()}
                  </div>
                )}
                {draftPhotoFailed && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    ไม่สามารถโหลดรูปจาก URL นี้ได้ ระบบจะแสดงตัวอักษรย่อแทน
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--gw-text)]">URL รูปภาพ</label>
                <input
                  type="url"
                  value={avatarDraftUrl}
                  onChange={(e) => setAvatarDraftUrl(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="gw-search w-full h-10 px-3 text-xs rounded-xl text-[var(--gw-text)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSavingAvatar}
                  onClick={() => handleApplyAvatar(null)}
                  className="gw-button px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  ล้างรูป (ใช้อักษรย่อ)
                </button>
                <button
                  type="button"
                  disabled={isSavingAvatar}
                  onClick={() => handleApplyAvatar(avatarDraftUrl)}
                  className="gw-button-primary px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSavingAvatar && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  บันทึกรูปภาพ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[var(--gw-text-muted)]">
          กำลังโหลดการตั้งค่า...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
