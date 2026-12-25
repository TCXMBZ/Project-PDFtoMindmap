'use client';

import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  ConnectionMode,
  SelectionMode,
  useNodesState,
  useEdgesState,
  addEdge,
  reconnectEdge,
  Connection,
  Edge,
  EdgeChange,
  Node,
  NodeChange,
  NodeTypes,
  BackgroundVariant,
  ReactFlowInstance,
} from '@xyflow/react';
import { AlertCircle, Loader2, ArrowLeft, Maximize2, Minimize2, ChevronDown } from 'lucide-react';
import CustomNode from '@/components/mindmap/CustomNode';
import MindMapToolbar, { type SaveStatus } from '@/components/mindmap/MindMapToolbar';
import MindMapLeftPanel from '@/components/mindmap/MindMapLeftPanel';
import MindMapRightPanel from '@/components/mindmap/MindMapRightPanel';
import ExportModal from '@/components/mindmap/ExportModal';
import ShareModal from '@/components/mindmap/ShareModal';
import BulkStyleToolbar from '@/components/mindmap/BulkStyleToolbar';
import MindMapContextMenu, {
  type ContextMenuState,
} from '@/components/mindmap/MindMapContextMenu';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { initialMindMapData } from '@/data/mockMindMaps';
import { useAuth } from '@/hooks/useAuth';
import {
  getMindMapById,
  getUserProfile,
  updateMindMap,
  type MindMapAccessRole,
  type ShareAccessLevel,
} from '@/lib/firestore';
import {
  getNearestHandles,
  normalizeEdges,
  routeEdgesToNearestHandles,
} from '@/lib/mindmapRouting';
import {
  MINDMAP_THEME_PRESETS,
  applyThemePreset,
  computeMindMapLayout,
  type MindMapLayoutType,
} from '@/lib/mindmapLayouts';
import {
  DEFAULT_CANVAS_BG_COLOR,
  DEFAULT_CANVAS_BG_PATTERN,
  getCanvasGridColor,
  type CanvasBgPattern,
} from '@/lib/mindmapStyles';
import {
  FIRESTORE_DOC_MAX_BYTES,
  FIRESTORE_DOC_WARN_BYTES,
  compressImageToDataUrl,
  estimateMindMapPayloadBytes,
  formatBytesCompact,
  isSupportedImageFile,
} from '@/lib/imageUpload';

interface MindMapEditorClientProps {
  id: string;
}

interface HistorySnapshot {
  nodes: Node[];
  edges: Edge[];
}

interface HistoryState {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
}

const MAX_HISTORY = 30;
const AUTO_SAVE_DELAY_MS = 1500;
const MIN_PANEL_WIDTH = 200;
const MAX_PANEL_WIDTH = 420;

const clampPanelWidth = (w: number) =>
  Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, Math.round(w)));

const deepCloneValue = <T,>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map((item) => deepCloneValue(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v !== 'function') {
        out[k] = deepCloneValue(v);
      }
    }
    return out as T;
  }
  return value;
};

const cloneSnapshot = (nodes: Node[], edges: Edge[]): HistorySnapshot => ({
  nodes: nodes.map((n) => deepCloneValue(n)),
  edges: edges.map((e) => deepCloneValue(e)),
});

export default function MindMapEditorClient({ id }: MindMapEditorClientProps) {
  const { user, loading: authLoading } = useAuth();
  const isMockId = Boolean(initialMindMapData[id]);
  const fallbackData = initialMindMapData[id];

  // State
  const [title, setTitle] = useState(fallbackData?.title || 'กำลังโหลดแผนผัง...');
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(fallbackData?.nodes || []);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    fallbackData ? normalizeEdges(fallbackData.nodes, fallbackData.edges) : []
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    fallbackData ? 'root' : null
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const [loadedMapKey, setLoadedMapKey] = useState<string | null>(isMockId ? id : null);
  const [notFound, setNotFound] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  // Sharing & access state
  const [accessRole, setAccessRole] = useState<MindMapAccessRole>('owner');
  const [isPublic, setIsPublic] = useState(false);
  const [shareAccess, setShareAccess] = useState<ShareAccessLevel>('view');
  const [sharedWithEmails, setSharedWithEmails] = useState<string[]>([]);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const isReadOnly = accessRole === 'viewer';
  const canManageSharing = accessRole === 'owner';

  const isLoadingMap = !isMockId && (authLoading || (Boolean(user) && loadedMapKey !== id));

  // Track whether initial load from Firestore is finished so we don't auto-save empty state
  const isHydratedRef = useRef(isMockId);
  const isDirtyRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const pendingResaveRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Undo / Redo history
  const [history, setHistory] = useState<HistoryState>({ past: [], future: [] });
  const historyRef = useRef<HistoryState>({ past: [], future: [] });
  const [historyVersion, setHistoryVersion] = useState(0);
  const [panelTextVersion, setPanelTextVersion] = useState(0);

  // Panel toggles & resizable widths
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [leftWidth, setLeftWidth] = useState(280);
  const [rightWidth, setRightWidth] = useState(296);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'left' | 'right'>('none');

  // Modals
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [rootDeleteAlertOpen, setRootDeleteAlertOpen] = useState(false);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [activeLayout, setActiveLayout] = useState<MindMapLayoutType>('balanced');
  const [activeThemeIndex, setActiveThemeIndex] = useState(0);
  const [canvasBgColor, setCanvasBgColor] = useState(DEFAULT_CANVAS_BG_COLOR);
  const [canvasBgPattern, setCanvasBgPattern] = useState<CanvasBgPattern>(
    DEFAULT_CANVAS_BG_PATTERN
  );
  const [themeToast, setThemeToast] = useState<string | null>(null);
  const themeToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pro Editor features state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [expandingNodeId, setExpandingNodeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageTargetRef = useRef<{
    nodeId: string | null;
    position?: { x: number; y: number };
  }>({ nodeId: null });
  const editorRootRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((msg: string, durationMs = 2800) => {
    setThemeToast(msg);
    if (themeToastTimerRef.current) clearTimeout(themeToastTimerRef.current);
    themeToastTimerRef.current = setTimeout(() => setThemeToast(null), durationMs);
  }, []);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);
  const nodesRef = useRef<Node[]>(nodes);
  const edgesRef = useRef<Edge[]>(edges);
  const titleRef = useRef<string>(title);
  const canvasBgColorRef = useRef<string>(canvasBgColor);
  const canvasBgPatternRef = useRef<CanvasBgPattern>(canvasBgPattern);

  useEffect(() => {
    canvasBgColorRef.current = canvasBgColor;
  }, [canvasBgColor]);

  useEffect(() => {
    canvasBgPatternRef.current = canvasBgPattern;
  }, [canvasBgPattern]);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  // Load Firestore Mind Map when not a mock sample ID
  useEffect(() => {
    if (isMockId) {
      isHydratedRef.current = true;
      return;
    }
    if (authLoading || !user) return;

    let active = true;
    isHydratedRef.current = false;

    getUserProfile(user.uid)
      .then((profile) => {
        if (!active || !profile?.preferences) return;
        setAutoSaveEnabled(profile.preferences.autoSaveCanvas);
      })
      .catch(() => {});

    getMindMapById(id, user.uid, user.email)
      .then((remote) => {
        if (!active) return;
        if (!remote) {
          setNotFound(true);
          setLoadedMapKey(id);
          return;
        }
        const loadedNodes = remote.nodes.length > 0 ? remote.nodes : [];
        const loadedEdges = normalizeEdges(loadedNodes, remote.edges);

        setNotFound(false);
        setTitle(remote.title);
        setNodes(loadedNodes);
        setEdges(loadedEdges);
        setAccessRole(remote.accessRole);
        setIsPublic(remote.isPublic);
        setShareAccess(remote.shareAccess);
        setSharedWithEmails(remote.sharedWithEmails);
        if (remote.canvasBgColor) {
          setCanvasBgColor(remote.canvasBgColor);
          canvasBgColorRef.current = remote.canvasBgColor;
        }
        if (remote.canvasBgPattern) {
          setCanvasBgPattern(remote.canvasBgPattern);
          canvasBgPatternRef.current = remote.canvasBgPattern;
        }
        setSelectedNodeId(remote.accessRole === 'viewer' ? null : loadedNodes[0]?.id ?? null);
        setSelectedEdgeId(null);
        setSaveStatus('saved');
        isDirtyRef.current = false;
        isHydratedRef.current = true;
        setLoadedMapKey(id);

        requestAnimationFrame(() => {
          reactFlowInstance.current?.fitView({ padding: 0.2, duration: 350 });
        });
      })
      .catch((err) => {
        console.error('[MindMapEditor] Failed to load mind map from Firestore:', err);
        if (!active) return;
        setNotFound(true);
        setLoadedMapKey(id);
      });

    return () => {
      active = false;
    };
  }, [id, isMockId, user, authLoading, setNodes, setEdges]);

  // Save helper with in-flight serialization to prevent overlapping race conditions
  const performSave = useCallback(async () => {
    if (isMockId || !user || !isHydratedRef.current || isReadOnly) {
      setSaveStatus('saved');
      isDirtyRef.current = false;
      return;
    }
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (saveInFlightRef.current) {
      pendingResaveRef.current = true;
      return;
    }

    saveInFlightRef.current = true;
    setSaveStatus('saving');
    try {
      do {
        pendingResaveRef.current = false;
        isDirtyRef.current = false;
        const currentNodes = nodesRef.current;
        const currentEdges = edgesRef.current;
        await updateMindMap(id, user.uid, {
          title: titleRef.current,
          nodes: currentNodes,
          edges: currentEdges,
          nodeCount: currentNodes.length,
          canvasBgColor: canvasBgColorRef.current,
          canvasBgPattern: canvasBgPatternRef.current,
        });
      } while (pendingResaveRef.current);

      if (!isDirtyRef.current) {
        setSaveStatus('saved');
      }
    } catch (err) {
      console.error('[MindMapEditor] Failed to save mind map:', err);
      isDirtyRef.current = true;
      setSaveStatus('error');
    } finally {
      saveInFlightRef.current = false;
    }
  }, [id, isMockId, user, isReadOnly]);

  // Warn before closing tab if there are unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirtyRef.current && !isReadOnly && !isMockId) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isReadOnly, isMockId]);

  // Schedule debounced Auto-save (~1.5s) honoring user's preference
  const markDirty = useCallback(() => {
    if (!isHydratedRef.current || isReadOnly) return;
    isDirtyRef.current = true;
    setSaveStatus('dirty');

    if (isMockId || !user || !autoSaveEnabled) return;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      performSave();
    }, AUTO_SAVE_DELAY_MS);
  }, [isMockId, user, isReadOnly, autoSaveEnabled, performSave]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const pushHistory = useCallback((snapshotNodes: Node[], snapshotEdges: Edge[]) => {
    const snap = cloneSnapshot(snapshotNodes, snapshotEdges);
    const nextHistory: HistoryState = {
      past: [...historyRef.current.past, snap].slice(-MAX_HISTORY),
      future: [],
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }, []);

  const handleLeftWidthChange = useCallback((w: number) => {
    setLeftWidth(clampPanelWidth(w));
  }, []);

  const handleRightWidthChange = useCallback((w: number) => {
    setRightWidth(clampPanelWidth(w));
  }, []);

  const handleTitleChange = useCallback(
    (newTitle: string) => {
      setTitle(newTitle);
      titleRef.current = newTitle;
      markDirty();
    },
    [markDirty]
  );

  const handleCanvasBgColorChange = useCallback(
    (color: string) => {
      setCanvasBgColor(color);
      canvasBgColorRef.current = color;
      markDirty();
    },
    [markDirty]
  );

  const handleCanvasBgPatternChange = useCallback(
    (pattern: CanvasBgPattern) => {
      setCanvasBgPattern(pattern);
      canvasBgPatternRef.current = pattern;
      markDirty();
    },
    [markDirty]
  );

  // Register Custom Node Type
  const nodeTypes: NodeTypes = useMemo(() => ({ custom: CustomNode }), []);

  // Selected objects (supports multi-select via Shift+Click / Shift+Drag box select)
  const selectedNodes = useMemo(
    () => nodes.filter((n) => n.selected),
    [nodes]
  );
  const isMultiSelect = selectedNodes.length > 1;
  const selectedNode = useMemo(
    () => (isMultiSelect ? null : nodes.find((n) => n.id === selectedNodeId) || null),
    [nodes, selectedNodeId, isMultiSelect]
  );
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  // Connect handler (with automatic nearest-side fallback)
  const onConnect = useCallback(
    (params: Connection) => {
      if (!params.source || !params.target || params.source === params.target) return;
      pushHistory(nodesRef.current, edgesRef.current);

      const sourceNode = nodesRef.current.find((n) => n.id === params.source);
      const targetNode = nodesRef.current.find((n) => n.id === params.target);
      const autoHandles =
        sourceNode && targetNode ? getNearestHandles(sourceNode, targetNode) : null;

      const hasExplicitHandles = Boolean(params.sourceHandle && params.targetHandle);

      setEdges((eds) =>
        addEdge(
          {
            ...params,
            sourceHandle: params.sourceHandle || autoHandles?.sourceHandle || 'right',
            targetHandle: params.targetHandle || autoHandles?.targetHandle || 'left',
            type: 'default',
            zIndex: 0,
            data: hasExplicitHandles ? { manualHandles: true } : undefined,
            style: { stroke: '#64748b', strokeWidth: 1.75 },
          },
          eds
        )
      );
      markDirty();
    },
    [pushHistory, setEdges, markDirty]
  );

  // Reconnect edge endpoints interactively & lock manual handles
  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      pushHistory(nodesRef.current, edgesRef.current);
      setEdges((eds) =>
        reconnectEdge(oldEdge, newConnection, eds).map((edge) => {
          if (
            edge.source === newConnection.source &&
            edge.target === newConnection.target &&
            edge.sourceHandle === newConnection.sourceHandle &&
            edge.targetHandle === newConnection.targetHandle
          ) {
            return {
              ...edge,
              zIndex: 0,
              data: {
                ...(edge.data || {}),
                manualHandles: true,
              },
            };
          }
          return edge;
        })
      );
      markDirty();
    },
    [pushHistory, setEdges, markDirty]
  );

  // Record history once before dragging a node
  const onNodeDragStart = useCallback(() => {
    pushHistory(nodesRef.current, edgesRef.current);
  }, [pushHistory]);

  // Live smart edge routing while dragging
  const onNodeDrag = useCallback(
    (_: React.MouseEvent | MouseEvent | TouchEvent, draggedNode: Node) => {
      const updatedNodes = nodesRef.current.map((n) =>
        n.id === draggedNode.id ? { ...n, position: draggedNode.position } : n
      );
      nodesRef.current = updatedNodes;
      const touchedIds = new Set([draggedNode.id]);
      setEdges((eds) => routeEdgesToNearestHandles(updatedNodes, eds, touchedIds));
    },
    [setEdges]
  );

  // Final smart edge routing + mark dirty when drag finishes
  const onNodeDragStop = useCallback(
    (_: React.MouseEvent | MouseEvent | TouchEvent, draggedNode: Node) => {
      const updatedNodes = nodesRef.current.map((n) =>
        n.id === draggedNode.id ? { ...n, position: draggedNode.position } : n
      );
      nodesRef.current = updatedNodes;
      const touchedIds = new Set([draggedNode.id]);
      setEdges((eds) => routeEdgesToNearestHandles(updatedNodes, eds, touchedIds));
      markDirty();
    },
    [setEdges, markDirty]
  );

  // Node & Edge selection
  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
  }, []);

  const onEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    setSelectedEdgeId(edge.id);
    setSelectedNodeId(null);
    setRightCollapsed(false);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedEdgeId(null);
  }, []);

  // Update Node Data from Right Panel or Floating Toolbar
  const handleUpdateNode = useCallback(
    (nodeId: string, updatedData: Record<string, unknown>, syncPanelText = false) => {
      pushHistory(nodesRef.current, edgesRef.current);
      setNodes((nds) =>
        nds.map((node) => {
          if (node.id === nodeId) {
            return {
              ...node,
              data: {
                ...node.data,
                ...updatedData,
              },
            };
          }
          return node;
        })
      );
      if (syncPanelText) {
        setPanelTextVersion((v) => v + 1);
      }
      markDirty();
    },
    [pushHistory, setNodes, markDirty]
  );

  // Bulk update all currently selected nodes (1 Undo step + Auto-save)
  const handleBulkUpdateNodes = useCallback(
    (updatedData: Record<string, unknown>) => {
      if (isReadOnly) return;
      const selectedIds = new Set(
        nodesRef.current.filter((n) => n.selected).map((n) => n.id)
      );
      if (selectedIds.size === 0) return;

      pushHistory(nodesRef.current, edgesRef.current);
      setNodes((nds) =>
        nds.map((node) => {
          if (!selectedIds.has(node.id)) return node;
          return {
            ...node,
            data: {
              ...node.data,
              ...updatedData,
            },
          };
        })
      );
      markDirty();
    },
    [isReadOnly, pushHistory, setNodes, markDirty]
  );

  // Bulk delete all selected nodes except root (1 Undo step + Auto-save)
  const handleBulkDeleteNodes = useCallback(() => {
    if (isReadOnly) return;
    const selectedIds = nodesRef.current.filter((n) => n.selected).map((n) => n.id);
    const deletableIds = new Set(selectedIds.filter((nid) => nid !== 'root'));
    if (deletableIds.size === 0) {
      if (selectedIds.includes('root')) {
        setRootDeleteAlertOpen(true);
      }
      return;
    }

    pushHistory(nodesRef.current, edgesRef.current);
    setNodes((nds) => nds.filter((n) => !deletableIds.has(n.id)));
    setEdges((eds) =>
      eds.filter((e) => !deletableIds.has(e.source) && !deletableIds.has(e.target))
    );
    setSelectedNodeId('root');
    setSelectedEdgeId(null);
    markDirty();
  }, [isReadOnly, pushHistory, setNodes, setEdges, markDirty]);

  // Clear all node/edge selections
  const handleClearSelection = useCallback(() => {
    setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  }, [setNodes]);

  // Duplicate Node (Canva Ctrl+D / toolbar button)
  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      if (isReadOnly) return;
      const currentNodes = nodesRef.current;
      const target = currentNodes.find((n) => n.id === nodeId);
      if (!target) return;

      pushHistory(currentNodes, edgesRef.current);

      const newId = `node-dup-${Date.now()}`;
      const clonedData = deepCloneValue((target.data ?? {}) as Record<string, unknown>);
      delete clonedData.onAddChild;
      delete clonedData.onUpdateNode;
      delete clonedData.onDuplicateNode;
      delete clonedData.onDeleteNode;
      delete clonedData.readOnly;

      const sourceLevel = clonedData.level === 'root' ? 'branch' : clonedData.level || 'subtopic';
      const duplicatedNode: Node = {
        id: newId,
        type: target.type || 'custom',
        selected: true,
        position: {
          x: Math.round((target.position.x + 36) / 12) * 12,
          y: Math.round((target.position.y + 36) / 12) * 12,
        },
        ...(typeof target.width === 'number' ? { width: target.width } : {}),
        ...(typeof target.height === 'number' ? { height: target.height } : {}),
        ...(target.style ? { style: deepCloneValue(target.style) } : {}),
        data: {
          ...clonedData,
          level: sourceLevel,
          label: `${String(clonedData.label || 'โหนด')} (สำเนา)`,
        },
      };

      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), duplicatedNode]);
      setSelectedNodeId(newId);
      setSelectedEdgeId(null);
      markDirty();
    },
    [isReadOnly, pushHistory, setNodes, markDirty]
  );

  // Update Edge properties from Right Panel
  const handleUpdateEdge = useCallback(
    (edgeId: string, updates: Partial<Edge> & { resetHandles?: boolean }) => {
      pushHistory(nodesRef.current, edgesRef.current);
      setEdges((eds) => {
        const mapped = eds.map((edge) => {
          if (edge.id !== edgeId) return edge;
          const nextData = { ...((edge.data ?? {}) as Record<string, unknown>) };
          if (updates.resetHandles) {
            delete nextData.manualHandles;
          }
          const { resetHandles: _ignored, ...rest } = updates;
          void _ignored;
          return {
            ...edge,
            ...rest,
            zIndex: 0,
            data: Object.keys(nextData).length > 0 ? nextData : undefined,
          };
        });
        return updates.resetHandles
          ? routeEdgesToNearestHandles(nodesRef.current, mapped)
          : mapped;
      });
      markDirty();
    },
    [pushHistory, setEdges, markDirty]
  );

  // Delete Edge
  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      pushHistory(nodesRef.current, edgesRef.current);
      setEdges((eds) => eds.filter((e) => e.id !== edgeId));
      setSelectedEdgeId((sel) => (sel === edgeId ? null : sel));
      markDirty();
    },
    [pushHistory, setEdges, markDirty]
  );

  // Add new branch or subtopic
  const handleAddNode = useCallback(
    (level: 'branch' | 'subtopic') => {
      const currentNodes = nodesRef.current;
      const parent = currentNodes.find((n) => n.id === selectedNodeId) || currentNodes[0];
      if (!parent) return;

      pushHistory(currentNodes, edgesRef.current);

      const newId = `node-${Date.now()}`;
      const baseX = parent.position.x + (level === 'subtopic' ? 320 : 350);
      const baseY = parent.position.y;

      const isOverlapping = (x: number, y: number) =>
        currentNodes.some(
          (n) => Math.abs(n.position.x - x) < 220 && Math.abs(n.position.y - y) < 110
        );

      let posX = baseX;
      let posY = baseY;
      for (let step = 0; step < 30; step++) {
        const offsetY = step === 0 ? 0 : (step % 2 === 1 ? 1 : -1) * Math.ceil(step / 2) * 120;
        const candidateY = baseY + offsetY;
        if (!isOverlapping(baseX, candidateY)) {
          posX = baseX;
          posY = candidateY;
          break;
        }
        if (step === 29) {
          posX = baseX + 280;
          posY = baseY;
        }
      }

      const newNode: Node = {
        id: newId,
        type: 'custom',
        selected: true,
        position: { x: posX, y: posY },
        data: {
          label: level === 'branch' ? `หัวข้อใหม่ (${currentNodes.length})` : 'ข้อย่อยใหม่',
          description: 'เพิ่มคำอธิบายสั้นๆ ของหัวข้อนี้',
          level,
          color: level === 'branch' ? '#0f766e' : undefined,
          fontSize: level === 'branch' ? '14px' : '12px',
        },
      };

      const { sourceHandle, targetHandle } = getNearestHandles(parent, newNode);
      const newEdge: Edge = {
        id: `e-${parent.id}-${newId}`,
        source: parent.id,
        target: newId,
        sourceHandle,
        targetHandle,
        type: 'default',
        zIndex: 0,
        style: { stroke: '#64748b', strokeWidth: 1.75 },
      };

      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
      setEdges((eds) => [...eds, newEdge]);
      setSelectedNodeId(newId);
      setSelectedEdgeId(null);
      markDirty();
    },
    [pushHistory, selectedNodeId, setNodes, setEdges, markDirty]
  );

  // Quick Add Child directly from a node's + button
  const handleAddChildFromNode = useCallback(
    (parentId: string) => {
      const currentNodes = nodesRef.current;
      const currentEdges = edgesRef.current;
      const parent = currentNodes.find((n) => n.id === parentId);
      if (!parent) return;

      pushHistory(currentNodes, currentEdges);

      const level: 'branch' | 'subtopic' =
        parent.data?.level === 'root' ? 'branch' : 'subtopic';
      const siblingCount = currentEdges.filter((e) => e.source === parentId).length;
      const offsetStep = Math.ceil(siblingCount / 2) * 124;
      const offsetY =
        siblingCount === 0 ? 0 : (siblingCount % 2 === 1 ? 1 : -1) * offsetStep;

      const newId = `node-${Date.now()}`;
      const newNode: Node = {
        id: newId,
        type: 'custom',
        selected: true,
        position: {
          x: parent.position.x + 340,
          y: parent.position.y + offsetY,
        },
        data: {
          label: level === 'branch' ? `หัวข้อใหม่ (${currentNodes.length})` : 'ข้อย่อยใหม่',
          description: 'เพิ่มคำอธิบายสั้นๆ ของหัวข้อนี้',
          level,
          color: level === 'branch' ? '#0f766e' : undefined,
          fontSize: level === 'branch' ? '14px' : '12px',
        },
      };

      const { sourceHandle, targetHandle } = getNearestHandles(parent, newNode);
      const newEdge: Edge = {
        id: `e-${parentId}-${newId}`,
        source: parentId,
        target: newId,
        sourceHandle,
        targetHandle,
        type: 'default',
        zIndex: 0,
        style: { stroke: '#64748b', strokeWidth: 1.75 },
      };

      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
      setEdges((eds) => [...eds, newEdge]);
      setSelectedNodeId(newId);
      setSelectedEdgeId(null);
      markDirty();
    },
    [pushHistory, setNodes, setEdges, markDirty]
  );

  // Delete node
  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (nodeId === 'root') {
        setRootDeleteAlertOpen(true);
        return;
      }
      pushHistory(nodesRef.current, edgesRef.current);
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
      setSelectedNodeId('root');
      setSelectedEdgeId(null);
      markDirty();
    },
    [pushHistory, setNodes, setEdges, markDirty]
  );

  // Zero-overlap Auto-Layout (uses current layout mode & real Thai/English text dimensions)
  const handleAutoLayout = useCallback(() => {
    const currentNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    if (currentNodes.length === 0) return;

    pushHistory(currentNodes, currentEdges);

    const { nodes: nextNodes, edges: nextEdges } = computeMindMapLayout(
      currentNodes,
      currentEdges,
      activeLayout,
      { resetManualHandles: true }
    );

    nodesRef.current = nextNodes;
    edgesRef.current = nextEdges;
    setNodes(nextNodes);
    setEdges(nextEdges);
    markDirty();

    requestAnimationFrame(() => {
      reactFlowInstance.current?.fitView({ padding: 0.2, duration: 500 });
    });
  }, [activeLayout, pushHistory, setNodes, setEdges, markDirty]);

  // Shuffle Style & Layout (one-click theme + shapes + edges + zero-overlap layout)
  const handleShuffleStyle = useCallback(() => {
    if (isReadOnly) return;
    const currentNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    if (currentNodes.length === 0) return;

    pushHistory(currentNodes, currentEdges);

    const totalPresets = MINDMAP_THEME_PRESETS.length;
    const otherIndices = Array.from({ length: totalPresets }, (_, i) => i).filter(
      (i) => i !== activeThemeIndex
    );
    const nextIndex =
      otherIndices[Math.floor(Math.random() * otherIndices.length)] ?? 0;
    const preset = MINDMAP_THEME_PRESETS[nextIndex];

    const { nodes: nextNodes, edges: nextEdges } = applyThemePreset(
      currentNodes,
      currentEdges,
      preset
    );

    nodesRef.current = nextNodes;
    edgesRef.current = nextEdges;
    setNodes(nextNodes);
    setEdges(nextEdges);
    setActiveThemeIndex(nextIndex);
    setActiveLayout(preset.layout);
    setPanelTextVersion((v) => v + 1);
    markDirty();

    const layoutLabel =
      preset.layout === 'top-down'
        ? 'บนลงล่าง'
        : preset.layout === 'right-tree'
          ? 'แตกกิ่งขวา'
          : 'ซ้าย-ขวาสมดุล';
    setThemeToast(`เปลี่ยนเป็นธีม "${preset.name}" • ผัง${layoutLabel}`);
    if (themeToastTimerRef.current) clearTimeout(themeToastTimerRef.current);
    themeToastTimerRef.current = setTimeout(() => setThemeToast(null), 2600);

    requestAnimationFrame(() => {
      reactFlowInstance.current?.fitView({ padding: 0.2, duration: 550 });
    });
  }, [isReadOnly, activeThemeIndex, pushHistory, setNodes, setEdges, markDirty]);

  useEffect(() => {
    return () => {
      if (themeToastTimerRef.current) clearTimeout(themeToastTimerRef.current);
    };
  }, []);

  // AI Generate (adds a suggested branch + subtopic with smart handles)
  const handleAiGenerate = useCallback(() => {
    setIsAiGenerating(true);
    setTimeout(() => {
      const currentNodes = nodesRef.current;
      const currentEdges = edgesRef.current;
      const rootNode = currentNodes.find((n) => n.id === 'root') || currentNodes[0];
      if (!rootNode) {
        setIsAiGenerating(false);
        return;
      }

      pushHistory(currentNodes, currentEdges);

      const stamp = Date.now();
      const newBranchId = `branch-ai-${stamp}`;
      const newSubId = `sub-ai-${stamp}`;

      const newBranch: Node = {
        id: newBranchId,
        type: 'custom',
        position: { x: rootNode.position.x + 360, y: rootNode.position.y + 220 },
        data: {
          label: 'หัวข้อเพิ่มเติม (AI)',
          description: 'แนวคิดเพิ่มเติมที่แนะนำให้ศึกษาต่อยอดจากแผนผังนี้',
          level: 'branch',
          color: '#059669',
          fontSize: '14px',
        },
      };

      const newSub: Node = {
        id: newSubId,
        type: 'custom',
        position: { x: rootNode.position.x + 690, y: rootNode.position.y + 220 },
        data: {
          label: 'รายละเอียดสำคัญ',
          description: 'แก้ไขข้อความหรือแตกหัวข้อย่อยเพิ่มได้ตามต้องการ',
          level: 'subtopic',
          color: '#FFFFFF',
          fontSize: '12px',
        },
      };

      const h1 = getNearestHandles(rootNode, newBranch);
      const h2 = getNearestHandles(newBranch, newSub);

      const edge1: Edge = {
        id: `e-root-${newBranchId}`,
        source: rootNode.id,
        target: newBranchId,
        sourceHandle: h1.sourceHandle,
        targetHandle: h1.targetHandle,
        type: 'default',
        zIndex: 0,
        animated: true,
        style: { stroke: '#059669', strokeWidth: 2 },
      };

      const edge2: Edge = {
        id: `e-${newBranchId}-${newSubId}`,
        source: newBranchId,
        target: newSubId,
        sourceHandle: h2.sourceHandle,
        targetHandle: h2.targetHandle,
        type: 'default',
        zIndex: 0,
        style: { stroke: '#64748b', strokeWidth: 1.75 },
      };

      setNodes((nds) => [...nds, newBranch, newSub]);
      setEdges((eds) => [...eds, edge1, edge2]);
      setIsAiGenerating(false);
      markDirty();
      requestAnimationFrame(() => {
        reactFlowInstance.current?.fitView({ padding: 0.2, duration: 700 });
      });
    }, 650);
  }, [pushHistory, setNodes, setEdges, markDirty]);

  // Undo / Redo handlers
  const handleUndo = useCallback(() => {
    const prev = historyRef.current;
    if (prev.past.length === 0) return;

    const lastSnapshot = prev.past[prev.past.length - 1];
    const target = cloneSnapshot(lastSnapshot.nodes, lastSnapshot.edges);
    const currentSnap = cloneSnapshot(nodesRef.current, edgesRef.current);

    const nextHistory: HistoryState = {
      past: prev.past.slice(0, -1),
      future: [...prev.future, currentSnap].slice(-MAX_HISTORY),
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);

    nodesRef.current = target.nodes;
    edgesRef.current = target.edges;
    setNodes(target.nodes);
    setEdges(target.edges);
    markDirty();
    setSelectedNodeId((sel) =>
      sel && target.nodes.some((n) => n.id === sel) ? sel : target.nodes[0]?.id ?? null
    );
    setSelectedEdgeId(null);
    setHistoryVersion((v) => v + 1);
  }, [setNodes, setEdges, markDirty]);

  const handleRedo = useCallback(() => {
    const prev = historyRef.current;
    if (prev.future.length === 0) return;

    const nextSnapshot = prev.future[prev.future.length - 1];
    const target = cloneSnapshot(nextSnapshot.nodes, nextSnapshot.edges);
    const currentSnap = cloneSnapshot(nodesRef.current, edgesRef.current);

    const nextHistory: HistoryState = {
      past: [...prev.past, currentSnap].slice(-MAX_HISTORY),
      future: prev.future.slice(0, -1),
    };
    historyRef.current = nextHistory;
    setHistory(nextHistory);

    nodesRef.current = target.nodes;
    edgesRef.current = target.edges;
    setNodes(target.nodes);
    setEdges(target.edges);
    markDirty();
    setSelectedNodeId((sel) =>
      sel && target.nodes.some((n) => n.id === sel) ? sel : target.nodes[0]?.id ?? null
    );
    setSelectedEdgeId(null);
    setHistoryVersion((v) => v + 1);
  }, [setNodes, setEdges, markDirty]);

  // Wrapped ReactFlow change handlers
  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const filteredChanges = changes.filter(
        (change) => !(change.type === 'remove' && change.id === 'root')
      );
      if (filteredChanges.length === 0) return;

      const hasRemoval = filteredChanges.some((change) => change.type === 'remove');
      const hasResizeFinish = filteredChanges.some(
        (change) => change.type === 'dimensions' && change.resizing === false
      );
      if (hasRemoval) {
        pushHistory(nodesRef.current, edgesRef.current);
        markDirty();
      } else if (hasResizeFinish) {
        markDirty();
      }

      onNodesChange(filteredChanges);
    },
    [onNodesChange, pushHistory, markDirty]
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      if (changes.length === 0) return;

      const hasRemoval = changes.some((change) => change.type === 'remove');
      if (hasRemoval) {
        pushHistory(nodesRef.current, edgesRef.current);
        markDirty();
      }

      onEdgesChange(changes);
    },
    [onEdgesChange, pushHistory, markDirty]
  );

  // Keyboard shortcuts: Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y, Ctrl+S, Delete/Backspace on edge
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedEdgeId && !isReadOnly) {
        e.preventDefault();
        handleDeleteEdge(selectedEdgeId);
        return;
      }

      if (isReadOnly) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (key === 'y' && !e.shiftKey) {
        e.preventDefault();
        handleRedo();
      } else if (key === 's') {
        e.preventDefault();
        performSave();
      } else if (key === 'd' && selectedNodeId) {
        e.preventDefault();
        handleDuplicateNode(selectedNodeId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    performSave,
    handleDuplicateNode,
    selectedNodeId,
    selectedEdgeId,
    handleDeleteEdge,
    isReadOnly,
  ]);

  const handleInlineUpdateNode = useCallback(
    (nodeId: string, updatedData: Record<string, unknown>) => {
      handleUpdateNode(nodeId, updatedData, 'label' in updatedData || 'description' in updatedData);
    },
    [handleUpdateNode]
  );

  // --- Pro Feature 1: Image Upload, Attach & Clipboard Paste (Ctrl+V) ---
  const applyImageFileToCanvas = useCallback(
    async (
      file: File | Blob,
      targetNodeId: string | null,
      flowPosition?: { x: number; y: number }
    ) => {
      if (isReadOnly) return;
      try {
        showToast('กำลังย่อขนาดรูปภาพให้เหมาะกับแคนวาส...', 4000);
        const compressed = await compressImageToDataUrl(file);
        const currentNodes = nodesRef.current;
        const currentEdges = edgesRef.current;

        const currentSize = estimateMindMapPayloadBytes(currentNodes, currentEdges);
        const projectedSize = currentSize + compressed.sizeBytes + 400;

        if (projectedSize > FIRESTORE_DOC_MAX_BYTES) {
          showToast(
            `ไม่สามารถเพิ่มรูปได้ ขนาดแผนผังรวม (${formatBytesCompact(projectedSize)}) เกินขีดจำกัด Firestore 1 MB`,
            4500
          );
          return;
        }

        pushHistory(currentNodes, currentEdges);

        if (targetNodeId) {
          setNodes((nds) =>
            nds.map((node) => {
              if (node.id !== targetNodeId) return node;
              return {
                ...node,
                data: {
                  ...node.data,
                  imageUrl: compressed.dataUrl,
                },
              };
            })
          );
        } else {
          const newId = `img-${Date.now()}`;
          const centerPos = flowPosition
            ? {
                x: Math.round(flowPosition.x / 12) * 12,
                y: Math.round(flowPosition.y / 12) * 12,
              }
            : reactFlowInstance.current
              ? (() => {
                  const vp = reactFlowInstance.current.getViewport();
                  return {
                    x: Math.round((-vp.x + 420) / Math.max(0.2, vp.zoom) / 12) * 12,
                    y: Math.round((-vp.y + 220) / Math.max(0.2, vp.zoom) / 12) * 12,
                  };
                })()
              : { x: 240, y: 120 };

          const aspectW = Math.min(280, Math.max(200, Math.round(compressed.width * 0.48)));
          const newNode: Node = {
            id: newId,
            type: 'custom',
            selected: true,
            position: centerPos,
            width: aspectW,
            style: { width: aspectW },
            data: {
              label: 'รูปภาพประกอบ',
              description: '',
              level: 'subtopic',
              color: '#ffffff',
              borderColor: '#cbd5e1',
              borderStyle: 'solid',
              shape: 'rounded',
              imageUrl: compressed.dataUrl,
              isImageNode: true,
            },
          };

          setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
          setSelectedNodeId(newId);
          setSelectedEdgeId(null);
        }

        markDirty();

        if (projectedSize > FIRESTORE_DOC_WARN_BYTES) {
          showToast(
            `เพิ่มรูปสำเร็จ (${formatBytesCompact(compressed.sizeBytes)}) • เตือน: ขนาดรวมใกล้เต็ม 1 MB (${formatBytesCompact(projectedSize)})`,
            4500
          );
        } else {
          showToast(`เพิ่มรูปภาพเรียบร้อย (${formatBytesCompact(compressed.sizeBytes)})`, 2400);
        }
      } catch (err) {
        console.error('[MindMapEditor] Image insert failed:', err);
        showToast(
          err instanceof Error ? err.message : 'ไม่สามารถใส่รูปภาพได้ กรุณาลองใหม่',
          3600
        );
      }
    },
    [isReadOnly, pushHistory, setNodes, markDirty, showToast]
  );

  const openImagePicker = useCallback(
    (targetNodeId: string | null = null, position?: { x: number; y: number }) => {
      if (isReadOnly) return;
      imageTargetRef.current = { nodeId: targetNodeId, position };
      imageInputRef.current?.click();
    },
    [isReadOnly]
  );

  const handleImageFileSelected = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      applyImageFileToCanvas(
        file,
        imageTargetRef.current.nodeId,
        imageTargetRef.current.position
      );
    },
    [applyImageFileToCanvas]
  );

  // Paste image directly from clipboard (Ctrl+V) when not focused inside an input
  useEffect(() => {
    if (isReadOnly) return;
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob && isSupportedImageFile(blob)) {
            e.preventDefault();
            applyImageFileToCanvas(blob, null);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isReadOnly, applyImageFileToCanvas]);

  // --- Pro Feature 2: AI Expand Node (calls /api/mindmap/expand) ---
  const handleExpandNode = useCallback(
    async (nodeId: string) => {
      if (isReadOnly || expandingNodeId) return;
      const currentNodes = nodesRef.current;
      const currentEdges = edgesRef.current;
      const parent = currentNodes.find((n) => n.id === nodeId);
      if (!parent) return;

      const parentData = (parent.data ?? {}) as Record<string, unknown>;
      const existingChildren = currentEdges
        .filter((e) => e.source === nodeId)
        .map((e) => {
          const child = currentNodes.find((n) => n.id === e.target);
          return String((child?.data as Record<string, unknown>)?.label || '').trim();
        })
        .filter(Boolean);

      setExpandingNodeId(nodeId);
      showToast('Gemini AI กำลังคิดหัวข้อย่อยเพิ่มเติม...', 6000);

      try {
        const response = await fetch('/api/mindmap/expand', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mindMapTitle: titleRef.current,
            nodeLabel: String(parentData.label || 'หัวข้อ'),
            nodeDescription: String(parentData.description || ''),
            existingChildren,
          }),
        });

        const rawText = await response.text();
        let data: { subtopics?: Array<{ label: string; description: string }>; error?: string } | null = null;
        if (rawText) {
          try {
            data = JSON.parse(rawText);
          } catch {
            throw new Error(`เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง (${response.status})`);
          }
        }

        if (!response.ok || !data?.subtopics || data.subtopics.length === 0) {
          throw new Error(data?.error || 'ไม่สามารถขยายกิ่งด้วย AI ได้ กรุณาลองอีกครั้ง');
        }

        pushHistory(nodesRef.current, edgesRef.current);

        const latestNodes = nodesRef.current;
        const latestEdges = edgesRef.current;
        const isParentRoot = parent.id === 'root' || parentData.level === 'root';
        const branchColor =
          typeof parentData.color === 'string' &&
          parentData.color.toUpperCase() !== '#FFFFFF'
            ? parentData.color
            : '#0f766e';

        const parentX = parent.position.x;
        const parentY = parent.position.y;
        const isLeftSide =
          !isParentRoot &&
          (() => {
            const rootNode = latestNodes.find((n) => n.id === 'root');
            return rootNode ? parentX < rootNode.position.x : false;
          })();
        const dir = isLeftSide ? -1 : 1;
        const baseX = parentX + dir * 320;

        // Place new children vertically without overlapping existing nodes
        const existingSiblings = latestEdges.filter((e) => e.source === nodeId).length;
        const startOffset =
          existingSiblings > 0
            ? existingSiblings * 116
            : -((data.subtopics.length - 1) * 116) / 2;

        const isColliding = (x: number, y: number, list: Node[]) =>
          list.some(
            (n) => Math.abs(n.position.x - x) < 230 && Math.abs(n.position.y - y) < 92
          );

        const stamp = Date.now();
        const addedNodes: Node[] = [];
        const addedEdges: Edge[] = [];
        const occupied = [...latestNodes];

        data.subtopics.forEach((sub, idx) => {
          const newId = `ai-${stamp}-${idx + 1}`;
          let posY = Math.round(parentY + startOffset + idx * 116);
          for (let attempt = 0; attempt < 24; attempt++) {
            if (!isColliding(baseX, posY, occupied)) break;
            posY += 100;
          }

          const newNode: Node = {
            id: newId,
            type: 'custom',
            position: { x: Math.round(baseX), y: Math.round(posY) },
            data: {
              label: sub.label,
              description: sub.description,
              level: isParentRoot ? 'branch' : 'subtopic',
              color: isParentRoot ? branchColor : '#ffffff',
              borderColor: branchColor,
              borderStyle: 'solid',
              shape: isParentRoot ? 'card' : 'rounded',
              fontSize: isParentRoot ? '14px' : '12px',
            },
          };

          const edge: Edge = {
            id: `e-${nodeId}-${newId}`,
            source: nodeId,
            target: newId,
            sourceHandle: dir === 1 ? 'right' : 'left',
            targetHandle: dir === 1 ? 'left' : 'right',
            type: 'default',
            zIndex: 0,
            style: { stroke: branchColor, strokeWidth: 1.75 },
          };

          occupied.push(newNode);
          addedNodes.push(newNode);
          addedEdges.push(edge);
        });

        // Ensure parent is expanded so newly added AI nodes are immediately visible
        const nextNodes = [
          ...latestNodes.map((n) =>
            n.id === nodeId && n.data?.isCollapsed
              ? { ...n, data: { ...n.data, isCollapsed: false } }
              : n
          ),
          ...addedNodes,
        ];
        const nextEdges = [...latestEdges, ...addedEdges];

        nodesRef.current = nextNodes;
        edgesRef.current = nextEdges;
        setNodes(nextNodes);
        setEdges(nextEdges);
        markDirty();
        showToast(`AI เพิ่มหัวข้อย่อยใหม่ ${addedNodes.length} ข้อแล้ว!`, 2800);
      } catch (err) {
        console.error('[MindMapEditor] AI Expand failed:', err);
        showToast(
          err instanceof Error ? err.message : 'ไม่สามารถขยายกิ่งด้วย AI ได้',
          3600
        );
      } finally {
        setExpandingNodeId(null);
      }
    },
    [isReadOnly, expandingNodeId, pushHistory, setNodes, setEdges, markDirty, showToast]
  );

  // --- Pro Feature 3: Fullscreen / Presentation Mode ---
  const handleToggleFullscreen = useCallback(async () => {
    const entering = !isFullscreen;
    setIsFullscreen(entering);

    try {
      if (entering) {
        if (editorRootRef.current?.requestFullscreen) {
          await editorRootRef.current.requestFullscreen();
        }
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback: fixed full-viewport CSS overlay stays active seamlessly
    }

    requestAnimationFrame(() => {
      reactFlowInstance.current?.fitView({ padding: 0.16, duration: 400 });
    });
  }, [isFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onEscExit = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onEscExit);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onEscExit);
    };
  }, [isFullscreen]);

  // --- Pro Feature 4: Collapse / Expand Branch (works in Read-only too!) ---
  const branchMeta = useMemo(() => {
    const childrenMap = new Map<string, string[]>();
    for (const e of edges) {
      const list = childrenMap.get(e.source) || [];
      if (!list.includes(e.target)) list.push(e.target);
      childrenMap.set(e.source, list);
    }

    const collectDescendants = (startId: string): Set<string> => {
      const hidden = new Set<string>();
      const queue = [...(childrenMap.get(startId) || [])];
      while (queue.length > 0) {
        const current = queue.shift()!;
        if (hidden.has(current) || current === startId) continue;
        hidden.add(current);
        for (const child of childrenMap.get(current) || []) {
          if (!hidden.has(child)) queue.push(child);
        }
      }
      return hidden;
    };

    const hiddenNodeIds = new Set<string>();
    const hiddenCountByNode = new Map<string, number>();

    for (const n of nodes) {
      if ((n.data as Record<string, unknown>)?.isCollapsed === true) {
        const desc = collectDescendants(n.id);
        hiddenCountByNode.set(n.id, desc.size);
        desc.forEach((idToHide) => hiddenNodeIds.add(idToHide));
      }
    }

    const hiddenEdgeIds = new Set<string>();
    for (const e of edges) {
      if (hiddenNodeIds.has(e.source) || hiddenNodeIds.has(e.target)) {
        hiddenEdgeIds.add(e.id);
      }
    }

    return { childrenMap, hiddenNodeIds, hiddenEdgeIds, hiddenCountByNode };
  }, [nodes, edges]);

  const handleToggleCollapseBranch = useCallback(
    (nodeId: string) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, isCollapsed: !n.data?.isCollapsed } }
            : n
        )
      );
      if (!isReadOnly) {
        markDirty();
      }
    },
    [setNodes, isReadOnly, markDirty]
  );

  const handleExpandAllBranches = useCallback(() => {
    setNodes((nds) =>
      nds.map((n) =>
        n.data?.isCollapsed ? { ...n, data: { ...n.data, isCollapsed: false } } : n
      )
    );
    if (!isReadOnly) markDirty();
  }, [setNodes, isReadOnly, markDirty]);

  const hasCollapsedBranches = branchMeta.hiddenNodeIds.size > 0;

  // --- Pro Feature 5: Context Menu handlers ---
  const onNodeContextMenu = useCallback(
    (e: React.MouseEvent, node: Node) => {
      if (isReadOnly) return;
      e.preventDefault();
      e.stopPropagation();
      setSelectedNodeId(node.id);
      setSelectedEdgeId(null);
      setContextMenu({
        type: 'node',
        x: e.clientX,
        y: e.clientY,
        nodeId: node.id,
      });
    },
    [isReadOnly]
  );

  const onPaneContextMenu = useCallback(
    (e: React.MouseEvent | MouseEvent) => {
      if (isReadOnly) return;
      e.preventDefault();
      const flowPos = reactFlowInstance.current?.screenToFlowPosition({
        x: e.clientX,
        y: e.clientY,
      }) ?? { x: 240, y: 160 };
      setContextMenu({
        type: 'pane',
        x: e.clientX,
        y: e.clientY,
        flowPosition: flowPos,
      });
    },
    [isReadOnly]
  );

  const handleAddNodeAtPosition = useCallback(
    (pos: { x: number; y: number }) => {
      if (isReadOnly) return;
      pushHistory(nodesRef.current, edgesRef.current);
      const newId = `node-${Date.now()}`;
      const newNode: Node = {
        id: newId,
        type: 'custom',
        selected: true,
        position: {
          x: Math.round(pos.x / 12) * 12,
          y: Math.round(pos.y / 12) * 12,
        },
        data: {
          label: 'หัวข้อใหม่',
          description: 'ดับเบิลคลิกเพื่อแก้ไขข้อความ',
          level: 'branch',
          color: '#0f766e',
          shape: 'rounded',
          fontSize: '14px',
        },
      };
      setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
      setSelectedNodeId(newId);
      setSelectedEdgeId(null);
      markDirty();
    },
    [isReadOnly, pushHistory, setNodes, markDirty]
  );

  // Attach runtime callbacks cleanly without polluting node state or Firestore
  const nodesWithActions: Node[] = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        hidden: branchMeta.hiddenNodeIds.has(n.id),
        data: {
          ...n.data,
          readOnly: isReadOnly,
          hideToolbar: isMultiSelect,
          hasChildren: (branchMeta.childrenMap.get(n.id)?.length || 0) > 0,
          hiddenCount: branchMeta.hiddenCountByNode.get(n.id) || 0,
          isExpanding: expandingNodeId === n.id,
          onAddChild: isReadOnly ? undefined : handleAddChildFromNode,
          onUpdateNode: isReadOnly ? undefined : handleInlineUpdateNode,
          onDuplicateNode: isReadOnly ? undefined : handleDuplicateNode,
          onDeleteNode: isReadOnly ? undefined : handleDeleteNode,
          onExpandNode: isReadOnly ? undefined : handleExpandNode,
          onToggleCollapse: handleToggleCollapseBranch,
          onAttachImage: isReadOnly ? undefined : (nid: string) => openImagePicker(nid),
        },
      })),
    [
      nodes,
      branchMeta,
      isReadOnly,
      isMultiSelect,
      expandingNodeId,
      handleAddChildFromNode,
      handleInlineUpdateNode,
      handleDuplicateNode,
      handleDeleteNode,
      handleExpandNode,
      handleToggleCollapseBranch,
      openImagePicker,
    ]
  );

  // Highlight selected edge visually & hide collapsed descendants' edges
  const styledEdges: Edge[] = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        hidden: branchMeta.hiddenEdgeIds.has(e.id),
        selected: e.id === selectedEdgeId,
        zIndex: 0,
      })),
    [edges, branchMeta, selectedEdgeId]
  );

  // Toolbar Actions
  const handleZoomIn = () => reactFlowInstance.current?.zoomIn();
  const handleZoomOut = () => reactFlowInstance.current?.zoomOut();
  const handleFitView = () => reactFlowInstance.current?.fitView({ padding: 0.2, duration: 600 });

  if (isLoadingMap) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--gw-bg)]">
        <div className="gw-glass rounded-3xl px-8 py-7 flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gw-accent)]" />
          <p className="text-sm font-semibold text-[var(--gw-text)]">กำลังโหลดแผนผังความคิด...</p>
          <p className="text-xs text-[var(--gw-text-muted)]">ดึงข้อมูลจาก Cloud Firestore</p>
        </div>
      </div>
    );
  }

  if (notFound || (!isMockId && !authLoading && !user)) {
    return (
      <div className="h-screen w-screen flex items-center justify-center p-4 bg-[var(--gw-bg)]">
        <div className="gw-glass rounded-3xl px-8 py-8 max-w-md w-full flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[var(--gw-text)]">ไม่พบแผนผังความคิดนี้</h2>
          <p className="text-xs text-[var(--gw-text-muted)] leading-relaxed">
            แผนผังอาจถูกลบไปแล้ว หรือคุณไม่มีสิทธิ์เข้าถึงข้อมูลของบัญชีอื่น
          </p>
          <Link
            href="/mindmaps"
            className="gw-button-primary mt-2 px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับไปหน้ารวม Mind Maps
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={editorRootRef}
      className={`h-screen w-screen flex flex-col overflow-hidden select-none ${
        isFullscreen ? 'fixed inset-0 z-[80]' : 'relative'
      }`}
      style={{
        backgroundColor: isFullscreen ? canvasBgColor : 'var(--gw-bg)',
        backgroundImage: isFullscreen
          ? undefined
          : 'var(--gw-wallpaper, var(--gw-bg-gradient))',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Hidden image file input for toolbar / node / context menu image uploads */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleImageFileSelected}
        className="hidden"
      />

      {/* Top Floating Glass Toolbar (hidden in Fullscreen presentation mode) */}
      {!isFullscreen && (
      <div className="p-3 pb-0 z-20 shrink-0">
        <MindMapToolbar
          title={title}
          onTitleChange={handleTitleChange}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onFitView={handleFitView}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={!isReadOnly && history.past.length > 0}
          canRedo={!isReadOnly && history.future.length > 0}
          onSave={performSave}
          saveStatus={saveStatus}
          onOpenExport={() => setExportOpen(true)}
          onOpenShare={() => setShareOpen(true)}
          onAiGenerate={handleAiGenerate}
          isAiGenerating={isAiGenerating}
          onAutoLayout={handleAutoLayout}
          onShuffleStyle={handleShuffleStyle}
          activeThemeName={MINDMAP_THEME_PRESETS[activeThemeIndex]?.name}
          canvasBgColor={canvasBgColor}
          canvasBgPattern={canvasBgPattern}
          onCanvasBgColorChange={handleCanvasBgColorChange}
          onCanvasBgPatternChange={handleCanvasBgPatternChange}
          onAddImage={() => openImagePicker(null)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          readOnly={isReadOnly}
          canShare={canManageSharing}
        />
      </div>
      )}

      {/* Main Canvas Workspace with Floating Left & Right Glass Panels */}
      <div className={`flex-1 flex relative overflow-hidden ${isFullscreen ? 'p-0 gap-0' : 'gap-3 p-2.5 sm:p-3'}`}>
        {/* Left Panel (Desktop, hidden in Fullscreen or Read-only) */}
        {!isReadOnly && !isFullscreen && (
          <div className="hidden md:block h-full">
            <MindMapLeftPanel
              nodes={nodes}
              selectedNodeId={selectedNodeId}
              onSelectNode={(nodeId) => {
                setSelectedNodeId(nodeId);
                setSelectedEdgeId(null);
                const targetNode = nodes.find((n) => n.id === nodeId);
                if (targetNode) {
                  reactFlowInstance.current?.setCenter(
                    targetNode.position.x + 80,
                    targetNode.position.y + 40,
                    { zoom: 1.1, duration: 600 }
                  );
                }
              }}
              onAddNode={handleAddNode}
              onDeleteNode={handleDeleteNode}
              isCollapsed={leftCollapsed}
              onToggleCollapse={() => setLeftCollapsed(!leftCollapsed)}
              width={leftWidth}
              onWidthChange={handleLeftWidthChange}
            />
          </div>
        )}

        {/* Center: React Flow Canvas (customizable per mind map, independent of app theme) */}
        <div
          ref={canvasContainerRef}
          className={`flex-1 h-full relative overflow-hidden transition-colors duration-200 ${
            isFullscreen ? 'rounded-none border-0' : 'border border-slate-200/80 shadow-inner rounded-2xl'
          }`}
          style={{ backgroundColor: canvasBgColor }}
        >
          <ReactFlow
            nodes={nodesWithActions}
            edges={styledEdges}
            onNodesChange={isReadOnly ? undefined : handleNodesChange}
            onEdgesChange={isReadOnly ? undefined : handleEdgesChange}
            onConnect={isReadOnly ? undefined : onConnect}
            onReconnect={isReadOnly ? undefined : onReconnect}
            edgesReconnectable={!isReadOnly}
            nodesDraggable={!isReadOnly}
            nodesConnectable={!isReadOnly}
            elementsSelectable={!isReadOnly}
            connectionMode={ConnectionMode.Loose}
            onNodeDragStart={isReadOnly ? undefined : onNodeDragStart}
            onNodeDrag={isReadOnly ? undefined : onNodeDrag}
            onNodeDragStop={isReadOnly ? undefined : onNodeDragStop}
            onNodeClick={isReadOnly ? undefined : onNodeClick}
            onEdgeClick={isReadOnly ? undefined : onEdgeClick}
            onPaneClick={() => {
              onPaneClick();
              setContextMenu(null);
            }}
            onNodeContextMenu={onNodeContextMenu}
            onPaneContextMenu={onPaneContextMenu}
            nodeTypes={nodeTypes}
            onInit={(instance) => {
              reactFlowInstance.current = instance;
              instance.fitView({ padding: 0.2 });
            }}
            fitView
            snapToGrid
            snapGrid={[12, 12]}
            selectionKeyCode="Shift"
            multiSelectionKeyCode="Shift"
            selectionMode={SelectionMode.Partial}
            panOnDrag
            zoomOnPinch
            panOnScroll
            selectionOnDrag={false}
            minZoom={0.2}
            maxZoom={2.5}
            defaultEdgeOptions={{
              type: 'default',
              zIndex: 0,
              style: { stroke: '#64748b', strokeWidth: 1.75 },
            }}
          >
            {canvasBgPattern !== 'none' && (
              <Background
                color={getCanvasGridColor(canvasBgColor)}
                gap={canvasBgPattern === 'lines' ? 24 : 20}
                size={canvasBgPattern === 'cross' ? 2 : 1.2}
                variant={
                  canvasBgPattern === 'lines'
                    ? BackgroundVariant.Lines
                    : canvasBgPattern === 'cross'
                      ? BackgroundVariant.Cross
                      : BackgroundVariant.Dots
                }
              />
            )}
            <Controls
              showInteractive={false}
              className="!bg-transparent !border-none !shadow-none [&_button]:!min-w-[36px] [&_button]:!min-h-[36px] [&_button]:!bg-white/95 [&_button]:!border [&_button]:!border-slate-200 [&_button]:!text-slate-700 [&_button:hover]:!bg-emerald-50 [&_button:hover]:!text-emerald-700 [&_button]:!shadow-xs [&_button]:!rounded-lg [&_button]:!mb-1"
            />
            <MiniMap
              className="hidden md:block !w-[168px] !h-[108px] !bg-white/95 !border !border-slate-200 !rounded-xl !shadow-sm"
              nodeColor={(n) => {
                if (n.data?.level === 'root') return '#0f766e';
                const c = n.data?.color ? String(n.data.color) : '';
                if (c && c.toUpperCase() !== '#FFFFFF') return c;
                return '#64748b';
              }}
              maskColor="rgba(226, 232, 240, 0.65)"
              pannable
              zoomable
            />
          </ReactFlow>

          {/* Fullscreen Floating Corner Controls */}
          {isFullscreen && (
            <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
              {hasCollapsedBranches && (
                <button
                  type="button"
                  onClick={handleExpandAllBranches}
                  className="bg-white/95 hover:bg-amber-50 border border-slate-200 shadow-lg px-3 py-2 rounded-xl text-xs font-semibold text-amber-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  กางทั้งหมด
                </button>
              )}
              <button
                type="button"
                onClick={handleFitView}
                className="bg-white/95 hover:bg-slate-50 border border-slate-200 shadow-lg px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                title="จัดพอดีหน้าจอ"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#0f766e]" />
                Fit View
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="bg-slate-900 hover:bg-slate-800 text-white shadow-lg px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                title="ออกจากโหมดนำเสนอ (Esc)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                ออกจากเต็มจอ (Esc)
              </button>
            </div>
          )}

          {/* Mobile Drawer Toggles (shown on < md) */}
          {!isReadOnly && !isFullscreen && (
            <div className="md:hidden absolute bottom-3 right-3 z-20 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobilePanel((p) => (p === 'left' ? 'none' : 'left'))}
                className="bg-white/95 border border-slate-200 shadow-sm min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                โหนด ({nodes.length})
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel((p) => (p === 'right' ? 'none' : 'right'))}
                className="bg-[#0f766e] hover:bg-[#0d9488] text-white shadow-sm min-h-[44px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {selectedEdge ? 'เส้นโยง' : 'คุณสมบัติ'}
              </button>
            </div>
          )}

          {/* Floating Bulk Style Toolbar (when 2+ nodes are selected) */}
          {!isReadOnly && isMultiSelect && (
            <BulkStyleToolbar
              selectedNodes={selectedNodes}
              onBulkUpdate={handleBulkUpdateNodes}
              onBulkDelete={handleBulkDeleteNodes}
              onClearSelection={handleClearSelection}
            />
          )}

          {/* Theme shuffle toast */}
          {themeToast && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-semibold shadow-lg whitespace-nowrap animate-in fade-in slide-in-from-top-2 duration-200">
              {themeToast}
            </div>
          )}

          {/* Quick status badge on canvas */}
          <div className="hidden sm:flex absolute bottom-4 left-14 z-10 px-3 py-1.5 rounded-xl bg-white/95 border border-slate-200 shadow-xs text-[11px] font-medium text-slate-600 items-center gap-2 pointer-events-none">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              {isMockId
                ? 'Demo Canvas'
                : isReadOnly
                  ? 'Read-only View'
                  : accessRole === 'editor'
                    ? 'Shared Editor'
                    : 'Firestore Sync'}{' '}
              • {nodes.length} โหนด • {edges.length} เส้นเชื่อม
            </span>
          </div>
        </div>

        {/* Right Panel (Desktop) */}
        {!isReadOnly && !isFullscreen && (
          <div className="hidden md:block h-full">
            <MindMapRightPanel
              key={`${isMultiSelect ? `bulk-${selectedNodes.length}` : selectedEdge?.id ?? selectedNode?.id ?? 'none'}-${historyVersion}-${panelTextVersion}`}
              selectedNode={selectedNode}
              selectedNodes={selectedNodes}
              selectedEdge={selectedEdge}
              onUpdateNode={handleUpdateNode}
              onBulkUpdateNodes={handleBulkUpdateNodes}
              onBulkDeleteNodes={handleBulkDeleteNodes}
              onClearSelection={handleClearSelection}
              onDuplicateNode={handleDuplicateNode}
              onDeleteNode={handleDeleteNode}
              onExpandNode={handleExpandNode}
              onAttachImage={(nid) => openImagePicker(nid)}
              expandingNodeId={expandingNodeId}
              onUpdateEdge={handleUpdateEdge}
              onDeleteEdge={handleDeleteEdge}
              isCollapsed={rightCollapsed}
              onToggleCollapse={() => setRightCollapsed(!rightCollapsed)}
              width={rightWidth}
              onWidthChange={handleRightWidthChange}
            />
          </div>
        )}

        {/* Mobile Overlay Drawers for Left/Right Panels */}
        {!isReadOnly && !isFullscreen && mobilePanel !== 'none' && (
          <div
            className="md:hidden fixed inset-0 z-40 bg-black/45 backdrop-blur-xs flex justify-center items-end p-2.5"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobilePanel('none');
            }}
          >
            <div className="w-full max-w-sm h-[75dvh]">
              {mobilePanel === 'left' ? (
                <MindMapLeftPanel
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={(nodeId) => {
                    setSelectedNodeId(nodeId);
                    setSelectedEdgeId(null);
                    setMobilePanel('none');
                    const targetNode = nodes.find((n) => n.id === nodeId);
                    if (targetNode) {
                      reactFlowInstance.current?.setCenter(
                        targetNode.position.x + 80,
                        targetNode.position.y + 40,
                        { zoom: 1.1, duration: 600 }
                      );
                    }
                  }}
                  onAddNode={handleAddNode}
                  onDeleteNode={handleDeleteNode}
                  isCollapsed={false}
                  onToggleCollapse={() => setMobilePanel('none')}
                />
              ) : (
                <MindMapRightPanel
                  key={`${isMultiSelect ? `bulk-${selectedNodes.length}` : selectedEdge?.id ?? selectedNode?.id ?? 'none'}-${historyVersion}-${panelTextVersion}`}
                  selectedNode={selectedNode}
                  selectedNodes={selectedNodes}
                  selectedEdge={selectedEdge}
                  onUpdateNode={handleUpdateNode}
                  onBulkUpdateNodes={handleBulkUpdateNodes}
                  onBulkDeleteNodes={handleBulkDeleteNodes}
                  onClearSelection={handleClearSelection}
                  onDuplicateNode={handleDuplicateNode}
                  onDeleteNode={handleDeleteNode}
                  onExpandNode={handleExpandNode}
                  onAttachImage={(nid) => openImagePicker(nid)}
                  expandingNodeId={expandingNodeId}
                  onUpdateEdge={handleUpdateEdge}
                  onDeleteEdge={handleDeleteEdge}
                  isCollapsed={false}
                  onToggleCollapse={() => setMobilePanel('none')}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Export & Share Modals */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        mindMapTitle={title}
        nodes={nodesWithActions}
        edges={styledEdges}
        canvasRef={canvasContainerRef}
        canvasBgColor={canvasBgColor}
      />
      <MindMapContextMenu
        menu={contextMenu}
        onClose={() => setContextMenu(null)}
        isRoot={contextMenu?.nodeId === 'root'}
        hasChildren={
          contextMenu?.nodeId
            ? (branchMeta.childrenMap.get(contextMenu.nodeId)?.length || 0) > 0
            : false
        }
        isCollapsedBranch={
          contextMenu?.nodeId
            ? Boolean(nodes.find((n) => n.id === contextMenu.nodeId)?.data?.isCollapsed)
            : false
        }
        isExpanding={Boolean(contextMenu?.nodeId && expandingNodeId === contextMenu.nodeId)}
        onAddChild={() => contextMenu?.nodeId && handleAddChildFromNode(contextMenu.nodeId)}
        onExpandAi={() => contextMenu?.nodeId && handleExpandNode(contextMenu.nodeId)}
        onAttachImage={() =>
          contextMenu?.nodeId && openImagePicker(contextMenu.nodeId)
        }
        onDuplicateNode={() =>
          contextMenu?.nodeId && handleDuplicateNode(contextMenu.nodeId)
        }
        onToggleCollapse={() =>
          contextMenu?.nodeId && handleToggleCollapseBranch(contextMenu.nodeId)
        }
        onDeleteNode={() => contextMenu?.nodeId && handleDeleteNode(contextMenu.nodeId)}
        onAddNodeAtPosition={() =>
          contextMenu?.flowPosition && handleAddNodeAtPosition(contextMenu.flowPosition)
        }
        onAddImageNodeAtPosition={() =>
          openImagePicker(null, contextMenu?.flowPosition)
        }
        onAutoLayout={handleAutoLayout}
        onShuffleStyle={handleShuffleStyle}
        onFitView={handleFitView}
      />
      <ShareModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        mindMapId={id}
        mindMapTitle={title}
        isPublic={isPublic}
        shareAccess={shareAccess}
        sharedWithEmails={sharedWithEmails}
        canManageSharing={canManageSharing}
        isDemo={isMockId}
        onSharingChange={(next) => {
          setIsPublic(next.isPublic);
          setShareAccess(next.shareAccess);
          setSharedWithEmails(next.sharedWithEmails);
        }}
      />
      <ConfirmModal
        isOpen={rootDeleteAlertOpen}
        onClose={() => setRootDeleteAlertOpen(false)}
        mode="alert"
        variant="danger"
        title="ไม่สามารถลบโหนดหลักได้"
        message="โหนดหลัก (Root Node) เป็นจุดศูนย์กลางของแผนผังความคิด จึงไม่สามารถลบออกได้"
        confirmText="รับทราบ"
      />
    </div>
  );
}
