import { GoogleGenAI } from '@google/genai';
import type { Edge, Node } from '@xyflow/react';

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
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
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
  if (status === 429 || status === 401 || status === 403 || status === 503) {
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

  const nodes: Node[] = [];
  const edges: Edge[] = [];

  const leftBranches: Array<{ branch: RawBranchInput; originalIndex: number }> = [];
  const rightBranches: Array<{ branch: RawBranchInput; originalIndex: number }> = [];

  safeBranches.forEach((branch, idx) => {
    if (idx % 2 === 0) {
      rightBranches.push({ branch, originalIndex: idx });
    } else {
      leftBranches.push({ branch, originalIndex: idx });
    }
  });

  const SUBTOPIC_GAP_Y = 122;
  const BRANCH_GROUP_GAP_Y = 72;
  const BRANCH_OFFSET_X = 360;
  const SUBTOPIC_OFFSET_X = 330;
  const ROOT_X = 620;

  const calculateBranchHeight = (branch: RawBranchInput): number => {
    const subCount = Math.min(Array.isArray(branch.subtopics) ? branch.subtopics.length : 0, 5);
    return Math.max(100, subCount * SUBTOPIC_GAP_Y);
  };

  const calculateSideHeight = (items: Array<{ branch: RawBranchInput }>): number => {
    if (items.length === 0) return 0;
    const total = items.reduce((sum, item) => sum + calculateBranchHeight(item.branch), 0);
    return total + (items.length - 1) * BRANCH_GROUP_GAP_Y;
  };

  const rightTotalH = calculateSideHeight(rightBranches);
  const leftTotalH = calculateSideHeight(leftBranches);
  const maxSideH = Math.max(rightTotalH, leftTotalH, 260);
  const rootCenterY = Math.round(maxSideH / 2);

  nodes.push({
    id: 'root',
    type: 'custom',
    position: { x: ROOT_X, y: rootCenterY },
    data: {
      label: rootLabel,
      description: rootDescription,
      level: 'root',
      color: '#0f766e',
      fontSize: '16px',
    },
  });

  const layoutSide = (
    items: Array<{ branch: RawBranchInput; originalIndex: number }>,
    direction: 1 | -1
  ) => {
    const sideH = calculateSideHeight(items);
    let cursorY = rootCenterY - sideH / 2;

    for (const { branch, originalIndex } of items) {
      const groupH = calculateBranchHeight(branch);
      const branchCenterY = Math.round(cursorY + groupH / 2);
      const branchId = `branch-${originalIndex + 1}`;
      const color = BRANCH_COLORS[originalIndex % BRANCH_COLORS.length];
      const branchLabel = (branch.label || `หัวข้อที่ ${originalIndex + 1}`).trim().slice(0, 55);
      const branchDesc = (branch.description || '').trim().slice(0, 120);

      nodes.push({
        id: branchId,
        type: 'custom',
        position: {
          x: ROOT_X + direction * BRANCH_OFFSET_X,
          y: branchCenterY,
        },
        data: {
          label: `${originalIndex + 1}. ${branchLabel}`,
          description: branchDesc,
          level: 'branch',
          color,
          fontSize: '14px',
        },
      });

      const sourceHandle = direction === 1 ? 'right' : 'left';
      const targetHandle = direction === 1 ? 'left' : 'right';

      edges.push({
        id: `e-root-${branchId}`,
        source: 'root',
        target: branchId,
        sourceHandle,
        targetHandle,
        type: 'default',
        zIndex: 0,
        animated: true,
        style: { stroke: color, strokeWidth: 2 },
      });

      const subtopics = (Array.isArray(branch.subtopics) ? branch.subtopics : []).slice(0, 5);
      if (subtopics.length > 0) {
        const subStackH = (subtopics.length - 1) * SUBTOPIC_GAP_Y;
        const subStartY = branchCenterY - subStackH / 2;

        subtopics.forEach((sub, sIdx) => {
          const subId = `sub-${originalIndex + 1}-${sIdx + 1}`;
          const subLabel = (sub.label || `ประเด็นย่อย ${sIdx + 1}`).trim().slice(0, 55);
          const subDesc = (sub.description || '').trim().slice(0, 110);

          nodes.push({
            id: subId,
            type: 'custom',
            position: {
              x: ROOT_X + direction * (BRANCH_OFFSET_X + SUBTOPIC_OFFSET_X),
              y: Math.round(subStartY + sIdx * SUBTOPIC_GAP_Y),
            },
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
            sourceHandle,
            targetHandle,
            type: 'default',
            zIndex: 0,
            style: { stroke: 'var(--gw-text-subtle)', strokeWidth: 1.5 },
          });
        });
      }

      cursorY += groupH + BRANCH_GROUP_GAP_Y;
    }
  };

  layoutSide(rightBranches, 1);
  layoutSide(leftBranches, -1);

  return {
    title: (payload.title || fallbackTitle).trim().slice(0, 80),
    nodes,
    edges,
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

export async function analyzeDocumentWithGemini(
  extractedText: string,
  fileName: string
): Promise<DocumentAnalysisResult> {
  const keys = getConfiguredGeminiKeys();
  if (keys.length === 0) {
    throw new Error(
      'ยังไม่ได้ตั้งค่า GEMINI_API_KEYS หรือ GEMINI_API_KEY ในระบบ กรุณาเพิ่มคีย์ในไฟล์ .env.local (หรือ Environment Variables บน Vercel) แล้วลองใหม่อีกครั้ง'
    );
  }

  const state = getPoolState();
  const prompt = buildAnalysisPrompt(extractedText, fileName);
  const baseName = fileName.replace(/\.[^.]+$/, '') || fileName;

  let lastError: unknown = null;
  let allRateLimited = true;

  for (const model of MODELS) {
    const candidateKeys = buildOrderedCandidateKeys(keys, state);

    for (const apiKey of candidateKeys) {
      try {
        const ai = new GoogleGenAI({ apiKey });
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
        if (isRotatableError(err)) {
          state.cooldownUntil[apiKey] = Date.now() + COOLDOWN_MS;
          console.warn(
            `[Gemini Pool] Key ${fp} failed on ${model}, cooling down for ${COOLDOWN_MS / 1000}s:`,
            err instanceof Error ? err.message : String(err)
          );
          continue;
        }
        // Non-rotatable error (e.g. bad JSON or prompt issue) - stop retrying keys on this error unless model fails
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
  throw new Error(`ไม่สามารถวิเคราะห์เอกสารด้วย Gemini AI ได้ในขณะนี้ (${detail})`);
}
