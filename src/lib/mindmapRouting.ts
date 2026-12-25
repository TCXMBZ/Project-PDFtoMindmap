import type { Edge, Node } from '@xyflow/react';

export type HandleSide = 'left' | 'right' | 'top' | 'bottom';
export type { EdgeShapeType } from './mindmapStyles';

const DEFAULT_NODE_WIDTH = 220;
const DEFAULT_NODE_HEIGHT = 76;

function getNodeCenter(node: Node): { x: number; y: number } {
  const width =
    typeof node.measured?.width === 'number' && node.measured.width > 0
      ? node.measured.width
      : typeof node.width === 'number' && node.width > 0
        ? node.width
        : DEFAULT_NODE_WIDTH;

  const height =
    typeof node.measured?.height === 'number' && node.measured.height > 0
      ? node.measured.height
      : typeof node.height === 'number' && node.height > 0
        ? node.height
        : DEFAULT_NODE_HEIGHT;

  return {
    x: node.position.x + width / 2,
    y: node.position.y + height / 2,
  };
}

/**
 * Determine the nearest handle sides between two nodes based on their centers.
 * Horizontal separation uses left/right; vertical separation uses top/bottom.
 */
export function getNearestHandles(
  sourceNode: Node,
  targetNode: Node
): { sourceHandle: HandleSide; targetHandle: HandleSide } {
  const sc = getNodeCenter(sourceNode);
  const tc = getNodeCenter(targetNode);
  const dx = tc.x - sc.x;
  const dy = tc.y - sc.y;

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sourceHandle: 'right', targetHandle: 'left' }
      : { sourceHandle: 'left', targetHandle: 'right' };
  }

  return dy >= 0
    ? { sourceHandle: 'bottom', targetHandle: 'top' }
    : { sourceHandle: 'top', targetHandle: 'bottom' };
}

/**
 * Recalculate `sourceHandle` and `targetHandle` for edges that are not manually locked.
 * Optionally restrict recalculation to edges touching specific node IDs (e.g. while dragging).
 */
export function routeEdgesToNearestHandles(
  nodes: Node[],
  edges: Edge[],
  onlyForNodeIds?: Set<string>
): Edge[] {
  const nodeMap = new Map<string, Node>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  let changed = false;
  const nextEdges = edges.map((edge) => {
    const data = (edge.data ?? {}) as Record<string, unknown>;
    const isManual = data.manualHandles === true;

    const shouldCheck =
      !onlyForNodeIds ||
      onlyForNodeIds.has(edge.source) ||
      onlyForNodeIds.has(edge.target);

    if (isManual || !shouldCheck) {
      if (edge.zIndex !== 0) {
        changed = true;
        return { ...edge, zIndex: 0 };
      }
      return edge;
    }

    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);
    if (!sourceNode || !targetNode) return edge;

    const { sourceHandle, targetHandle } = getNearestHandles(sourceNode, targetNode);

    if (
      edge.sourceHandle === sourceHandle &&
      edge.targetHandle === targetHandle &&
      edge.zIndex === 0
    ) {
      return edge;
    }

    changed = true;
    return {
      ...edge,
      sourceHandle,
      targetHandle,
      zIndex: 0,
    };
  });

  return changed ? nextEdges : edges;
}

/**
 * Ensure edges stay below nodes and carry crisp, theme-independent visual defaults
 * so existing Mind Maps saved with Dark Mode CSS variables still render clearly
 * on the locked light canvas and in PNG/PDF exports.
 */
const DEFAULT_EDGE_STROKE = '#64748b';

export function normalizeEdges(nodes: Node[], edges: Edge[]): Edge[] {
  const base = edges.map((edge) => {
    const rawStroke = edge.style?.stroke;
    const stroke =
      typeof rawStroke === 'string' &&
      rawStroke.trim() &&
      !rawStroke.includes('--gw-text-subtle')
        ? rawStroke
        : DEFAULT_EDGE_STROKE;

    return {
      ...edge,
      type:
        edge.type === 'smoothstep' ||
        edge.type === 'straight' ||
        edge.type === 'step'
          ? edge.type
          : 'default',
      zIndex: 0,
      style: {
        ...(edge.style || {}),
        stroke,
        strokeWidth: edge.style?.strokeWidth ?? 1.75,
      },
      labelStyle: edge.label
        ? {
            fill: '#0f172a',
            fontWeight: 600,
            fontSize: 11,
            ...(edge.labelStyle || {}),
          }
        : edge.labelStyle,
      labelBgStyle: edge.label
        ? {
            fill: '#ffffff',
            fillOpacity: 0.94,
            ...(edge.labelBgStyle || {}),
          }
        : edge.labelBgStyle,
    };
  });
  return routeEdgesToNearestHandles(nodes, base);
}
