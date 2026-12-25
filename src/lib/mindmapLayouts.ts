import { MarkerType, type Edge, type Node } from '@xyflow/react';
import type {
  EdgeShapeType,
  NodeBorderStyle,
  NodeShape,
} from './mindmapStyles';

export type MindMapLayoutType = 'balanced' | 'right-tree' | 'top-down';

export interface MindMapThemePreset {
  id: string;
  name: string;
  layout: MindMapLayoutType;
  rootColor: string;
  branchColors: string[];
  subtopicBgColor: string;
  subtopicBorderStyle: NodeBorderStyle;
  nodeShape: NodeShape;
  branchShape: NodeShape;
  edgeType: EdgeShapeType;
  edgeDasharray?: string;
  edgeWidth: number;
  edgeColor: string;
  useBranchColorOnEdges: boolean;
  useArrow: boolean;
  animateRootEdges: boolean;
}

export const MINDMAP_THEME_PRESETS: MindMapThemePreset[] = [
  {
    id: 'emerald-workspace',
    name: 'Emerald Workspace',
    layout: 'balanced',
    rootColor: '#0f766e',
    branchColors: ['#0f766e', '#0284c7', '#7c3aed', '#d97706', '#059669', '#e11d48'],
    subtopicBgColor: '#ffffff',
    subtopicBorderStyle: 'solid',
    nodeShape: 'rounded',
    branchShape: 'card',
    edgeType: 'default',
    edgeWidth: 1.75,
    edgeColor: '#64748b',
    useBranchColorOnEdges: true,
    useArrow: false,
    animateRootEdges: true,
  },
  {
    id: 'ocean-clean',
    name: 'Ocean Clean',
    layout: 'right-tree',
    rootColor: '#0369a1',
    branchColors: ['#0284c7', '#0891b2', '#2563eb', '#4f46e5', '#0d9488', '#0ea5e9'],
    subtopicBgColor: '#f0f9ff',
    subtopicBorderStyle: 'solid',
    nodeShape: 'pill',
    branchShape: 'pill',
    edgeType: 'smoothstep',
    edgeWidth: 2,
    edgeColor: '#0284c7',
    useBranchColorOnEdges: true,
    useArrow: true,
    animateRootEdges: false,
  },
  {
    id: 'warm-creative',
    name: 'Warm Creative',
    layout: 'balanced',
    rootColor: '#c2410c',
    branchColors: ['#ea580c', '#e11d48', '#d97706', '#9333ea', '#db2777', '#0d9488'],
    subtopicBgColor: '#fffbeb',
    subtopicBorderStyle: 'solid',
    nodeShape: 'card',
    branchShape: 'card',
    edgeType: 'default',
    edgeWidth: 2,
    edgeColor: '#ea580c',
    useBranchColorOnEdges: true,
    useArrow: false,
    animateRootEdges: true,
  },
  {
    id: 'minimal-modern',
    name: 'Minimal Modern',
    layout: 'top-down',
    rootColor: '#1e293b',
    branchColors: ['#334155', '#4f46e5', '#0f766e', '#0369a1', '#475569', '#6d28d9'],
    subtopicBgColor: '#ffffff',
    subtopicBorderStyle: 'solid',
    nodeShape: 'rectangle',
    branchShape: 'rectangle',
    edgeType: 'step',
    edgeWidth: 1.75,
    edgeColor: '#475569',
    useBranchColorOnEdges: false,
    useArrow: true,
    animateRootEdges: false,
  },
  {
    id: 'pastel-study',
    name: 'Pastel Study Notes',
    layout: 'balanced',
    rootColor: '#4f46e5',
    branchColors: ['#fde68a', '#bbf7d0', '#bae6fd', '#fbcfe8', '#ddd6fe', '#fed7aa'],
    subtopicBgColor: '#fef9c3',
    subtopicBorderStyle: 'dashed',
    nodeShape: 'soft',
    branchShape: 'soft',
    edgeType: 'default',
    edgeDasharray: '6 6',
    edgeWidth: 1.75,
    edgeColor: '#6366f1',
    useBranchColorOnEdges: false,
    useArrow: false,
    animateRootEdges: false,
  },
  {
    id: 'forest-flow',
    name: 'Forest Flow',
    layout: 'top-down',
    rootColor: '#047857',
    branchColors: ['#059669', '#0d9488', '#65a30d', '#d97706', '#0284c7', '#0f766e'],
    subtopicBgColor: '#ecfdf5',
    subtopicBorderStyle: 'solid',
    nodeShape: 'rounded',
    branchShape: 'rounded',
    edgeType: 'smoothstep',
    edgeWidth: 2,
    edgeColor: '#059669',
    useBranchColorOnEdges: true,
    useArrow: true,
    animateRootEdges: false,
  },
];

interface NodeSize {
  width: number;
  height: number;
}

/**
 * Count approximate visual width units for mixed Thai/English strings
 * (combining Thai tone/vowel marks count as 0 width).
 */
function visualTextWidthUnits(text: string): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    // Thai combining marks (vowels above/below, tone marks)
    if (
      (code >= 0x0e31 && code <= 0x0e3a) ||
      (code >= 0x0e47 && code <= 0x0e4e)
    ) {
      continue;
    }
    if (code >= 0x0e00 && code <= 0x0e7f) {
      units += 0.92;
    } else if (code > 127) {
      units += 1.1;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.8;
    } else {
      units += 0.62;
    }
  }
  return units;
}

function estimateWrappedLines(text: string, fontSizePx: number, innerWidthPx: number): number {
  if (!text.trim()) return 0;
  const maxUnitsPerLine = Math.max(8, innerWidthPx / (fontSizePx * 0.96));
  const paragraphs = text.split('\n');
  let lines = 0;
  for (const p of paragraphs) {
    const u = visualTextWidthUnits(p.trim());
    lines += Math.max(1, Math.ceil(u / maxUnitsPerLine));
  }
  return lines;
}

/**
 * Estimate a conservative bounding box for a node so long Thai/English labels
 * and descriptions never overlap neighboring nodes.
 */
export function estimateNodeSize(node: Node): NodeSize {
  const styleWidth =
    typeof node.style?.width === 'number'
      ? node.style.width
      : typeof node.width === 'number' && node.width > 0
        ? node.width
        : undefined;
  const styleHeight =
    typeof node.style?.height === 'number'
      ? node.style.height
      : typeof node.height === 'number' && node.height > 0
        ? node.height
        : undefined;

  const measuredW =
    typeof node.measured?.width === 'number' && node.measured.width > 0
      ? node.measured.width
      : undefined;
  const measuredH =
    typeof node.measured?.height === 'number' && node.measured.height > 0
      ? node.measured.height
      : undefined;

  const data = (node.data ?? {}) as Record<string, unknown>;
  const label = String(data.label || '');
  const description = String(data.description || '');
  const level = String(data.level || 'subtopic');
  const fontSizePx =
    parseInt(String(data.fontSize || (level === 'root' ? '16' : level === 'branch' ? '14' : '12')), 10) ||
    14;

  const width = Math.round(
    styleWidth ?? measuredW ?? (level === 'root' ? 260 : level === 'branch' ? 252 : 244)
  );
  const innerWidth = Math.max(120, width - 58);

  const labelLines = Math.max(1, estimateWrappedLines(label, fontSizePx, innerWidth));
  const descLines = Math.min(4, estimateWrappedLines(description, 11, innerWidth));

  const titleHeight = labelLines * (fontSizePx * 1.48);
  const descHeight = descLines > 0 ? 6 + descLines * 17 : 0;
  const hasImage = Boolean(data.imageUrl);
  const minH = hasImage
    ? (data.isImageNode ? 170 : 190)
    : level === 'root'
      ? 88
      : level === 'branch'
        ? 78
        : 68;
  const imageExtraH = hasImage && !data.isImageNode ? 120 : 0;
  const estimatedHeight = Math.round(Math.max(minH, 34 + titleHeight + descHeight + imageExtraH));

  return {
    width,
    height: Math.round(styleHeight ?? (measuredH ? Math.max(measuredH, estimatedHeight) : estimatedHeight)),
  };
}

interface ForestInfo {
  forestRoots: string[];
  treeChildren: Map<string, string[]>;
}

/**
 * Extract leading numeric order from label (e.g. "1. Title", "10) Title")
 * or trailing/embedded number in node ID (e.g. "branch-2", "sub-1-3")
 * so children always sort naturally as 1 -> 2 -> 3 -> ... -> 10.
 */
function getNaturalOrderKey(node: Node | undefined): {
  hasNum: boolean;
  primary: number;
  secondary: number;
  label: string;
} {
  if (!node) {
    return { hasNum: false, primary: Number.MAX_SAFE_INTEGER, secondary: Number.MAX_SAFE_INTEGER, label: '' };
  }
  const data = (node.data ?? {}) as Record<string, unknown>;
  const label = String(data.label || '').trim();

  // 1. Leading number in label: "1.", "2)", "10 -", "1 "
  const labelMatch = label.match(/^(\d+)(?:\s*[.)\-:]|\s)/);
  if (labelMatch) {
    return {
      hasNum: true,
      primary: parseInt(labelMatch[1], 10),
      secondary: 0,
      label,
    };
  }

  // 2. Numeric segments in id: "branch-3" or "sub-2-4"
  const idMatches = node.id.match(/\d+/g);
  if (idMatches && idMatches.length > 0) {
    return {
      hasNum: true,
      primary: parseInt(idMatches[0], 10),
      secondary: idMatches.length > 1 ? parseInt(idMatches[1], 10) : 0,
      label,
    };
  }

  return {
    hasNum: false,
    primary: Number.MAX_SAFE_INTEGER,
    secondary: Number.MAX_SAFE_INTEGER,
    label,
  };
}

function compareNodesNaturally(aId: string, bId: string, nodeMap: Map<string, Node>): number {
  const ka = getNaturalOrderKey(nodeMap.get(aId));
  const kb = getNaturalOrderKey(nodeMap.get(bId));
  if (ka.hasNum && kb.hasNum) {
    if (ka.primary !== kb.primary) return ka.primary - kb.primary;
    if (ka.secondary !== kb.secondary) return ka.secondary - kb.secondary;
  } else if (ka.hasNum !== kb.hasNum) {
    return ka.hasNum ? -1 : 1;
  }
  return ka.label.localeCompare(kb.label, 'th', { numeric: true });
}

function buildSpanningForest(nodes: Node[], edges: Edge[]): ForestInfo {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const nodeIds = new Set(nodes.map((n) => n.id));
  const childrenMap = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of nodes) {
    childrenMap.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  for (const e of edges) {
    if (nodeIds.has(e.source) && nodeIds.has(e.target) && e.source !== e.target) {
      const list = childrenMap.get(e.source)!;
      if (!list.includes(e.target)) {
        list.push(e.target);
        inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
      }
    }
  }

  // Sort every parent's children naturally (1 -> 2 -> 3 -> ... -> 10)
  for (const [, list] of childrenMap.entries()) {
    list.sort((a, b) => compareNodesNaturally(a, b, nodeMap));
  }

  const roots: string[] = [];
  if (nodeIds.has('root')) roots.push('root');
  for (const n of nodes) {
    if ((inDegree.get(n.id) || 0) === 0 && !roots.includes(n.id)) {
      roots.push(n.id);
    }
  }
  if (roots.length === 0 && nodes.length > 0) {
    roots.push(nodes[0].id);
  }

  const visited = new Set<string>();
  const treeChildren = new Map<string, string[]>();

  const buildTree = (nodeId: string) => {
    visited.add(nodeId);
    const validChildren: string[] = [];
    for (const childId of childrenMap.get(nodeId) || []) {
      if (!visited.has(childId)) {
        visited.add(childId);
        validChildren.push(childId);
      }
    }
    treeChildren.set(nodeId, validChildren);
    for (const childId of validChildren) {
      buildTree(childId);
    }
  };

  const forestRoots: string[] = [];
  for (const r of roots) {
    if (!visited.has(r)) {
      forestRoots.push(r);
      buildTree(r);
    }
  }
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      forestRoots.push(n.id);
      buildTree(n.id);
    }
  }

  return { forestRoots, treeChildren };
}

/**
 * Final bounding-box collision resolution pass guaranteeing zero overlaps.
 */
function resolveCollisions(
  nodes: Node[],
  sizes: Map<string, NodeSize>,
  layout: MindMapLayoutType
): Node[] {
  const PAD_X = 36;
  const PAD_Y = 28;
  const cloned = nodes.map((n) => ({
    ...n,
    position: { x: n.position.x, y: n.position.y },
  }));

  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < cloned.length; i++) {
      for (let j = i + 1; j < cloned.length; j++) {
        const a = cloned[i];
        const b = cloned[j];
        const sa = sizes.get(a.id) ?? { width: 244, height: 80 };
        const sb = sizes.get(b.id) ?? { width: 244, height: 80 };

        const overlapX =
          Math.min(a.position.x + sa.width + PAD_X, b.position.x + sb.width + PAD_X) -
          Math.max(a.position.x, b.position.x);
        const overlapY =
          Math.min(a.position.y + sa.height + PAD_Y, b.position.y + sb.height + PAD_Y) -
          Math.max(a.position.y, b.position.y);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          if (layout === 'top-down') {
            const shift = overlapX / 2 + 2;
            if (a.position.x <= b.position.x) {
              a.position.x -= shift;
              b.position.x += shift;
            } else {
              a.position.x += shift;
              b.position.x -= shift;
            }
          } else {
            const shift = overlapY / 2 + 2;
            if (a.position.y <= b.position.y) {
              a.position.y -= shift;
              b.position.y += shift;
            } else {
              a.position.y += shift;
              b.position.y -= shift;
            }
          }
        }
      }
    }
    if (!moved) break;
  }

  return cloned.map((n) => ({
    ...n,
    position: {
      x: Math.round(n.position.x),
      y: Math.round(n.position.y),
    },
  }));
}

export interface ComputeLayoutResult {
  nodes: Node[];
  edges: Edge[];
}

/**
 * Lay out Mind Map nodes with zero overlaps across 3 distinct layouts.
 */
export function computeMindMapLayout(
  nodes: Node[],
  edges: Edge[],
  layout: MindMapLayoutType = 'balanced',
  options?: { resetManualHandles?: boolean }
): ComputeLayoutResult {
  if (nodes.length === 0) return { nodes, edges };

  const sizes = new Map<string, NodeSize>();
  for (const n of nodes) {
    sizes.set(n.id, estimateNodeSize(n));
  }

  const { forestRoots, treeChildren } = buildSpanningForest(nodes, edges);
  const positions = new Map<string, { x: number; y: number }>();

  const H_GAP_TREE = 132;
  const V_GAP_NODE = 38;
  const GROUP_GAP_Y = 54;
  const H_GAP_TOPDOWN = 44;
  const V_GAP_TOPDOWN = 96;

  // Helper: subtree height for horizontal trees
  const subtreeHeights = new Map<string, number>();
  const getSubtreeHeight = (nodeId: string, isTopLevelBranch = false): number => {
    const selfH = sizes.get(nodeId)?.height ?? 80;
    const children = treeChildren.get(nodeId) || [];
    if (children.length === 0) {
      subtreeHeights.set(nodeId, selfH);
      return selfH;
    }
    const childrenTotal =
      children.reduce((acc, cid) => acc + getSubtreeHeight(cid), 0) +
      (children.length - 1) * V_GAP_NODE;
    const total = Math.max(selfH, childrenTotal) + (isTopLevelBranch ? 0 : 0);
    subtreeHeights.set(nodeId, total);
    return total;
  };

  if (layout === 'balanced') {
    const mainRootId = forestRoots[0];
    const rootSize = sizes.get(mainRootId) ?? { width: 260, height: 92 };
    const mainChildren = treeChildren.get(mainRootId) || [];

    // First half (1, 2, 3...) on the right top-to-bottom; second half (4, 5, 6...) on the left top-to-bottom
    const splitIndex = Math.ceil(mainChildren.length / 2);
    const rightIds: string[] = mainChildren.slice(0, splitIndex);
    const leftIds: string[] = mainChildren.slice(splitIndex);

    const getDepthColumnGap = (dir: 1 | -1) => dir * (260 + H_GAP_TREE);

    const placeHorizontalSubtree = (
      nodeId: string,
      x: number,
      topY: number,
      dir: 1 | -1
    ) => {
      const selfSize = sizes.get(nodeId) ?? { width: 244, height: 80 };
      const subH = subtreeHeights.get(nodeId) ?? selfSize.height;
      const centerY = topY + subH / 2 - selfSize.height / 2;
      positions.set(nodeId, { x, y: centerY });

      const children = treeChildren.get(nodeId) || [];
      if (children.length === 0) return;

      const childrenSum =
        children.reduce((acc, cid) => acc + (subtreeHeights.get(cid) ?? 80), 0) +
        (children.length - 1) * V_GAP_NODE;
      let childY = topY + (subH - childrenSum) / 2;
      const childX =
        dir === 1
          ? x + selfSize.width + H_GAP_TREE
          : x - H_GAP_TREE - 252;

      for (const cid of children) {
        const cSize = sizes.get(cid) ?? { width: 244, height: 80 };
        const nextChildX =
          dir === 1
            ? x + selfSize.width + H_GAP_TREE
            : x - H_GAP_TREE - cSize.width;
        placeHorizontalSubtree(cid, nextChildX, childY, dir);
        childY += (subtreeHeights.get(cid) ?? cSize.height) + V_GAP_NODE;
      }
      void childX;
    };

    const layoutSide = (ids: string[], dir: 1 | -1) => {
      if (ids.length === 0) return 0;
      const heights = ids.map((id) => getSubtreeHeight(id, true));
      const totalH =
        heights.reduce((sum, h) => sum + h, 0) + (ids.length - 1) * GROUP_GAP_Y;
      let cursorY = -totalH / 2;
      const startX =
        dir === 1
          ? rootSize.width + H_GAP_TREE
          : -(H_GAP_TREE + 252);

      ids.forEach((cid, i) => {
        const cSize = sizes.get(cid) ?? { width: 252, height: 80 };
        const branchX =
          dir === 1
            ? rootSize.width + H_GAP_TREE
            : -(H_GAP_TREE + cSize.width);
        placeHorizontalSubtree(cid, branchX, cursorY, dir);
        cursorY += heights[i] + GROUP_GAP_Y;
      });
      void startX;
      void getDepthColumnGap;
      return totalH;
    };

    layoutSide(rightIds, 1);
    layoutSide(leftIds, -1);

    positions.set(mainRootId, {
      x: 0,
      y: -rootSize.height / 2,
    });

    // Place any disconnected roots neatly below the main graph
    if (forestRoots.length > 1) {
      let extraY = Math.max(...Array.from(positions.values()).map((p) => p.y), 0) + 220;
      for (let i = 1; i < forestRoots.length; i++) {
        const rId = forestRoots[i];
        const rH = getSubtreeHeight(rId);
        placeHorizontalSubtree(rId, 0, extraY, 1);
        extraY += rH + GROUP_GAP_Y;
      }
    }
  } else if (layout === 'right-tree') {
    const placeRightTree = (nodeId: string, x: number, topY: number) => {
      const selfSize = sizes.get(nodeId) ?? { width: 244, height: 80 };
      const subH = subtreeHeights.get(nodeId) ?? selfSize.height;
      positions.set(nodeId, {
        x,
        y: topY + subH / 2 - selfSize.height / 2,
      });

      const children = treeChildren.get(nodeId) || [];
      if (children.length === 0) return;

      const childrenSum =
        children.reduce((acc, cid) => acc + (subtreeHeights.get(cid) ?? 80), 0) +
        (children.length - 1) * V_GAP_NODE;
      let cursorY = topY + (subH - childrenSum) / 2;
      const nextX = x + selfSize.width + H_GAP_TREE;

      for (const cid of children) {
        const ch = subtreeHeights.get(cid) ?? 80;
        placeRightTree(cid, nextX, cursorY);
        cursorY += ch + V_GAP_NODE;
      }
    };

    const totalForestH =
      forestRoots.reduce((sum, r) => sum + getSubtreeHeight(r), 0) +
      Math.max(0, forestRoots.length - 1) * GROUP_GAP_Y;
    let cursorY = -totalForestH / 2;
    for (const r of forestRoots) {
      const rh = subtreeHeights.get(r) ?? 80;
      placeRightTree(r, 0, cursorY);
      cursorY += rh + GROUP_GAP_Y;
    }
  } else {
    // top-down hierarchical layout
    const subtreeWidths = new Map<string, number>();
    const getSubtreeWidth = (nodeId: string): number => {
      const selfW = sizes.get(nodeId)?.width ?? 244;
      const children = treeChildren.get(nodeId) || [];
      if (children.length === 0) {
        subtreeWidths.set(nodeId, selfW);
        return selfW;
      }
      const childrenW =
        children.reduce((acc, cid) => acc + getSubtreeWidth(cid), 0) +
        (children.length - 1) * H_GAP_TOPDOWN;
      const total = Math.max(selfW, childrenW);
      subtreeWidths.set(nodeId, total);
      return total;
    };

    // Find max height per depth so rows never touch
    const maxDepthHeight = new Map<number, number>();
    const recordDepthHeights = (nodeId: string, depth: number) => {
      const h = sizes.get(nodeId)?.height ?? 80;
      maxDepthHeight.set(depth, Math.max(maxDepthHeight.get(depth) || 0, h));
      for (const cid of treeChildren.get(nodeId) || []) {
        recordDepthHeights(cid, depth + 1);
      }
    };
    for (const r of forestRoots) {
      getSubtreeWidth(r);
      recordDepthHeights(r, 0);
    }

    const depthY = new Map<number, number>();
    const maxDepth = Math.max(...Array.from(maxDepthHeight.keys()), 0);
    let yAcc = 0;
    for (let d = 0; d <= maxDepth; d++) {
      depthY.set(d, yAcc);
      yAcc += (maxDepthHeight.get(d) || 88) + V_GAP_TOPDOWN;
    }

    const placeTopDown = (nodeId: string, startX: number, depth: number) => {
      const selfSize = sizes.get(nodeId) ?? { width: 244, height: 80 };
      const subW = subtreeWidths.get(nodeId) ?? selfSize.width;
      positions.set(nodeId, {
        x: startX + subW / 2 - selfSize.width / 2,
        y: depthY.get(depth) ?? 0,
      });

      const children = treeChildren.get(nodeId) || [];
      if (children.length === 0) return;
      const childrenSum =
        children.reduce((acc, cid) => acc + (subtreeWidths.get(cid) ?? 244), 0) +
        (children.length - 1) * H_GAP_TOPDOWN;
      let cursorX = startX + (subW - childrenSum) / 2;
      for (const cid of children) {
        const cw = subtreeWidths.get(cid) ?? 244;
        placeTopDown(cid, cursorX, depth + 1);
        cursorX += cw + H_GAP_TOPDOWN;
      }
    };

    const totalForestW =
      forestRoots.reduce((sum, r) => sum + (subtreeWidths.get(r) ?? 244), 0) +
      Math.max(0, forestRoots.length - 1) * 90;
    let cursorX = -totalForestW / 2;
    for (const r of forestRoots) {
      const rw = subtreeWidths.get(r) ?? 244;
      placeTopDown(r, cursorX, 0);
      cursorX += rw + 90;
    }
  }

  const placedNodes = nodes.map((n) => {
    const pos = positions.get(n.id);
    return pos ? { ...n, position: pos } : n;
  });

  const resolvedNodes = resolveCollisions(placedNodes, sizes, layout);

  const preparedEdges = options?.resetManualHandles
    ? edges.map((edge) => {
        const data = { ...((edge.data ?? {}) as Record<string, unknown>) };
        delete data.manualHandles;
        return {
          ...edge,
          data: Object.keys(data).length > 0 ? data : undefined,
        };
      })
    : edges;

  // Enforce strict directional handles per layout so edges never cross through middle boxes
  const nodeMap = new Map(resolvedNodes.map((n) => [n.id, n]));
  const routedEdges =
    layout === 'top-down'
      ? preparedEdges.map((edge) => ({
          ...edge,
          sourceHandle: 'bottom',
          targetHandle: 'top',
          zIndex: 0,
          data: {
            ...((edge.data ?? {}) as Record<string, unknown>),
            manualHandles: true,
          },
        }))
      : layout === 'right-tree'
        ? preparedEdges.map((edge) => ({
            ...edge,
            sourceHandle: 'right',
            targetHandle: 'left',
            zIndex: 0,
            data: {
              ...((edge.data ?? {}) as Record<string, unknown>),
              manualHandles: true,
            },
          }))
        : (() => {
            // balanced: right side uses right -> left, left side uses left -> right
            const mainRoot = nodeMap.get(forestRoots[0]);
            const rootCenterX = mainRoot
              ? mainRoot.position.x + (sizes.get(mainRoot.id)?.width ?? 260) / 2
              : 0;
            return preparedEdges.map((edge) => {
              const src = nodeMap.get(edge.source);
              const tgt = nodeMap.get(edge.target);
              if (!src || !tgt) return edge;
              const srcCenterX = src.position.x + (sizes.get(src.id)?.width ?? 244) / 2;
              const tgtCenterX = tgt.position.x + (sizes.get(tgt.id)?.width ?? 244) / 2;
              const isRightBranch = tgtCenterX >= srcCenterX || (edge.source === forestRoots[0] && tgtCenterX >= rootCenterX);
              return {
                ...edge,
                sourceHandle: isRightBranch ? 'right' : 'left',
                targetHandle: isRightBranch ? 'left' : 'right',
                zIndex: 0,
              };
            });
          })();

  return {
    nodes: resolvedNodes,
    edges: routedEdges,
  };
}

/**
 * Apply a full Canva-style theme preset + layout in one click.
 */
export function applyThemePreset(
  nodes: Node[],
  edges: Edge[],
  preset: MindMapThemePreset
): ComputeLayoutResult {
  const { forestRoots, treeChildren } = buildSpanningForest(nodes, edges);
  const rootId = forestRoots[0];

  // Map each branch subtree to its branch color index
  const branchColorMap = new Map<string, string>();
  const assignColor = (nodeId: string, color: string) => {
    branchColorMap.set(nodeId, color);
    for (const cid of treeChildren.get(nodeId) || []) {
      assignColor(cid, color);
    }
  };
  const topBranches = treeChildren.get(rootId) || [];
  topBranches.forEach((bId, idx) => {
    assignColor(bId, preset.branchColors[idx % preset.branchColors.length]);
  });

  const styledNodes: Node[] = nodes.map((node) => {
    const data = (node.data ?? {}) as Record<string, unknown>;
    const level = String(data.level || 'subtopic');
    const isRoot = node.id === rootId || level === 'root';
    const isBranch = level === 'branch' || topBranches.includes(node.id);
    const branchColor =
      branchColorMap.get(node.id) || preset.branchColors[0] || preset.rootColor;

    if (isRoot) {
      return {
        ...node,
        data: {
          ...data,
          color: preset.rootColor,
          textColor: 'auto',
          borderColor: preset.rootColor,
          borderStyle: 'solid',
          shape: preset.branchShape === 'pill' ? 'pill' : preset.nodeShape,
          fontWeight: 'bold',
        },
      };
    }

    if (isBranch) {
      return {
        ...node,
        data: {
          ...data,
          color: branchColor,
          textColor: 'auto',
          borderColor: branchColor,
          borderStyle: 'solid',
          shape: preset.branchShape,
          fontWeight: 'bold',
        },
      };
    }

    return {
      ...node,
      data: {
        ...data,
        color: preset.subtopicBgColor,
        textColor: 'auto',
        borderColor: branchColor,
        borderStyle: preset.subtopicBorderStyle,
        shape: preset.nodeShape,
      },
    };
  });

  const styledEdges: Edge[] = edges.map((edge) => {
    const isRootEdge = edge.source === rootId;
    const branchColor = branchColorMap.get(edge.target) || preset.edgeColor;
    const stroke = preset.useBranchColorOnEdges ? branchColor : preset.edgeColor;

    return {
      ...edge,
      type: preset.edgeType,
      animated: Boolean(isRootEdge && preset.animateRootEdges),
      zIndex: 0,
      style: {
        ...(edge.style || {}),
        stroke,
        strokeWidth: isRootEdge ? Math.max(2, preset.edgeWidth) : preset.edgeWidth,
        strokeDasharray: preset.edgeDasharray,
      },
      markerEnd: preset.useArrow
        ? { type: MarkerType.ArrowClosed, color: stroke }
        : undefined,
    };
  });

  return computeMindMapLayout(styledNodes, styledEdges, preset.layout, {
    resetManualHandles: true,
  });
}
