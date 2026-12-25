import { NextResponse } from 'next/server';
import {
  chatWithDocumentGemini,
  type ChatDocumentContext,
  type ChatHistoryMessageInput,
} from '@/lib/gemini';

export const maxDuration = 60;

const MAX_MESSAGE_CHARS = 4_000;
const MAX_HISTORY_ITEMS = 10;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'รูปแบบข้อมูลคำขอไม่ถูกต้อง (ต้องเป็น JSON)' },
        { status: 400 }
      );
    }

    const payload = (body ?? {}) as {
      message?: unknown;
      documentContext?: unknown;
      history?: unknown;
    };

    const message = typeof payload.message === 'string' ? payload.message.trim() : '';
    if (!message) {
      return NextResponse.json(
        { error: 'กรุณาพิมพ์คำถามที่ต้องการถาม AI' },
        { status: 400 }
      );
    }

    if (message.length > MAX_MESSAGE_CHARS) {
      return NextResponse.json(
        { error: `ข้อความยาวเกินกำหนด (สูงสุด ${MAX_MESSAGE_CHARS.toLocaleString()} ตัวอักษร)` },
        { status: 400 }
      );
    }

    let documentContext: ChatDocumentContext | null = null;
    if (payload.documentContext && typeof payload.documentContext === 'object') {
      const ctx = payload.documentContext as Record<string, unknown>;
      documentContext = {
        name: typeof ctx.name === 'string' ? ctx.name.slice(0, 200) : undefined,
        overview: typeof ctx.overview === 'string' ? ctx.overview.slice(0, 2_000) : undefined,
        topics: Array.isArray(ctx.topics)
          ? ctx.topics.map((t) => String(t).slice(0, 200)).slice(0, 10)
          : undefined,
        keywords: Array.isArray(ctx.keywords)
          ? ctx.keywords.map((k) => String(k).slice(0, 100)).slice(0, 15)
          : undefined,
        summary: Array.isArray(ctx.summary)
          ? ctx.summary.map((s) => String(s).slice(0, 500)).slice(0, 10)
          : undefined,
        extractedText:
          typeof ctx.extractedText === 'string' ? ctx.extractedText : undefined,
      };
    }

    const hasDocContent = Boolean(
      documentContext &&
        ((documentContext.overview && documentContext.overview.trim()) ||
          (documentContext.extractedText && documentContext.extractedText.trim()) ||
          (documentContext.summary && documentContext.summary.length > 0) ||
          (documentContext.topics && documentContext.topics.length > 0) ||
          (documentContext.keywords && documentContext.keywords.length > 0))
    );

    if (!hasDocContent) {
      return NextResponse.json(
        { error: 'กรุณาเลือกหรืออัปโหลดเอกสารอ้างอิงก่อนส่งคำถาม (โหมดอ้างอิงเฉพาะเอกสาร)' },
        { status: 400 }
      );
    }

    const history: ChatHistoryMessageInput[] = Array.isArray(payload.history)
      ? payload.history
          .filter(
            (item): item is { sender: string; text: string } =>
              Boolean(
                item &&
                  typeof item === 'object' &&
                  'sender' in item &&
                  'text' in item &&
                  typeof (item as Record<string, unknown>).text === 'string'
              )
          )
          .slice(-MAX_HISTORY_ITEMS)
          .map((item) => ({
            sender: item.sender === 'user' ? 'user' : 'ai',
            text: item.text.slice(0, 2_000),
          }))
      : [];

    const result = await chatWithDocumentGemini({
      message,
      documentContext,
      history,
    });

    return NextResponse.json({
      reply: result.reply,
      suggestedActions: result.suggestedActions,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    console.error('[API /chat] Chat error:', err);
    const message =
      err instanceof Error
        ? err.message
        : 'เกิดข้อผิดพลาดในการถาม-ตอบกับ AI กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
