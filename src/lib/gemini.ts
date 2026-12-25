import { GoogleGenAI } from '@google/genai';
import type { Edge, Node } from '@xyflow/react';
import { computeMindMapLayout } from './mindmapLayouts';

export interface AnalyzedMindMap {
  title: string;
  nodes: Node[];
  edges: Edge[];
}

export interface DocumentAnalysisResult {
  overview: string;
  topics: string[];
  keywords: string[];
  summary: string[];
  mindmap: AnalyzedMindMap;
  modelUsed: string;
}

interface RawBranchInput {
  label?: string;
  description?: string;
  subtopics?: Array<{
    label?: string;
    description?: string;
  }>;
}

interface RawGeminiPayload {
  title?: string;
  overview?: string;
  topics?: string[];
  keywords?: string[];
  summary?: string[];
  rootLabel?: string;
  rootDescription?: string;
  branches?: RawBranchInput[];
}

const MODELS = [
  'gemini-helium',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;
const COOLDOWN_MS = 60_000;
const MAX_INPUT_CHARS = 32_000;

const BRANCH_COLORS = [
  '#0f766e', // Emerald teal
  '#0284c7', // Sky blue
  '#7c3aed', // Violet
  '#d97706', // Amber
  '#059669', // Green
  '#e11d48', // Rose
  '#4f46e5', // Indigo
  '#0d9488', // Teal
];

interface KeyPoolState {
  roundRobinIndex: number;
  cooldownUntil: Record<string, number>;
}

const globalForGemini = globalThis as typeof globalThis & {
  __mindmapGeminiPoolState?: KeyPoolState;
};

function getPoolState(): KeyPoolState {
  if (!globalForGemini.__mindmapGeminiPoolState) {
    globalForGemini.__mindmapGeminiPoolState = {
      roundRobinIndex: 0,
      cooldownUntil: {},
    };
  }
  return globalForGemini.__mindmapGeminiPoolState;
}

export function getConfiguredGeminiKeys(): string[] {
  const multi = process.env.GEMINI_API_KEYS || '';
  const single = process.env.GEMINI_API_KEY || '';
  const raw = multi.trim() ? multi : single;
  const seen = new Set<string>();
  const keys: string[] = [];

  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/^["']|["']$/g, '');
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      keys.push(trimmed);
    }
  }
  return keys;
}

function getKeyFingerprint(key: string): string {
  return key.length > 8 ? `***${key.slice(-6)}` : '***';
}

function isRotatableError(error: unknown): boolean {
  if (!error) return false;
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = Number(errObj.status ?? errObj.code ?? 0);
  if (status === 429 || status === 401 || status === 403) {
    return true;
  }
  const msg = String(errObj.message || error).toUpperCase();
  return (
    msg.includes('429') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('RATE_LIMIT') ||
    msg.includes('QUOTA') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('UNAUTHENTICATED')
  );
}

function isModelOverloadedError(error: unknown): boolean {
  if (!error) return false;
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = Number(errObj.status ?? errObj.code ?? 0);
  if (status === 503) return true;
  const msg = String(errObj.message || error).toUpperCase();
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('OVERLOADED') ||
    msg.includes('HIGH DEMAND')
  );
}

function isModelNotFoundError(error: unknown): boolean {
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = Number(errObj.status ?? errObj.code ?? 0);
  if (status === 404) return true;
  const msg = String(errObj.message || error).toUpperCase();
  return msg.includes('NOT_FOUND') || msg.includes('NO LONGER AVAILABLE');
}

function isRateLimitError(error: unknown): boolean {
  const errObj = error as { status?: number; code?: number; message?: string };
  const status = Number(errObj.status ?? errObj.code ?? 0);
  if (status === 429) return true;
  const msg = String(errObj.message || error).toUpperCase();
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('QUOTA');
}

function buildOrderedCandidateKeys(keys: string[], state: KeyPoolState): string[] {
  const now = Date.now();
  const len = keys.length;
  const start = state.roundRobinIndex % len;
  state.roundRobinIndex = (start + 1) % len;

  const ready: string[] = [];
  const cooling: string[] = [];

  for (let i = 0; i < len; i++) {
    const key = keys[(start + i) % len];
    const until = state.cooldownUntil[key] || 0;
    if (until <= now) {
      ready.push(key);
    } else {
      cooling.push(key);
    }
  }

  return ready.length > 0 ? ready : cooling;
}

function extractJsonObject(rawText: string): RawGeminiPayload {
  const trimmed = rawText.trim();
  // Strip markdown code fences if present
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as RawGeminiPayload;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as RawGeminiPayload;
    }
    throw new Error('ไม่สามารถแปลงผลลัพธ์ JSON จาก AI ได้');
  }
}

/**
 * Build non-overlapping React Flow nodes & edges compatible with CustomNode.tsx
 * Root node centered, branches split evenly left/right, subtopics fanned vertically.
 */
function buildMindMapGraph(
  payload: RawGeminiPayload,
  fallbackTitle: string
): AnalyzedMindMap {
  const safeBranches: RawBranchInput[] =
    Array.isArray(payload.branches) && payload.branches.length > 0
      ? payload.branches.slice(0, 8)
      : (payload.topics || []).slice(0, 6).map((t) => ({
          label: t,
          description: '',
          subtopics: [],
        }));

  const rootLabel = (payload.rootLabel || payload.title || fallbackTitle).trim().slice(0, 60);
  const rootDescription = (payload.rootDescription || payload.overview || '').trim().slice(0, 140);

  const nodes: Node[] = [
    {
      id: 'root',
      type: 'custom',
      position: { x: 0, y: 0 },
      data: {
        label: rootLabel,
        description: rootDescription,
        level: 'root',
        color: '#0f766e',
        fontSize: '16px',
      },
    },
  ];
  const edges: Edge[] = [];

  // Push branches and subtopics sequentially in natural order (1 -> 2 -> 3 -> ...)
  safeBranches.forEach((branch, idx) => {
    const branchId = `branch-${idx + 1}`;
    const color = BRANCH_COLORS[idx % BRANCH_COLORS.length];
    const branchLabel = (branch.label || `หัวข้อที่ ${idx + 1}`).trim().slice(0, 55);
    const branchDesc = (branch.description || '').trim().slice(0, 120);

    nodes.push({
      id: branchId,
      type: 'custom',
      position: { x: 0, y: 0 },
      data: {
        label: `${idx + 1}. ${branchLabel}`,
        description: branchDesc,
        level: 'branch',
        color,
        fontSize: '14px',
      },
    });

    edges.push({
      id: `e-root-${branchId}`,
      source: 'root',
      target: branchId,
      type: 'default',
      zIndex: 0,
      animated: true,
      style: { stroke: color, strokeWidth: 2 },
    });

    const subtopics = (Array.isArray(branch.subtopics) ? branch.subtopics : []).slice(0, 5);
    subtopics.forEach((sub, sIdx) => {
      const subId = `sub-${idx + 1}-${sIdx + 1}`;
      const subLabel = (sub.label || `ประเด็นย่อย ${sIdx + 1}`).trim().slice(0, 55);
      const subDesc = (sub.description || '').trim().slice(0, 110);

      nodes.push({
        id: subId,
        type: 'custom',
        position: { x: 0, y: 0 },
        data: {
          label: subLabel,
          description: subDesc,
          level: 'subtopic',
          color: '#FFFFFF',
          fontSize: '12px',
        },
      });

      edges.push({
        id: `e-${branchId}-${subId}`,
        source: branchId,
        target: subId,
        type: 'default',
        zIndex: 0,
        style: { stroke: '#64748b', strokeWidth: 1.75 },
      });
    });
  });

  // Run collision-free balanced layout engine (first half right, second half left, natural order)
  const laidOut = computeMindMapLayout(nodes, edges, 'balanced', {
    resetManualHandles: true,
  });

  return {
    title: (payload.title || fallbackTitle).trim().slice(0, 80),
    nodes: laidOut.nodes,
    edges: laidOut.edges,
  };
}

function buildAnalysisPrompt(text: string, fileName: string): string {
  const truncated =
    text.length > MAX_INPUT_CHARS
      ? `${text.slice(0, MAX_INPUT_CHARS)}\n\n[...ข้อความส่วนที่เหลือถูกตัดทอนเนื่องจากความยาวเกินกำหนด...]`
      : text;

  return `คุณคือผู้เชี่ยวชาญด้านการสรุปเอกสารและออกแบบแผนผังความคิด (Mind Map) ทางการศึกษา
จงวิเคราะห์เนื้อหาจากเอกสารชื่อ "${fileName}" ด้านล่างนี้ และตอบกลับเป็น JSON Object ที่ถูกต้องเท่านั้น (ห้ามมีข้อความอื่นนอก JSON)

ข้อกำหนด:
1. ใช้ภาษาไทยเป็นหลัก (หรือใช้ภาษาเดียวกับเอกสารหากเอกสารเป็นภาษาอังกฤษทั้งหมด) โดยคงศัพท์เทคนิคสำคัญไว้ได้
2. โครงสร้าง JSON ต้องตรงตามรูปแบบนี้ทุกคีย์:
{
  "title": "ชื่อแผนผังความคิดสั้นๆ กระชับ",
  "overview": "ภาพรวมเนื้อหาเอกสาร 2-4 ประโยค",
  "topics": ["หัวข้อหลัก 1", "หัวข้อหลัก 2", "... (4-8 หัวข้อ)"],
  "keywords": ["คำสำคัญ 1", "คำสำคัญ 2", "... (6-12 คำ)"],
  "summary": ["ประเด็นสรุป 1", "ประเด็นสรุป 2", "... (5-8 ข้อ)"],
  "rootLabel": "ชื่อหัวข้อศูนย์กลางของ Mind Map (สั้น กระชับ)",
  "rootDescription": "คำอธิบายสั้นๆ ของหัวข้อศูนย์กลาง ไม่เกิน 1 ประโยค",
  "branches": [
    {
      "label": "ชื่อกิ่งหัวข้อหลัก (สั้น กระชับ ไม่ต้องใส่เลขนำหน้า)",
      "description": "คำอธิบายสั้นๆ 1 ประโยค",
      "subtopics": [
        {
          "label": "หัวข้อย่อย (สั้น กระชับ)",
          "description": "คำอธิบายสั้นๆ ไม่เกิน 1 ประโยค"
        }
      ]
    }
  ]
}
3. สร้าง branches จำนวน 4 ถึง 6 กิ่ง แต่ละกิ่งมี subtopics 2 ถึง 4 ข้อย่อย

เนื้อหาเอกสาร:
"""
${truncated}
"""`;
}

export interface ChatDocumentContext {
  name?: string;
  overview?: string;
  topics?: string[];
  keywords?: string[];
  summary?: string[];
  extractedText?: string;
}

export interface ChatHistoryMessageInput {
  sender: 'user' | 'ai';
  text: string;
}

export interface ChatWithDocumentInput {
  message: string;
  documentContext?: ChatDocumentContext | null;
  history?: ChatHistoryMessageInput[];
}

export interface ChatWithDocumentResult {
  reply: string;
  suggestedActions: string[];
  modelUsed: string;
}

const MAX_CHAT_DOC_CHARS = 40_000;
const MAX_CHAT_HISTORY = 10;

async function runWithGeminiPool<T>(
  execute: (ai: GoogleGenAI, model: string) => Promise<T>,
  errorContext: string
): Promise<T> {
  const keys = getConfiguredGeminiKeys();
  if (keys.length === 0) {
    throw new Error(
      'ยังไม่ได้ตั้งค่า GEMINI_API_KEYS หรือ GEMINI_API_KEY ในระบบ กรุณาเพิ่มคีย์ในไฟล์ .env.local (หรือ Environment Variables บน Vercel) แล้วลองใหม่อีกครั้ง'
    );
  }

  const state = getPoolState();
  let lastError: unknown = null;
  let allRateLimited = true;

  for (const model of MODELS) {
    const candidateKeys = buildOrderedCandidateKeys(keys, state);

    for (const apiKey of candidateKeys) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        return await execute(ai, model);
      } catch (err) {
        lastError = err;
        const fp = getKeyFingerprint(apiKey);
        if (!isRateLimitError(err)) {
          allRateLimited = false;
        }
        if (isModelNotFoundError(err)) {
          console.warn(`[Gemini Pool] Model ${model} unavailable for key ${fp}, falling back to next model.`);
          break;
        }
        if (isModelOverloadedError(err)) {
          console.warn(
            `[Gemini Pool] Model ${model} overloaded (503/high demand), falling back to next model without key cooldown.`
          );
          break;
        }
        if (isRotatableError(err)) {
          state.cooldownUntil[apiKey] = Date.now() + COOLDOWN_MS;
          console.warn(
            `[Gemini Pool] Key ${fp} failed on ${model}, cooling down for ${COOLDOWN_MS / 1000}s:`,
            err instanceof Error ? err.message : String(err)
          );
          continue;
        }
        console.warn(`[Gemini Pool] Error on ${model} with key ${fp}:`, err);
        break;
      }
    }
  }

  if (allRateLimited) {
    throw new Error(
      'โควต้าการใช้งาน Gemini AI เต็มชั่วคราวทุกคีย์และทุกโมเดล กรุณารอสัก 1 นาทีแล้วลองใหม่อีกครั้ง'
    );
  }

  const detail = lastError instanceof Error ? lastError.message : 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
  throw new Error(`${errorContext} (${detail})`);
}

export async function analyzeDocumentWithGemini(
  extractedText: string,
  fileName: string
): Promise<DocumentAnalysisResult> {
  const prompt = buildAnalysisPrompt(extractedText, fileName);
  const baseName = fileName.replace(/\.[^.]+$/, '') || fileName;

  return runWithGeminiPool(async (ai, model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    });

    const rawText = response.text;
    if (!rawText || !rawText.trim()) {
      throw new Error('Gemini API ตอบกลับข้อความว่างเปล่า');
    }

    const parsed = extractJsonObject(rawText);
    const mindmap = buildMindMapGraph(parsed, baseName);

    const overview =
      (parsed.overview || '').trim() ||
      `สรุปเนื้อหาหลักจากเอกสาร ${fileName} โดยครอบคลุมประเด็นสำคัญที่เกี่ยวข้องทั้งหมด`;

    const topics =
      Array.isArray(parsed.topics) && parsed.topics.length > 0
        ? parsed.topics.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
        : (parsed.branches || [])
            .map((b) => String(b.label || '').trim())
            .filter(Boolean)
            .slice(0, 8);

    const keywords =
      Array.isArray(parsed.keywords) && parsed.keywords.length > 0
        ? parsed.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 12)
        : topics.slice(0, 6);

    const summary =
      Array.isArray(parsed.summary) && parsed.summary.length > 0
        ? parsed.summary.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
        : [overview];

    return {
      overview,
      topics,
      keywords,
      summary,
      mindmap,
      modelUsed: model,
    };
  }, 'ไม่สามารถวิเคราะห์เอกสารด้วย Gemini AI ได้ในขณะนี้');
}

function hasValidDocumentContext(docCtx?: ChatDocumentContext | null): boolean {
  return Boolean(
    docCtx &&
      ((docCtx.overview && docCtx.overview.trim()) ||
        (docCtx.extractedText && docCtx.extractedText.trim()) ||
        (docCtx.summary && docCtx.summary.length > 0) ||
        (docCtx.topics && docCtx.topics.length > 0) ||
        (docCtx.keywords && docCtx.keywords.length > 0))
  );
}

function buildChatPrompt(input: ChatWithDocumentInput): string {
  const docCtx = input.documentContext;
  const hasDoc = hasValidDocumentContext(docCtx);

  const docParts: string[] = [];
  if (hasDoc && docCtx) {
    if (docCtx.name) docParts.push(`ชื่อเอกสาร: ${docCtx.name}`);
    if (docCtx.overview) docParts.push(`ภาพรวม: ${docCtx.overview}`);
    if (docCtx.topics && docCtx.topics.length > 0) {
      docParts.push(`หัวข้อหลัก: ${docCtx.topics.slice(0, 10).join(', ')}`);
    }
    if (docCtx.keywords && docCtx.keywords.length > 0) {
      docParts.push(`คำสำคัญ: ${docCtx.keywords.slice(0, 15).join(', ')}`);
    }
    if (docCtx.summary && docCtx.summary.length > 0) {
      docParts.push(
        `ประเด็นสรุป:\n${docCtx.summary
          .slice(0, 10)
          .map((s) => `- ${s}`)
          .join('\n')}`
      );
    }
    if (docCtx.extractedText && docCtx.extractedText.trim()) {
      const clipped =
        docCtx.extractedText.length > MAX_CHAT_DOC_CHARS
          ? `${docCtx.extractedText.slice(0, MAX_CHAT_DOC_CHARS)}\n[...ตัดข้อความส่วนที่เหลือเนื่องจากความยาวเกินกำหนด...]`
          : docCtx.extractedText;
      docParts.push(`เนื้อหาเต็มจากเอกสาร:\n"""\n${clipped}\n"""`);
    }
  }

  const recentHistory = Array.isArray(input.history)
    ? input.history.slice(-MAX_CHAT_HISTORY)
    : [];

  const historyText =
    recentHistory.length > 0
      ? recentHistory
          .map((m) => `${m.sender === 'user' ? 'ผู้ใช้' : 'AI'}: ${m.text.slice(0, 1200)}`)
          .join('\n')
      : 'ยังไม่มีประวัติการสนทนาก่อนหน้า';

  return `คุณคือ "AI Study Assistant" ในโหมดอ้างอิงเฉพาะเอกสาร (Strict Document-Only Grounding) ของแอปพลิเคชัน MindMap AI
จงตอบคำถามของผู้ใช้เป็นภาษาไทยที่ชัดเจน กระชับ อ่านง่าย (สามารถใช้ **ตัวหนา** เน้นคำสำคัญ และแบ่งข้อเป็น bullet ได้)

กฎเหล็ก (ต้องปฏิบัติตามอย่างเคร่งครัด):
1. ใช้เฉพาะข้อเท็จจริงและข้อมูลที่ปรากฏอยู่ใน "บริบทเอกสารอ้างอิง" ด้านล่างนี้เท่านั้น (overview, topics, keywords, summary และ extractedText)
2. ห้ามใช้ความรู้ภายนอก ห้ามคาดเดา ห้ามตีความเสริมเกินเนื้อหา และห้ามแต่งข้อมูลขึ้นมาเองโดยเด็ดขาด แม้จะเป็นเรื่องทั่วไปหรือคำถามง่าย ๆ ที่คุณรู้คำตอบก็ตาม
3. หากคำถามไม่มีคำตอบหรืออยู่นอกเหนือจากเนื้อหาในเอกสารที่ให้มา ให้ตอบอย่างสุภาพว่า "ไม่พบข้อมูลดังกล่าวในเอกสารนี้" และแนะนำให้ผู้ใช้ถามเกี่ยวกับหัวข้อที่มีอยู่ในเอกสารนี้แทน (ห้ามแอบตอบคำถามนอกเรื่องต่อท้าย)
4. หากมีการอ้างถึงคำสำคัญหรือหัวข้อ ให้คงความถูกต้องตรงตามเอกสารเท่านั้น
5. สร้างคำถามแนะนำต่อยอด (suggestedActions) จำนวน 2 ถึง 3 ข้อ ที่สั้น กระชับ และ **สามารถหาคำตอบได้จริงจากเนื้อหาในเอกสารนี้เท่านั้น**
6. ตอบกลับเป็น JSON Object ที่ถูกต้องเท่านั้น (ห้ามมีข้อความอื่นนอก JSON) ตามรูปแบบนี้:
{
  "reply": "คำตอบภาษาไทย...",
  "suggestedActions": ["คำถามแนะนำ 1", "คำถามแนะนำ 2", "คำถามแนะนำ 3"]
}

บริบทเอกสารอ้างอิง (แหล่งข้อมูลเดียวที่อนุญาตให้ใช้):
${docParts.join('\n\n')}

ประวัติการสนทนาล่าสุด:
${historyText}

คำถามล่าสุดของผู้ใช้:
"${input.message.trim()}"`;
}

export async function chatWithDocumentGemini(
  input: ChatWithDocumentInput
): Promise<ChatWithDocumentResult> {
  if (!hasValidDocumentContext(input.documentContext)) {
    throw new Error('กรุณาเลือกเอกสารอ้างอิงที่มีเนื้อหาก่อนส่งคำถาม');
  }

  const prompt = buildChatPrompt(input);

  return runWithGeminiPool(async (ai, model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.15,
      },
    });

    const rawText = response.text;
    if (!rawText || !rawText.trim()) {
      throw new Error('Gemini API ตอบกลับข้อความว่างเปล่า');
    }

    let reply = '';
    let suggestedActions: string[] = [];

    try {
      const parsed = extractJsonObject(rawText) as unknown as {
        reply?: string;
        suggestedActions?: unknown[];
      };
      reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
      if (Array.isArray(parsed.suggestedActions)) {
        suggestedActions = parsed.suggestedActions
          .map((item) => String(item).trim())
          .filter(Boolean)
          .slice(0, 3);
      }
    } catch {
      reply = rawText.trim();
    }

    if (!reply) {
      throw new Error('Gemini API ไม่ได้ส่งข้อความคำตอบกลับมา');
    }

    return {
      reply,
      suggestedActions,
      modelUsed: model,
    };
  }, 'ไม่สามารถถาม-ตอบกับ Gemini AI ได้ในขณะนี้');
}

export interface ExpandMindMapNodeInput {
  mindMapTitle: string;
  nodeLabel: string;
  nodeDescription?: string;
  existingChildren?: string[];
  documentContext?: string;
}

export interface ExpandedSubtopic {
  label: string;
  description: string;
}

export interface ExpandMindMapNodeResult {
  subtopics: ExpandedSubtopic[];
  modelUsed: string;
}

export async function expandMindMapNodeGemini(
  input: ExpandMindMapNodeInput
): Promise<ExpandMindMapNodeResult> {
  const existing = (input.existingChildren || [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 15);
  const docHint = input.documentContext?.trim()
    ? `\nบริบทเพิ่มเติมจากเอกสาร:\n"""\n${input.documentContext.trim().slice(0, 4000)}\n"""\n`
    : '';

  const prompt = `คุณคือผู้เชี่ยวชาญด้านการจัดโครงสร้างแผนผังความคิด (Mind Map) ทางการศึกษา
จงเสนอหัวข้อย่อย (subtopics) ใหม่จำนวน 3 ถึง 4 ข้อ เพื่อแตกขยายจากโหนดต่อไปนี้:

- ชื่อแผนผัง: "${input.mindMapTitle.trim() || 'Mind Map'}"
- หัวข้อโหนดที่ต้องการขยาย: "${input.nodeLabel.trim()}"
- คำอธิบายโหนด: "${(input.nodeDescription || '').trim() || 'ไม่มี'}"
- หัวข้อย่อยที่มีอยู่แล้ว (ห้ามซ้ำหรือคล้ายกัน): ${existing.length > 0 ? existing.join(', ') : 'ยังไม่มี'}
${docHint}
ข้อกำหนด:
1. ตอบเป็นภาษาไทยที่กระชับ ชัดเจน เข้าใจง่าย (คงศัพท์เทคนิคอังกฤษไว้ในวงเล็บได้)
2. ห้ามซ้ำกับหัวข้อย่อยที่มีอยู่แล้ว
3. label สั้นกระชับ (ไม่เกิน 40 ตัวอักษร) และ description สั้นไม่เกิน 1 ประโยค (ไม่เกิน 90 ตัวอักษร)
4. ตอบกลับเป็น JSON Object ที่ถูกต้องเท่านั้น (ห้ามมีข้อความอื่นนอก JSON) ตามรูปแบบนี้:
{
  "subtopics": [
    { "label": "ชื่อหัวข้อย่อย", "description": "คำอธิบายสั้นๆ" }
  ]
}`;

  return runWithGeminiPool(async (ai, model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.45,
      },
    });

    const rawText = response.text;
    if (!rawText || !rawText.trim()) {
      throw new Error('Gemini API ตอบกลับข้อความว่างเปล่า');
    }

    const parsed = extractJsonObject(rawText) as unknown as {
      subtopics?: Array<{ label?: string; description?: string }>;
    };

    const existingLower = new Set(existing.map((e) => e.toLowerCase()));
    const subtopics: ExpandedSubtopic[] = Array.isArray(parsed.subtopics)
      ? parsed.subtopics
          .map((s) => ({
            label: String(s?.label || '').trim().slice(0, 50),
            description: String(s?.description || '').trim().slice(0, 110),
          }))
          .filter((s) => s.label && !existingLower.has(s.label.toLowerCase()))
          .slice(0, 4)
      : [];

    if (subtopics.length === 0) {
      throw new Error('AI ไม่สามารถสร้างหัวข้อย่อยใหม่ที่ไม่ซ้ำได้ กรุณาลองอีกครั้ง');
    }

    return {
      subtopics,
      modelUsed: model,
    };
  }, 'ไม่สามารถขยายกิ่งด้วย Gemini AI ได้ในขณะนี้');
}
