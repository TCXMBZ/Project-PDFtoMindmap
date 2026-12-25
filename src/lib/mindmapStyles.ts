export type NodeShape = 'rounded' | 'pill' | 'rectangle' | 'card' | 'soft';
export type NodeBorderStyle = 'solid' | 'dashed' | 'none';
export type NodeFontWeight = 'normal' | 'bold';

export type EdgeShapeType = 'default' | 'smoothstep' | 'straight' | 'step';
export type EdgeLinePattern = 'solid' | 'dashed' | 'dotted';
export type CanvasBgPattern = 'dots' | 'lines' | 'cross' | 'none';

export const DEFAULT_CANVAS_BG_COLOR = '#f8fafc';
export const DEFAULT_CANVAS_BG_PATTERN: CanvasBgPattern = 'dots';

export const CANVAS_BG_PRESETS = [
  { color: '#ffffff', label: 'ขาวบริสุทธิ์' },
  { color: '#f8fafc', label: 'กระดาษสว่าง' },
  { color: '#fffbeb', label: 'ครีมอบอุ่น' },
  { color: '#ecfdf5', label: 'เขียวมิ้นต์อ่อน' },
  { color: '#f0f9ff', label: 'ฟ้าอ่อน' },
  { color: '#f5f3ff', label: 'ลาเวนเดอร์อ่อน' },
  { color: '#fff1f2', label: 'ชมพูพาสเทล' },
  { color: '#f1f5f9', label: 'เทาสเลตอ่อน' },
  { color: '#0f172a', label: 'เข้มพรีเซนต์' },
] as const;

export const CANVAS_PATTERN_OPTIONS: Array<{ value: CanvasBgPattern; label: string }> = [
  { value: 'dots', label: 'จุด' },
  { value: 'lines', label: 'ตารางเส้น' },
  { value: 'cross', label: 'กากบาท' },
  { value: 'none', label: 'พื้นเรียบ' },
];

export function getCanvasGridColor(bgColor: string): string {
  return isLightColor(bgColor) ? '#cbd5e1' : 'rgba(226, 232, 240, 0.18)';
}

export const NODE_COLOR_PRESETS = [
  '#0f766e', // Teal Accent
  '#10b981', // Emerald
  '#0284c7', // Sky Blue
  '#4f46e5', // Indigo
  '#7c3aed', // Violet
  '#e11d48', // Rose
  '#f59e0b', // Amber
  '#1e293b', // Slate Dark
  '#ffffff', // White
  '#fef3c7', // Soft Note Yellow
] as const;

export const TEXT_COLOR_PRESETS = [
  { value: 'auto', label: 'Auto' },
  { value: '#0f172a', label: 'เข้ม' },
  { value: '#ffffff', label: 'ขาว' },
  { value: '#0f766e', label: 'Teal' },
  { value: '#e11d48', label: 'แดง' },
  { value: '#1d4ed8', label: 'น้ำเงิน' },
] as const;

export const BORDER_COLOR_PRESETS = [
  '#0f766e',
  '#10b981',
  '#0284c7',
  '#7c3aed',
  '#f59e0b',
  '#e11d48',
  '#64748b',
  '#cbd5e1',
] as const;

export const EDGE_COLOR_PRESETS = [
  '#64748b', // Default Slate
  '#0f766e', // Teal
  '#10b981', // Emerald
  '#0284c7', // Sky
  '#6366f1', // Indigo
  '#7c3aed', // Violet
  '#d97706', // Amber
  '#e11d48', // Rose
] as const;

export const NODE_SHAPE_OPTIONS: Array<{ value: NodeShape; label: string; desc: string }> = [
  { value: 'rounded', label: 'มุมมน', desc: 'Rounded' },
  { value: 'pill', label: 'แคปซูล', desc: 'Pill' },
  { value: 'rectangle', label: 'เหลี่ยม', desc: 'Sharp' },
  { value: 'card', label: 'การ์ด', desc: 'Accent' },
  { value: 'soft', label: 'โน้ต', desc: 'Highlight' },
];

export const BORDER_STYLE_OPTIONS: Array<{ value: NodeBorderStyle; label: string }> = [
  { value: 'solid', label: 'ทึบ' },
  { value: 'dashed', label: 'ประ' },
  { value: 'none', label: 'ไม่มี' },
];

export const FONT_SIZE_OPTIONS = [
  { value: '12px', label: '12', numeric: 12 },
  { value: '14px', label: '14', numeric: 14 },
  { value: '16px', label: '16', numeric: 16 },
  { value: '18px', label: '18', numeric: 18 },
  { value: '20px', label: '20', numeric: 20 },
  { value: '24px', label: '24', numeric: 24 },
] as const;

export const EDGE_SHAPE_OPTIONS: Array<{ value: EdgeShapeType; label: string; desc: string }> = [
  { value: 'default', label: 'โค้ง', desc: 'Bezier' },
  { value: 'smoothstep', label: 'หักมุม', desc: 'Smooth' },
  { value: 'straight', label: 'ตรง', desc: 'Straight' },
  { value: 'step', label: 'ขั้นบันได', desc: 'Step' },
];

export const EDGE_PATTERN_OPTIONS: Array<{
  value: EdgeLinePattern;
  label: string;
  dasharray?: string;
}> = [
  { value: 'solid', label: 'เส้นทึบ', dasharray: undefined },
  { value: 'dashed', label: 'เส้นประ', dasharray: '6 6' },
  { value: 'dotted', label: 'เส้นจุด', dasharray: '2 5' },
];

export const EDGE_THICKNESS_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1.5, label: 'บาง (1.5)' },
  { value: 2.5, label: 'ปกติ (2.5)' },
  { value: 4, label: 'หนา (4)' },
];

/**
 * Determine whether a hex color is light so we can pick readable contrast text automatically.
 */
export function isLightColor(color?: string): boolean {
  if (!color) return true;
  const trimmed = color.trim().toLowerCase();
  if (trimmed === 'white' || trimmed === '#fff' || trimmed === '#ffffff') return true;
  if (trimmed === 'black' || trimmed === '#000' || trimmed === '#000000') return false;

  const hexMatch = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!hexMatch) return false;

  let hex = hexMatch[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }

  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function getAutoTextColors(bgColor: string): {
  titleColor: string;
  descColor: string;
  iconColor: string;
} {
  if (isLightColor(bgColor)) {
    return {
      titleColor: '#0f172a',
      descColor: '#475569',
      iconColor: '#0f766e',
    };
  }
  return {
    titleColor: '#ffffff',
    descColor: 'rgba(255, 255, 255, 0.88)',
    iconColor: 'rgba(255, 255, 255, 0.92)',
  };
}

export function stepFontSize(current: string | undefined, direction: -1 | 1): string {
  const num = parseInt(String(current || '14'), 10);
  const safeNum = Number.isFinite(num) ? num : 14;
  const sizes = FONT_SIZE_OPTIONS.map((o) => o.numeric);

  if (direction === 1) {
    const next = sizes.find((s) => s > safeNum);
    return `${next ?? sizes[sizes.length - 1]}px`;
  }
  const prev = [...sizes].reverse().find((s) => s < safeNum);
  return `${prev ?? sizes[0]}px`;
}

export function detectEdgePattern(strokeDasharray?: string | number): EdgeLinePattern {
  const raw = String(strokeDasharray || '').trim();
  if (!raw) return 'solid';
  if (raw.startsWith('2')) return 'dotted';
  return 'dashed';
}
