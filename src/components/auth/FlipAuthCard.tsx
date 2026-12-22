/*
 * From Uiverse.io by vamsidevendrakumar - https://uiverse.io/vamsidevendrakumar/soft-shrimp-94
 * MIT License, Copyright (c) vamsidevendrakumar (Vamsi Devendra Kumar)
 */
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  User,
  CheckCircle2,
  Loader2,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import {
  loginWithEmail,
  registerWithEmail,
  signInWithGoogle,
  sendPasswordReset,
  getAuthErrorMessage,
} from '@/lib/auth';
import { useAuth } from '@/hooks/useAuth';
import GoogleSignInButton from './GoogleSignInButton';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function FlipAuthCard() {
  const router = useRouter();
  const { refreshUser } = useAuth();

  const [isFlipped, setIsFlipped] = useState(false);

  // Login State (Front Side)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotMessage, setForgotMessage] = useState('');

  // Register State (Back Side)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirmPass, setShowRegConfirmPass] = useState(false);

  // Shared Status
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleFlip = (toRegister: boolean) => {
    setErrorMsg('');
    setForgotMessage('');
    setIsFlipped(toRegister);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setForgotMessage('');

    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail || !loginPassword) {
      setErrorMsg('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
      return;
    }

    setIsLoading(true);
    try {
      await loginWithEmail(trimmedEmail, loginPassword, rememberMe);
      router.replace('/dashboard');
    } catch (error) {
      setErrorMsg(getAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = regName.trim();
    const trimmedEmail = regEmail.trim();

    if (!trimmedName || !trimmedEmail || !regPassword || !regConfirmPassword) {
      setErrorMsg('กรุณากรอกข้อมูลการสมัครให้ครบทุกช่อง');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง กรุณากรอกอีเมลที่ใช้งานได้จริง');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }

    setIsLoading(true);
    try {
      await registerWithEmail(trimmedName, trimmedEmail, regPassword);
      await refreshUser();
      router.replace('/dashboard');
    } catch (error) {
      setErrorMsg(getAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setErrorMsg('');
    setForgotMessage('');
    setIsLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser) {
        router.replace('/dashboard');
      }
    } catch (error) {
      setErrorMsg(getAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setForgotMessage('');

    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail) {
      setErrorMsg('กรุณากรอกอีเมลของคุณในช่องอีเมลก่อนกดลืมรหัสผ่าน');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง กรุณากรอกอีเมลให้ถูกต้อง');
      return;
    }

    setIsResetting(true);
    try {
      await sendPasswordReset(trimmedEmail);
      setForgotMessage(`ส่งลิงก์รีเซ็ตรหัสผ่านไปยัง ${trimmedEmail} แล้ว กรุณาตรวจสอบกล่องจดหมายหรือ Spam`);
    } catch (error) {
      setErrorMsg(getAuthErrorMessage(error));
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className={`uiverse-flip-card ${isFlipped ? 'is-flipped' : ''}`}>
      <div className="uiverse-flip-card-inner">
        {/* ================= FRONT SIDE: SIGN IN ================= */}
        <div
          inert={isFlipped}
          aria-hidden={isFlipped}
          className={`uiverse-flip-card-front gw-glass p-7 sm:p-9 flex flex-col justify-between ${
            isFlipped ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <div>
            {/* Card Top Bar */}
            <div className="flex items-center justify-between gap-2 mb-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[var(--gw-accent)] text-white shadow-xs">
                <Sparkles className="w-3 h-3" />
                Sign In • เข้าสู่ระบบ
              </span>
              <button
                type="button"
                onClick={() => handleFlip(true)}
                disabled={isLoading}
                className="gw-button inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--gw-accent)] cursor-pointer disabled:opacity-60"
              >
                <RotateCw className="w-3.5 h-3.5" />
                สมัครสมาชิก
              </button>
            </div>

            <div className="mb-5">
              <h2 className="text-xl font-extrabold text-[var(--gw-text)]">ยินดีต้อนรับกลับมา!</h2>
              <p className="text-xs text-[var(--gw-text-muted)] mt-1">
                เข้าสู่พื้นที่ทำงาน MindMap AI ของคุณ
              </p>
            </div>

            {errorMsg && !isFlipped && (
              <div
                role="alert"
                className="mb-4 p-2.5 rounded-xl bg-[var(--gw-danger)]/10 border border-[var(--gw-danger)]/30 text-xs font-medium text-[var(--gw-danger)]"
              >
                {errorMsg}
              </div>
            )}

            {forgotMessage && !isFlipped && (
              <div
                role="status"
                className="mb-4 p-2.5 rounded-xl bg-[var(--gw-positive-bg)] border border-[var(--gw-positive)]/30 text-xs font-medium text-[var(--gw-positive)] flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{forgotMessage}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} noValidate className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-semibold text-[var(--gw-text)]">
                  อีเมล
                </label>
                <div className="gw-search relative rounded-xl">
                  <Mail className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    disabled={isLoading}
                    placeholder="email@gmail.com"
                    className="w-full h-11 pl-10 pr-4 text-xs sm:text-sm bg-transparent text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="text-xs font-semibold text-[var(--gw-text)]">
                    รหัสผ่าน
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={isLoading || isResetting}
                    className="text-[11px] font-semibold text-[var(--gw-accent)] hover:underline cursor-pointer disabled:opacity-60"
                  >
                    {isResetting ? 'กำลังส่งอีเมล...' : 'ลืมรหัสผ่าน?'}
                  </button>
                </div>
                <div className="gw-search relative rounded-xl">
                  <Lock className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showLoginPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={isLoading}
                    placeholder="กรอกรหัสผ่านของคุณ"
                    className="w-full h-11 pl-10 pr-11 text-xs sm:text-sm bg-transparent text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass(!showLoginPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] cursor-pointer"
                    aria-label={showLoginPass ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--gw-text-muted)] cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isLoading}
                  className="w-4 h-4 rounded accent-[var(--gw-accent)] cursor-pointer"
                />
                จดจำการเข้าสู่ระบบไว้ในอุปกรณ์นี้
              </label>

              <button
                type="submit"
                disabled={isLoading}
                className="gw-button-primary group w-full h-11 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    กำลังเข้าสู่ระบบ...
                  </>
                ) : (
                  <>
                    <span>เข้าสู่ระบบ</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Google Sign-In & Flip Footer */}
          <div className="pt-4 mt-4 border-t border-[var(--gw-border)] flex flex-col items-center gap-3">
            <GoogleSignInButton onClick={handleGoogleAuth} disabled={isLoading} />
            <div className="text-[11px] text-[var(--gw-text-muted)]">
              ยังไม่มีบัญชีผู้ใช้?{' '}
              <button
                type="button"
                onClick={() => handleFlip(true)}
                disabled={isLoading}
                className="font-bold text-[var(--gw-accent)] hover:underline cursor-pointer"
              >
                สร้างบัญชีใหม่
              </button>
            </div>
          </div>
        </div>

        {/* ================= BACK SIDE: REGISTER ================= */}
        <div
          inert={!isFlipped}
          aria-hidden={!isFlipped}
          className={`uiverse-flip-card-back gw-glass p-6 sm:p-8 flex flex-col justify-between ${
            isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div>
            {/* Card Top Bar */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[var(--secondary)] text-white shadow-xs">
                <User className="w-3 h-3" />
                Register • สมัครสมาชิก
              </span>
              <button
                type="button"
                onClick={() => handleFlip(false)}
                disabled={isLoading}
                className="gw-button inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--gw-accent)] cursor-pointer disabled:opacity-60"
              >
                <RotateCw className="w-3.5 h-3.5" />
                กลับไปเข้าสู่ระบบ
              </button>
            </div>

            <div className="mb-3.5">
              <h2 className="text-xl font-extrabold text-[var(--gw-text)]">สร้างบัญชีใหม่</h2>
              <p className="text-xs text-[var(--gw-text-muted)] mt-0.5">
                เริ่มต้นใช้งาน MindMap AI ฟรีสำหรับนักเรียนและนักศึกษา
              </p>
            </div>

            {errorMsg && isFlipped && (
              <div
                role="alert"
                className="mb-3 p-2.5 rounded-xl bg-[var(--gw-danger)]/10 border border-[var(--gw-danger)]/30 text-xs font-medium text-[var(--gw-danger)]"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-2.5">
              <div className="space-y-1">
                <label htmlFor="reg-name" className="text-xs font-semibold text-[var(--gw-text)]">
                  ชื่อ - นามสกุล
                </label>
                <div className="gw-search relative rounded-xl">
                  <User className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    disabled={isLoading}
                    placeholder="กรอกชื่อ - นามสกุลของคุณ"
                    className="w-full h-10 pl-10 pr-4 text-xs sm:text-sm bg-transparent text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-email" className="text-xs font-semibold text-[var(--gw-text)]">
                  อีเมล
                </label>
                <div className="gw-search relative rounded-xl">
                  <Mail className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    disabled={isLoading}
                    placeholder="email@gmail.com"
                    className="w-full h-10 pl-10 pr-4 text-xs sm:text-sm bg-transparent text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-password" className="text-xs font-semibold text-[var(--gw-text)]">
                  ตั้งรหัสผ่าน
                </label>
                <div className="gw-search relative rounded-xl">
                  <Lock className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-password"
                    type={showRegPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    disabled={isLoading}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                    className="w-full h-10 pl-10 pr-11 text-xs sm:text-sm bg-transparent text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass(!showRegPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] cursor-pointer"
                    aria-label={showRegPass ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  >
                    {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-confirm-password" className="text-xs font-semibold text-[var(--gw-text)]">
                  ยืนยันรหัสผ่าน
                </label>
                <div className="gw-search relative rounded-xl">
                  <ShieldCheck className="w-4 h-4 text-[var(--gw-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-confirm-password"
                    type={showRegConfirmPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    disabled={isLoading}
                    placeholder="กรอกรหัสผ่านอีกครั้ง"
                    className="w-full h-10 pl-10 pr-11 text-xs sm:text-sm bg-transparent text-[var(--gw-text)] placeholder-[var(--gw-text-subtle)] focus:outline-none rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegConfirmPass(!showRegConfirmPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--gw-text-muted)] hover:text-[var(--gw-text)] cursor-pointer"
                    aria-label={showRegConfirmPass ? 'ซ่อนยืนยันรหัสผ่าน' : 'แสดงยืนยันรหัสผ่าน'}
                  >
                    {showRegConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="gw-button-primary group w-full h-11 mt-1.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    กำลังสร้างบัญชี...
                  </>
                ) : (
                  <>
                    <span>สร้างบัญชีและเริ่มต้นใช้งาน</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="pt-3.5 mt-3.5 border-t border-[var(--gw-border)] flex flex-col items-center gap-2.5 text-center text-[11px] text-[var(--gw-text-muted)]">
            <GoogleSignInButton onClick={handleGoogleAuth} disabled={isLoading} />
            <div>
              มีบัญชีอยู่แล้ว?{' '}
              <button
                type="button"
                onClick={() => handleFlip(false)}
                disabled={isLoading}
                className="font-bold text-[var(--gw-accent)] hover:underline cursor-pointer"
              >
                พลิกกลับไปหน้าเข้าสู่ระบบ
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
