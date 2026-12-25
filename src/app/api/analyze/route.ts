import { NextResponse } from 'next/server';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { analyzeDocumentWithGemini } from '@/lib/gemini';

export const maxDuration = 60;

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel Serverless body limit is ~4.5 MB)
const MAX_STORED_TEXT_CHARS = 50_000;

type SupportedFileType = 'pdf' | 'docx' | 'txt';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(fileName: string): SupportedFileType | null {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext === 'pdf' || ext === 'docx' || ext === 'txt') return ext;
  return null;
}

export async function POST(request: Request) {
  try {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: 'รูปแบบคำขอไม่ถูกต้อง (ต้องส่งไฟล์แบบ multipart/form-data)' },
        { status: 400 }
      );
    }
    const entry = formData.get('file');

    if (!entry || !(entry instanceof File)) {
      return NextResponse.json(
        { error: 'กรุณาแนบไฟล์เอกสารที่ต้องการวิเคราะห์ (.pdf, .docx, .txt)' },
        { status: 400 }
      );
    }

    const fileType = getFileExtension(entry.name);
    if (!fileType) {
      return NextResponse.json(
        { error: 'รองรับเฉพาะไฟล์ประเภท PDF, DOCX และ TXT เท่านั้น' },
        { status: 400 }
      );
    }

    if (entry.size === 0) {
      return NextResponse.json(
        { error: 'ไฟล์ที่เลือกไม่มีข้อมูล กรุณาเลือกไฟล์อื่น' },
        { status: 400 }
      );
    }

    if (entry.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'ขนาดไฟล์เกิน 4 MB กรุณาเลือกไฟล์ที่มีขนาดไม่เกิน 4 MB' },
        { status: 413 }
      );
    }

    const arrayBuffer = await entry.arrayBuffer();
    let extractedText = '';
    let pageCount = 1;

    try {
      if (fileType === 'txt') {
        extractedText = Buffer.from(arrayBuffer).toString('utf-8');
        pageCount = Math.max(1, Math.ceil(extractedText.length / 2200));
      } else if (fileType === 'docx') {
        const result = await mammoth.extractRawText({
          buffer: Buffer.from(arrayBuffer),
        });
        extractedText = result.value || '';
        pageCount = Math.max(1, Math.ceil(extractedText.length / 2200));
      } else if (fileType === 'pdf') {
        const pdf = await getDocumentProxy(new Uint8Array(arrayBuffer));
        const pdfResult = await extractText(pdf, { mergePages: true });
        pageCount = pdfResult.totalPages || 1;
        extractedText = Array.isArray(pdfResult.text)
          ? pdfResult.text.join('\n\n')
          : pdfResult.text || '';
      }
    } catch (extractErr) {
      console.error('[API /analyze] Text extraction failed:', extractErr);
      return NextResponse.json(
        {
          error:
            'ไม่สามารถอ่านข้อความจากไฟล์นี้ได้ กรุณาตรวจสอบว่าไฟล์ไม่เสียหายและไม่ได้ล็อกรหัสผ่าน',
        },
        { status: 422 }
      );
    }

    const normalizedText = extractedText.replace(/\r\n/g, '\n').trim();
    if (normalizedText.length < 20) {
      return NextResponse.json(
        {
          error:
            'ไม่พบข้อความที่เพียงพอในเอกสาร (หากเป็นไฟล์ PDF ที่สแกนจากรูปภาพ กรุณาใช้ไฟล์ที่มีข้อความคัดลอกได้)',
        },
        { status: 400 }
      );
    }

    const analysis = await analyzeDocumentWithGemini(normalizedText, entry.name);

    return NextResponse.json({
      name: entry.name,
      fileType,
      fileSize: formatFileSize(entry.size),
      pageCount,
      extractedText: normalizedText.slice(0, MAX_STORED_TEXT_CHARS),
      overview: analysis.overview,
      topics: analysis.topics,
      keywords: analysis.keywords,
      summary: analysis.summary,
      mindmap: analysis.mindmap,
      modelUsed: analysis.modelUsed,
    });
  } catch (err) {
    console.error('[API /analyze] Analysis error:', err);
    const message =
      err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการวิเคราะห์เอกสาร กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
