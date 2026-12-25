'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  X,
  ArrowRight,
  ShieldCheck,
  Cpu,
  FileCheck2,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/hooks/useAuth';
import { createDocumentAndMindMap } from '@/lib/firestore';
import type { FileType } from '@/types';
import type { Edge, Node } from '@xyflow/react';

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (matches Vercel Serverless body limit)

type ProcessStep = 'idle' | 'uploading' | 'extracting' | 'analyzing' | 'saving' | 'done';

const STEP_LABELS: Record<Exclude<ProcessStep, 'idle'>, { label: string; progress: number }> = {
  uploading: { label: 'กำลังเตรียมและอัปโหลดไฟล์...', progress: 22 },
  extracting: { label: 'กำลังสกัดข้อความจากเอกสาร...', progress: 45 },
  analyzing: { label: 'Gemini AI กำลังสรุปเนื้อหาและสร้าง Mind Map...', progress: 74 },
  saving: { label: 'กำลังบันทึกลงคลังข้อมูลส่วนตัว (Firestore)...', progress: 92 },
  done: { label: 'วิเคราะห์และบันทึกเสร็จสมบูรณ์ กำลังเปิดหน้าสรุปผล...', progress: 100 },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function detectFileType(name: string): FileType | null {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf' || ext === 'docx' || ext === 'txt') return ext;
  return null;
}

export default function DocumentUploadPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [step, setStep] = useState<ProcessStep>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const isBusy = step !== 'idle' && step !== 'done';

  const selectFile = (file: File) => {
    setErrorMsg('');
    const type = detectFileType(file.name);
    if (!type) {
      setErrorMsg('รองรับเฉพาะไฟล์ประเภท PDF, DOCX และ TXT เท่านั้น');
      return;
    }
    if (file.size === 0) {
      setErrorMsg('ไฟล์ที่เลือกไม่มีข้อมูล กรุณาเลือกไฟล์อื่น');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('ขนาดไฟล์เกิน 4 MB กรุณาบีบอัดหรือเลือกไฟล์ที่มีขนาดไม่เกิน 4 MB');
      return;
    }
    setSelectedFile(file);
    setStep('idle');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      selectFile(e.target.files[0]);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isBusy) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      selectFile(e.dataTransfer.files[0]);
    }
  };

  const handleStartAnalyze = async () => {
    if (!selectedFile || isBusy) return;
    setErrorMsg('');

    if (!user) {
      setErrorMsg('กรุณาเข้าสู่ระบบก่อนอัปโหลดและวิเคราะห์เอกสาร เพื่อบันทึกข้อมูลลงบัญชีของคุณ');
      return;
    }

    let stepTimer: ReturnType<typeof setTimeout> | null = null;
    let stepTimer2: ReturnType<typeof setTimeout> | null = null;

    try {
      setStep('uploading');
      const formData = new FormData();
      formData.append('file', selectedFile);

      stepTimer = setTimeout(() => setStep('extracting'), 450);
      stepTimer2 = setTimeout(() => setStep('analyzing'), 1300);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      if (stepTimer) clearTimeout(stepTimer);
      if (stepTimer2) clearTimeout(stepTimer2);

      if (response.status === 413) {
        throw new Error('ขนาดไฟล์ใหญ่เกินขีดจำกัดของเซิร์ฟเวอร์ (สูงสุด 4 MB) กรุณาลดขนาดไฟล์แล้วลองใหม่อีกครั้ง');
      }

      const rawText = await response.text();
      let data: Record<string, unknown> | null = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          const preview = rawText.replace(/\s+/g, ' ').trim().slice(0, 160);
          throw new Error(
            response.ok
              ? 'เซิร์ฟเวอร์ตอบกลับข้อมูลไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'
              : `เซิร์ฟเวอร์เกิดข้อผิดพลาด (${response.status})${preview ? `: ${preview}` : ''}`
          );
        }
      }
      if (!response.ok || !data) {
        throw new Error(
          (typeof data?.error === 'string' && data.error) ||
            `ไม่สามารถวิเคราะห์เอกสารได้ (${response.status}) กรุณาลองใหม่อีกครั้ง`
        );
      }

      setStep('saving');

      const { documentId } = await createDocumentAndMindMap({
        userId: user.uid,
        file: selectedFile,
        name: data.name as string,
        fileType: data.fileType as FileType,
        fileSize: data.fileSize as string,
        pageCount: data.pageCount as number,
        extractedText: data.extractedText as string,
        overview: data.overview as string,
        topics: data.topics as string[],
        keywords: data.keywords as string[],
        summary: data.summary as string[],
        mindmap: data.mindmap as { title: string; nodes: Node[]; edges: Edge[] },
      });

      setStep('done');
      router.push(`/documents/${documentId}/analyze`);
    } catch (err) {
      if (stepTimer) clearTimeout(stepTimer);
      if (stepTimer2) clearTimeout(stepTimer2);
      setStep('idle');
      setErrorMsg(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการประมวลผลเอกสาร กรุณาลองใหม่อีกครั้ง'
      );
    }
  };

  const activeStepInfo = step !== 'idle' ? STEP_LABELS[step] : null;

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-6 pb-12">
        {/* Header */}
        <div className="gw-reveal text-center space-y-2">
          <div className="gw-badge inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            AI Document Processing
          </div>
          <h1 className="text-3xl font-extrabold text-[var(--gw-text)] tracking-tight">
            Upload Your Document
          </h1>
          <p className="text-sm text-[var(--gw-text-muted)] max-w-lg mx-auto">
            อัปโหลดเอกสารของคุณเพื่อให้ Gemini AI วิเคราะห์เนื้อหา สกัดแนวคิดสำคัญ และสร้างแผนผังความคิด (Mind Map) จริงอัตโนมัติ
          </p>
        </div>

        {/* Not logged in warning */}
        {!authLoading && !user && (
          <div className="gw-panel rounded-2xl p-4 border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[var(--gw-text)]">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>กรุณาเข้าสู่ระบบก่อนอัปโหลดเอกสาร เพื่อให้ระบบบันทึกไฟล์และ Mind Map ลงในบัญชีของคุณ</span>
            </div>
            <Link
              href="/login"
              className="gw-button-primary px-4 py-2 rounded-xl text-xs font-semibold shrink-0 text-center"
            >
              เข้าสู่ระบบ
            </Link>
          </div>
        )}

        {/* Upload Card */}
        <div className="gw-panel gw-reveal rounded-2xl p-6 sm:p-8">
          {/* Hidden real file input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf,.docx,.txt"
            disabled={isBusy}
            className="hidden"
          />

          {/* Drag & Drop Box */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !isBusy && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center transition duration-200 group ${
              isBusy ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            } ${
              isDragging
                ? 'border-[var(--gw-accent)] bg-[var(--gw-accent-soft)] scale-[0.99]'
                : 'border-[var(--gw-border-strong)] hover:border-[var(--gw-accent)] hover:bg-[var(--gw-accent-soft)]/40'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl gw-badge flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
              <UploadCloud className="w-8 h-8" />
            </div>

            <h3 className="font-bold text-base text-[var(--gw-text)]">
              ลากไฟล์มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์
            </h3>
            <p className="text-xs text-[var(--gw-text-muted)] mt-1.5">
              รองรับไฟล์ <strong className="text-[var(--gw-text)]">PDF, DOCX, TXT</strong> (ขนาดไฟล์สูงสุด 4 MB)
            </p>

            <button
              type="button"
              disabled={isBusy}
              className="gw-button-primary mt-5 px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              Browse Files
            </button>
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="mt-5 p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-500">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Selected File & Live Progress */}
          {selectedFile && (
            <div className="mt-6 p-4 rounded-xl gw-glass animate-in fade-in duration-200">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg gw-badge flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--gw-text)] truncate max-w-xs sm:max-w-md">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-[var(--gw-text-muted)]">
                      {formatFileSize(selectedFile.size)} • .{detectFileType(selectedFile.name)?.toUpperCase()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {activeStepInfo && (
                    <span className="text-xs font-semibold text-[var(--gw-accent)]">
                      {activeStepInfo.progress}%
                    </span>
                  )}
                  {!isBusy && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setStep('idle');
                        setErrorMsg('');
                      }}
                      className="p-1 rounded-md text-[var(--gw-text-muted)] hover:text-[var(--gw-danger)] cursor-pointer"
                      aria-label="ลบไฟล์ที่เลือก"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress bar when analyzing */}
              {activeStepInfo ? (
                <>
                  <div
                    className="w-full h-2 rounded-full overflow-hidden mt-3"
                    style={{ background: 'rgba(var(--gw-surface-rgb), 0.5)' }}
                  >
                    <div
                      className="h-full transition-[width] duration-500 ease-out rounded-full"
                      style={{
                        width: `${activeStepInfo.progress}%`,
                        background: 'var(--gw-accent)',
                      }}
                    />
                  </div>
                  <div
                    className={`mt-3 flex items-center gap-2 text-xs font-semibold ${
                      step === 'done' ? 'text-[var(--gw-positive)]' : 'text-[var(--gw-accent)]'
                    }`}
                  >
                    {step === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    )}
                    <span>{activeStepInfo.label}</span>
                  </div>
                </>
              ) : (
                <div className="mt-2 flex items-center gap-2 text-xs font-medium text-[var(--gw-positive)]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  เลือกไฟล์แล้ว กดปุ่ม &ldquo;Analyze Document&rdquo; เพื่อเริ่มวิเคราะห์ด้วย Gemini AI
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 pt-5 border-t gw-divider flex items-center justify-between">
            <Link
              href="/documents"
              className="gw-button px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cancel
            </Link>

            <button
              type="button"
              onClick={handleStartAnalyze}
              disabled={!selectedFile || isBusy}
              className={`px-6 py-2.5 rounded-xl text-xs font-semibold transition flex items-center gap-2 ${
                selectedFile && !isBusy
                  ? 'gw-button-primary shadow-md cursor-pointer'
                  : 'opacity-45 cursor-not-allowed gw-button'
              }`}
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  กำลังประมวลผล...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Analyze Document
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Informational Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="gw-panel gw-reveal p-4 rounded-2xl flex gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 border border-sky-500/20 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[var(--gw-text)]">1. สกัดข้อความอัจฉริยะ</h4>
              <p className="text-[11px] text-[var(--gw-text-muted)] mt-1 leading-relaxed">
                อ่านข้อความจากไฟล์ PDF, DOCX และ TXT บนเซิร์ฟเวอร์อย่างแม่นยำ
              </p>
            </div>
          </div>

          <div className="gw-panel gw-reveal p-4 rounded-2xl flex gap-3">
            <div className="w-9 h-9 rounded-xl gw-badge flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[var(--gw-text)]">2. วิเคราะห์ด้วย Gemini AI</h4>
              <p className="text-[11px] text-[var(--gw-text-muted)] mt-1 leading-relaxed">
                สรุปสาระสำคัญ แยกหัวข้อหลัก คำสำคัญ และจัดโครงสร้าง Mind Map อัตโนมัติ
              </p>
            </div>
          </div>

          <div className="gw-panel gw-reveal p-4 rounded-2xl flex gap-3">
            <div className="w-9 h-9 rounded-xl gw-positive flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[var(--gw-text)]">3. บันทึกส่วนตัวปลอดภัย</h4>
              <p className="text-[11px] text-[var(--gw-text-muted)] mt-1 leading-relaxed">
                แยกข้อมูลเอกสารและแผนผังตามบัญชีผู้ใช้ของคุณบน Cloud Firestore
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
