import { NextResponse } from 'next/server';
import { expandMindMapNodeGemini } from '@/lib/gemini';

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'รูปแบบคำขอไม่ถูกต้อง (ต้องเป็น JSON)' },
        { status: 400 }
      );
    }

    const payload = (body ?? {}) as {
      mindMapTitle?: unknown;
      nodeLabel?: unknown;
      nodeDescription?: unknown;
      existingChildren?: unknown;
      documentContext?: unknown;
    };

    const nodeLabel = typeof payload.nodeLabel === 'string' ? payload.nodeLabel.trim() : '';
    if (!nodeLabel) {
      return NextResponse.json(
        { error: 'กรุณาระบุชื่อหัวข้อของโหนดที่ต้องการให้ AI ขยายกิ่ง' },
        { status: 400 }
      );
    }

    const mindMapTitle =
      typeof payload.mindMapTitle === 'string'
        ? payload.mindMapTitle.trim().slice(0, 120)
        : 'Mind Map';
    const nodeDescription =
      typeof payload.nodeDescription === 'string'
        ? payload.nodeDescription.trim().slice(0, 400)
        : '';
    const existingChildren = Array.isArray(payload.existingChildren)
      ? payload.existingChildren.map((c) => String(c).trim()).filter(Boolean).slice(0, 20)
      : [];
    const documentContext =
      typeof payload.documentContext === 'string'
        ? payload.documentContext.slice(0, 4000)
        : undefined;

    const result = await expandMindMapNodeGemini({
      mindMapTitle,
      nodeLabel: nodeLabel.slice(0, 120),
      nodeDescription,
      existingChildren,
      documentContext,
    });

    return NextResponse.json({
      subtopics: result.subtopics,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    console.error('[API /mindmap/expand] Error:', err);
    const message =
      err instanceof Error
        ? err.message
        : 'ไม่สามารถขยายกิ่งด้วย AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
