import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type FieldValue,
  type Timestamp,
} from 'firebase/firestore';
import {
  deleteObject,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import type { User } from 'firebase/auth';
import type { Edge, Node } from '@xyflow/react';
import { db, storage } from './firebase';
import type { DocumentItem, FileType, MindMapItem } from '@/types';

export const COLLECTIONS = {
  USERS: 'users',
  DOCUMENTS: 'documents',
  MINDMAPS: 'mindmaps',
  CHAT_HISTORY: 'chatHistory',
  STUDY_SESSIONS: 'studySessions',
} as const;

export interface UserPreferences {
  aiLanguage: 'th' | 'en';
  autoSaveCanvas: boolean;
  emailNotif: boolean;
}

export interface FirestoreUserRecord {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  provider: string;
  institution?: string;
  bio?: string;
  preferences?: UserPreferences;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

export interface FirestoreDocumentRecord {
  id?: string;
  userId: string;
  name: string;
  fileType: FileType;
  fileSize: string;
  storagePath?: string;
  status: 'ready' | 'processing' | 'error';
  pageCount: number;
  overview?: string;
  topics?: string[];
  keywords?: string[];
  summary?: string[];
  extractedText?: string;
  mindmapId?: string;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

export type ShareAccessLevel = 'view' | 'edit';
export type MindMapAccessRole = 'owner' | 'editor' | 'viewer';

export interface FirestoreMindMapRecord {
  id?: string;
  userId: string;
  documentId?: string;
  documentName?: string;
  title: string;
  nodes: unknown[];
  edges: unknown[];
  nodeCount: number;
  coverColor?: string;
  canvasBgColor?: string;
  canvasBgPattern?: 'dots' | 'lines' | 'cross' | 'none';
  previewNodes?: string[];
  isPublic?: boolean;
  shareAccess?: ShareAccessLevel;
  sharedWithEmails?: string[];
  ownerName?: string;
  ownerEmail?: string;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

export interface MindMapSharingConfig {
  isPublic: boolean;
  shareAccess: ShareAccessLevel;
  sharedWithEmails: string[];
  ownerName?: string;
  ownerEmail?: string;
}

export interface LoadedMindMapData {
  id: string;
  title: string;
  documentId?: string;
  nodes: Node[];
  edges: Edge[];
  accessRole: MindMapAccessRole;
  isPublic: boolean;
  shareAccess: ShareAccessLevel;
  sharedWithEmails: string[];
  ownerName: string;
  ownerEmail: string;
  canvasBgColor?: string;
  canvasBgPattern?: 'dots' | 'lines' | 'cross' | 'none';
}

export interface SharedMindMapItem extends MindMapItem {
  ownerName: string;
  ownerEmail: string;
  shareAccess: ShareAccessLevel;
  isPublic: boolean;
}

export interface FirestoreChatHistoryRecord {
  id?: string;
  userId: string;
  documentId?: string;
  title: string;
  messages: Array<{
    id: string;
    sender: 'user' | 'ai';
    text: string;
    timestamp: string;
  }>;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

export interface FirestoreStudySessionRecord {
  id?: string;
  userId: string;
  documentId?: string;
  type: 'quiz' | 'flashcard';
  title: string;
  score?: number;
  totalQuestions?: number;
  completedAt?: Timestamp | FieldValue;
  createdAt?: Timestamp | FieldValue;
}

export function getCollectionRef(name: (typeof COLLECTIONS)[keyof typeof COLLECTIONS]) {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  return collection(db, name);
}

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function formatTimestampThai(value: unknown): string {
  let date: Date | null = null;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    date = (value as Timestamp).toDate();
  } else if (value instanceof Date) {
    date = value;
  }
  if (!date) return 'เมื่อสักครู่';
  return `${date.getDate()} ${THAI_SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function getTimestampMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  return 0;
}

function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined && typeof item !== 'function')
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined || typeof v === 'function') continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

function buildPreviewNodes(nodes: Node[]): string[] {
  return nodes
    .slice(0, 4)
    .map((n) => String((n.data as { label?: string })?.label || '').trim())
    .filter(Boolean);
}

function mapDocSnapToItem(id: string, data: Record<string, unknown>): DocumentItem {
  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    name: typeof data.name === 'string' ? data.name : 'Untitled Document',
    fileType: (data.fileType === 'docx' || data.fileType === 'txt' ? data.fileType : 'pdf') as FileType,
    fileSize: typeof data.fileSize === 'string' ? data.fileSize : '-',
    uploadDate: formatTimestampThai(data.createdAt ?? data.updatedAt),
    status: (data.status === 'processing' || data.status === 'error' ? data.status : 'ready'),
    pageCount: typeof data.pageCount === 'number' ? data.pageCount : 1,
    createdAtMs: getTimestampMillis(data.createdAt ?? data.updatedAt) || undefined,
    storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
    extractedText: typeof data.extractedText === 'string' ? data.extractedText : undefined,
    mindmapId: typeof data.mindmapId === 'string' ? data.mindmapId : undefined,
    overview: typeof data.overview === 'string' ? data.overview : undefined,
    topics: Array.isArray(data.topics) ? (data.topics as string[]) : [],
    keywords: Array.isArray(data.keywords) ? (data.keywords as string[]) : [],
    summary: Array.isArray(data.summary) ? (data.summary as string[]) : [],
  };
}

/**
 * Create or update the user's profile record in Firestore (`users/{uid}`).
 * Errors are caught and logged so transient Firestore issues never block Auth sign-in.
 */
export async function upsertUserDocument(
  user: User,
  providerOverride?: string
): Promise<void> {
  if (!db) return;

  try {
    const userRef = doc(db, COLLECTIONS.USERS, user.uid);
    const snap = await getDoc(userRef);

    const provider =
      providerOverride ||
      user.providerData?.[0]?.providerId ||
      'password';

    const displayName =
      user.displayName?.trim() ||
      (user.email ? user.email.split('@')[0] : 'MindMap User');

    const basePayload: FirestoreUserRecord = {
      uid: user.uid,
      displayName,
      email: user.email || '',
      photoURL: user.photoURL || null,
      provider,
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(userRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, basePayload, { merge: true });
    }
  } catch (err) {
    console.warn('[Firestore] Failed to sync user profile:', err);
  }
}

export interface CreateDocumentAndMindMapInput {
  userId: string;
  file?: File;
  name: string;
  fileType: FileType;
  fileSize: string;
  pageCount: number;
  extractedText: string;
  overview: string;
  topics: string[];
  keywords: string[];
  summary: string[];
  mindmap: {
    title: string;
    nodes: Node[];
    edges: Edge[];
  };
}

/**
 * Upload raw file to Firebase Storage (best-effort; never blocks Firestore save)
 * then save Document + AI-generated Mind Map linked to the user's uid.
 */
export async function createDocumentAndMindMap(
  input: CreateDocumentAndMindMapInput
): Promise<{ documentId: string; mindmapId: string; storagePath?: string }> {
  if (!db) {
    throw new Error('ระบบฐานข้อมูล Firestore ยังไม่ได้เชื่อมต่อ');
  }

  let storagePath: string | undefined;
  if (storage && input.file) {
    try {
      const safeName = input.name.replace(/[^\w.\-ก-๙]+/g, '_');
      const path = `documents/${input.userId}/${Date.now()}_${safeName}`;
      const fileRef = storageRef(storage, path);
      await uploadBytes(fileRef, input.file, {
        contentType: input.file.type || 'application/octet-stream',
      });
      storagePath = path;
    } catch (storageErr) {
      console.warn('[Storage] Upload skipped (Storage unavailable or permission denied):', storageErr);
    }
  }

  const docPayload: FirestoreDocumentRecord = {
    userId: input.userId,
    name: input.name,
    fileType: input.fileType,
    fileSize: input.fileSize,
    status: 'ready',
    pageCount: input.pageCount,
    overview: input.overview,
    topics: input.topics,
    keywords: input.keywords,
    summary: input.summary,
    extractedText: input.extractedText,
    ...(storagePath ? { storagePath } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, COLLECTIONS.DOCUMENTS), docPayload);

  const cleanNodes = sanitizeForFirestore(input.mindmap.nodes);
  const cleanEdges = sanitizeForFirestore(input.mindmap.edges);
  const previewNodes = buildPreviewNodes(cleanNodes);

  const mindmapPayload: FirestoreMindMapRecord = {
    userId: input.userId,
    documentId: docRef.id,
    documentName: input.name,
    title: input.mindmap.title || input.name,
    nodes: cleanNodes,
    edges: cleanEdges,
    nodeCount: cleanNodes.length,
    coverColor: '#0f766e',
    previewNodes,
    isPublic: false,
    shareAccess: 'view',
    sharedWithEmails: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const mindmapRef = await addDoc(collection(db, COLLECTIONS.MINDMAPS), mindmapPayload);

  await updateDoc(docRef, {
    mindmapId: mindmapRef.id,
    updatedAt: serverTimestamp(),
  });

  return {
    documentId: docRef.id,
    mindmapId: mindmapRef.id,
    storagePath,
  };
}

export async function getUserDocuments(uid: string): Promise<DocumentItem[]> {
  if (!db || !uid) return [];
  const q = query(collection(db, COLLECTIONS.DOCUMENTS), where('userId', '==', uid));
  const snapshot = await getDocs(q);
  const rows = snapshot.docs.map((d) => ({
    item: mapDocSnapToItem(d.id, d.data() as Record<string, unknown>),
    ts: getTimestampMillis((d.data() as Record<string, unknown>).createdAt),
  }));
  rows.sort((a, b) => b.ts - a.ts);
  return rows.map((r) => r.item);
}

export async function getDocumentById(docId: string, uid: string): Promise<DocumentItem | null> {
  if (!db || !docId || !uid) return null;
  const snap = await getDoc(doc(db, COLLECTIONS.DOCUMENTS, docId));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  if (data.userId !== uid) return null;
  return mapDocSnapToItem(snap.id, data);
}

export async function getUserMindMaps(uid: string): Promise<MindMapItem[]> {
  if (!db || !uid) return [];
  const q = query(collection(db, COLLECTIONS.MINDMAPS), where('userId', '==', uid));
  const snapshot = await getDocs(q);
  const rows = snapshot.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    const rawNodes = Array.isArray(data.nodes) ? (data.nodes as Node[]) : [];
    const previewNodes = Array.isArray(data.previewNodes)
      ? (data.previewNodes as string[])
      : rawNodes
          .slice(0, 4)
          .map((n) => String((n.data as { label?: string })?.label || ''))
          .filter(Boolean);

    return {
      item: {
        id: d.id,
        title: typeof data.title === 'string' ? data.title : 'Untitled Mind Map',
        documentId: typeof data.documentId === 'string' ? data.documentId : '',
        documentName: typeof data.documentName === 'string' ? data.documentName : '',
        nodeCount: typeof data.nodeCount === 'number' ? data.nodeCount : rawNodes.length,
        lastModified: formatTimestampThai(data.updatedAt ?? data.createdAt),
        createdAtMs: getTimestampMillis(data.createdAt ?? data.updatedAt) || undefined,
        coverColor: typeof data.coverColor === 'string' ? data.coverColor : '#0f766e',
        previewNodes,
      } satisfies MindMapItem,
      ts: getTimestampMillis(data.updatedAt ?? data.createdAt),
    };
  });
  rows.sort((a, b) => b.ts - a.ts);
  return rows.map((r) => r.item);
}

export async function getUserProfile(uid: string): Promise<FirestoreUserRecord | null> {
  if (!db || !uid) return null;
  const snap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  const prefs =
    data.preferences && typeof data.preferences === 'object'
      ? (data.preferences as Record<string, unknown>)
      : null;

  return {
    uid: typeof data.uid === 'string' ? data.uid : uid,
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    email: typeof data.email === 'string' ? data.email : '',
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    provider: typeof data.provider === 'string' ? data.provider : 'password',
    institution: typeof data.institution === 'string' ? data.institution : '',
    bio: typeof data.bio === 'string' ? data.bio : '',
    preferences: {
      aiLanguage: prefs?.aiLanguage === 'en' ? 'en' : 'th',
      autoSaveCanvas:
        typeof prefs?.autoSaveCanvas === 'boolean' ? prefs.autoSaveCanvas : true,
      emailNotif: typeof prefs?.emailNotif === 'boolean' ? prefs.emailNotif : true,
    },
  };
}

export interface UpdateUserProfileInput {
  displayName?: string;
  photoURL?: string | null;
  institution?: string;
  bio?: string;
  preferences?: Partial<UserPreferences>;
}

export async function updateUserProfile(
  uid: string,
  data: UpdateUserProfileInput
): Promise<void> {
  if (!db) {
    throw new Error('ระบบฐานข้อมูล Firestore ยังไม่ได้เชื่อมต่อ');
  }
  if (!uid) {
    throw new Error('ไม่พบรหัสผู้ใช้งาน');
  }

  const payload: Record<string, unknown> = {
    uid,
    updatedAt: serverTimestamp(),
  };

  if (typeof data.displayName === 'string') {
    payload.displayName = data.displayName.trim();
  }
  if (data.photoURL !== undefined) {
    payload.photoURL = data.photoURL;
  }
  if (typeof data.institution === 'string') {
    payload.institution = data.institution.trim();
  }
  if (typeof data.bio === 'string') {
    payload.bio = data.bio.trim();
  }
  if (data.preferences) {
    payload.preferences = sanitizeForFirestore(data.preferences);
  }

  await setDoc(doc(db, COLLECTIONS.USERS, uid), payload, { merge: true });
}

export async function getMindMapById(
  mindmapId: string,
  uid: string,
  userEmail?: string | null
): Promise<LoadedMindMapData | null> {
  if (!db || !mindmapId || !uid) return null;
  const snap = await getDoc(doc(db, COLLECTIONS.MINDMAPS, mindmapId));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;

  const normalizedEmail = (userEmail || '').trim().toLowerCase();
  const sharedWithEmails = Array.isArray(data.sharedWithEmails)
    ? data.sharedWithEmails
        .map((e) => String(e).trim().toLowerCase())
        .filter(Boolean)
    : [];
  const isPublic = data.isPublic === true;
  const shareAccess: ShareAccessLevel = data.shareAccess === 'edit' ? 'edit' : 'view';

  const isOwner = data.userId === uid;
  const isSharedEmail = Boolean(normalizedEmail && sharedWithEmails.includes(normalizedEmail));

  if (!isOwner && !isSharedEmail && !isPublic) {
    return null;
  }

  const accessRole: MindMapAccessRole = isOwner
    ? 'owner'
    : shareAccess === 'edit'
      ? 'editor'
      : 'viewer';

  return {
    id: snap.id,
    title: typeof data.title === 'string' ? data.title : 'Untitled Mind Map',
    documentId: typeof data.documentId === 'string' ? data.documentId : undefined,
    nodes: Array.isArray(data.nodes) ? (data.nodes as Node[]) : [],
    edges: Array.isArray(data.edges) ? (data.edges as Edge[]) : [],
    accessRole,
    isPublic,
    shareAccess,
    sharedWithEmails,
    ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
    ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : '',
    canvasBgColor: typeof data.canvasBgColor === 'string' ? data.canvasBgColor : '#f8fafc',
    canvasBgPattern:
      data.canvasBgPattern === 'lines' ||
      data.canvasBgPattern === 'cross' ||
      data.canvasBgPattern === 'none' ||
      data.canvasBgPattern === 'dots'
        ? data.canvasBgPattern
        : 'dots',
  };
}

export async function updateMindMapSharing(
  mindmapId: string,
  uid: string,
  config: MindMapSharingConfig
): Promise<void> {
  if (!db) {
    throw new Error('ระบบฐานข้อมูล Firestore ยังไม่ได้เชื่อมต่อ');
  }
  if (!mindmapId || !uid) {
    throw new Error('ไม่พบข้อมูลแผนผังหรือผู้ใช้งาน');
  }

  const cleanEmails = Array.from(
    new Set(
      config.sharedWithEmails
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const payload = sanitizeForFirestore({
    isPublic: Boolean(config.isPublic),
    shareAccess: config.shareAccess === 'edit' ? 'edit' : 'view',
    sharedWithEmails: cleanEmails,
    ownerName: config.ownerName?.trim() || undefined,
    ownerEmail: config.ownerEmail?.trim().toLowerCase() || undefined,
    updatedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, COLLECTIONS.MINDMAPS, mindmapId), payload);
}

export async function getSharedMindMapsForUser(
  userEmail: string
): Promise<SharedMindMapItem[]> {
  if (!db || !userEmail) return [];
  const normalizedEmail = userEmail.trim().toLowerCase();
  if (!normalizedEmail) return [];

  const q = query(
    collection(db, COLLECTIONS.MINDMAPS),
    where('sharedWithEmails', 'array-contains', normalizedEmail)
  );
  const snapshot = await getDocs(q);
  const rows = snapshot.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    const rawNodes = Array.isArray(data.nodes) ? (data.nodes as Node[]) : [];
    const previewNodes = Array.isArray(data.previewNodes)
      ? (data.previewNodes as string[])
      : rawNodes
          .slice(0, 4)
          .map((n) => String((n.data as { label?: string })?.label || ''))
          .filter(Boolean);

    return {
      item: {
        id: d.id,
        title: typeof data.title === 'string' ? data.title : 'Untitled Mind Map',
        documentId: typeof data.documentId === 'string' ? data.documentId : '',
        documentName: typeof data.documentName === 'string' ? data.documentName : '',
        nodeCount: typeof data.nodeCount === 'number' ? data.nodeCount : rawNodes.length,
        lastModified: formatTimestampThai(data.updatedAt ?? data.createdAt),
        createdAtMs: getTimestampMillis(data.createdAt ?? data.updatedAt) || undefined,
        coverColor: typeof data.coverColor === 'string' ? data.coverColor : '#0f766e',
        previewNodes,
        ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
        ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : '',
        shareAccess: (data.shareAccess === 'edit' ? 'edit' : 'view') as ShareAccessLevel,
        isPublic: data.isPublic === true,
      } satisfies SharedMindMapItem,
      ts: getTimestampMillis(data.updatedAt ?? data.createdAt),
    };
  });
  rows.sort((a, b) => b.ts - a.ts);
  return rows.map((r) => r.item);
}

export async function createBlankMindMap(
  uid: string,
  title = 'แผนผังความคิดใหม่',
  ownerInfo?: { displayName?: string; email?: string }
): Promise<string> {
  if (!db) {
    throw new Error('ระบบฐานข้อมูล Firestore ยังไม่ได้เชื่อมต่อ');
  }

  const safeTitle = title.trim() || 'แผนผังความคิดใหม่';
  const rootNode: Node = {
    id: 'root',
    type: 'custom',
    position: { x: 420, y: 240 },
    data: {
      label: safeTitle,
      description: 'คลิกที่ปุ่ม + หรือเมนูด้านซ้ายเพื่อเพิ่มหัวข้อหลัก',
      level: 'root',
      color: '#0f766e',
      fontSize: '16px',
    },
  };

  const payload: FirestoreMindMapRecord = sanitizeForFirestore({
    userId: uid,
    documentName: 'สร้างเองบนแคนวาส',
    title: safeTitle,
    nodes: [sanitizeForFirestore(rootNode)],
    edges: [],
    nodeCount: 1,
    coverColor: '#0f766e',
    previewNodes: [safeTitle],
    isPublic: false,
    shareAccess: 'view',
    sharedWithEmails: [],
    ownerName: ownerInfo?.displayName?.trim() || undefined,
    ownerEmail: ownerInfo?.email?.trim().toLowerCase() || undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const mindmapRef = await addDoc(collection(db, COLLECTIONS.MINDMAPS), payload);
  return mindmapRef.id;
}

export interface UpdateMindMapInput {
  title?: string;
  nodes?: Node[];
  edges?: Edge[];
  nodeCount?: number;
  coverColor?: string;
  canvasBgColor?: string;
  canvasBgPattern?: 'dots' | 'lines' | 'cross' | 'none';
}

export async function updateMindMap(
  mindmapId: string,
  uid: string,
  data: UpdateMindMapInput
): Promise<void> {
  if (!db) {
    throw new Error('ระบบฐานข้อมูล Firestore ยังไม่ได้เชื่อมต่อ');
  }
  if (!mindmapId || !uid) {
    throw new Error('ไม่พบข้อมูลแผนผังหรือผู้ใช้งาน');
  }

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof data.title === 'string') {
    payload.title = data.title.trim() || 'Untitled Mind Map';
  }
  if (Array.isArray(data.nodes)) {
    const cleanNodes = sanitizeForFirestore(data.nodes).map((node) => {
      const nodeData =
        node.data && typeof node.data === 'object'
          ? { ...(node.data as Record<string, unknown>) }
          : {};
      delete nodeData.onAddChild;
      delete nodeData.onUpdateNode;
      delete nodeData.onDuplicateNode;
      delete nodeData.onDeleteNode;
      delete nodeData.onExpandNode;
      delete nodeData.onToggleCollapse;
      delete nodeData.onAttachImage;
      delete nodeData.readOnly;
      delete nodeData.hideToolbar;
      delete nodeData.hasChildren;
      delete nodeData.hiddenCount;
      delete nodeData.isExpanding;
      return sanitizeForFirestore({
        id: node.id,
        type: node.type || 'custom',
        position: node.position,
        ...(typeof node.width === 'number' ? { width: node.width } : {}),
        ...(typeof node.height === 'number' ? { height: node.height } : {}),
        ...(node.style ? { style: node.style } : {}),
        data: nodeData,
      });
    });
    payload.nodes = cleanNodes;
    payload.nodeCount = typeof data.nodeCount === 'number' ? data.nodeCount : cleanNodes.length;
    payload.previewNodes = buildPreviewNodes(data.nodes);
  }
  if (Array.isArray(data.edges)) {
    const cleanEdges = sanitizeForFirestore(data.edges).map((edge) =>
      sanitizeForFirestore({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle ?? null,
        targetHandle: edge.targetHandle ?? null,
        type: edge.type || 'default',
        animated: Boolean(edge.animated),
        zIndex: 0,
        style: edge.style ?? undefined,
        markerEnd: edge.markerEnd ?? undefined,
        label: edge.label ?? undefined,
        labelStyle: edge.labelStyle ?? undefined,
        labelBgStyle: edge.labelBgStyle ?? undefined,
        data: edge.data ?? undefined,
      })
    );
    payload.edges = cleanEdges;
  }
  if (typeof data.coverColor === 'string') {
    payload.coverColor = data.coverColor;
  }
  if (typeof data.canvasBgColor === 'string') {
    payload.canvasBgColor = data.canvasBgColor;
  }
  if (
    data.canvasBgPattern === 'dots' ||
    data.canvasBgPattern === 'lines' ||
    data.canvasBgPattern === 'cross' ||
    data.canvasBgPattern === 'none'
  ) {
    payload.canvasBgPattern = data.canvasBgPattern;
  }

  await updateDoc(doc(db, COLLECTIONS.MINDMAPS, mindmapId), payload);
}

export async function deleteUserMindMap(mindmapId: string): Promise<void> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  await deleteDoc(doc(db, COLLECTIONS.MINDMAPS, mindmapId));
}

export async function deleteUserDocument(
  docId: string,
  storagePath?: string,
  mindmapId?: string
): Promise<void> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  await deleteDoc(doc(db, COLLECTIONS.DOCUMENTS, docId));

  if (mindmapId) {
    try {
      await deleteDoc(doc(db, COLLECTIONS.MINDMAPS, mindmapId));
    } catch (err) {
      console.warn('[Firestore] Failed to delete linked mindmap:', err);
    }
  }

  if (storage && storagePath) {
    try {
      await deleteObject(storageRef(storage, storagePath));
    } catch (err) {
      console.warn('[Storage] Failed to delete file object:', err);
    }
  }
}

export interface ChatHistoryEntry {
  id: string;
  userId: string;
  documentId: string;
  title: string;
  messages: Array<{
    id: string;
    sender: 'user' | 'ai';
    text: string;
    timestamp: string;
    suggestedActions?: string[];
  }>;
}

const GENERAL_CHAT_DOC_KEY = '__general__';

export async function getChatHistoryByDocument(
  uid: string,
  documentId?: string | null
): Promise<ChatHistoryEntry | null> {
  if (!db || !uid) return null;
  const targetDocId = documentId && documentId.trim() ? documentId.trim() : GENERAL_CHAT_DOC_KEY;

  const q = query(
    collection(db, COLLECTIONS.CHAT_HISTORY),
    where('userId', '==', uid),
    where('documentId', '==', targetDocId)
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;

  // Pick the most recently updated record if duplicates exist
  const sorted = [...snapshot.docs].sort(
    (a, b) =>
      getTimestampMillis((b.data() as Record<string, unknown>).updatedAt) -
      getTimestampMillis((a.data() as Record<string, unknown>).updatedAt)
  );
  const docSnap = sorted[0];
  const data = docSnap.data() as Record<string, unknown>;
  const rawMessages = Array.isArray(data.messages) ? data.messages : [];

  return {
    id: docSnap.id,
    userId: typeof data.userId === 'string' ? data.userId : uid,
    documentId: typeof data.documentId === 'string' ? data.documentId : targetDocId,
    title: typeof data.title === 'string' ? data.title : 'AI Study Chat',
    messages: rawMessages
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m, idx) => ({
        id: typeof m.id === 'string' ? m.id : `msg-${idx}`,
        sender: m.sender === 'user' ? 'user' : 'ai',
        text: typeof m.text === 'string' ? m.text : '',
        timestamp: typeof m.timestamp === 'string' ? m.timestamp : '',
        ...(Array.isArray(m.suggestedActions)
          ? { suggestedActions: m.suggestedActions.map((s) => String(s)).filter(Boolean) }
          : {}),
      })),
  };
}

export async function saveChatHistory(
  uid: string,
  documentId: string | null | undefined,
  title: string,
  messages: ChatHistoryEntry['messages'],
  existingChatId?: string | null
): Promise<string> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  const targetDocId = documentId && documentId.trim() ? documentId.trim() : GENERAL_CHAT_DOC_KEY;
  const cleanMessages = sanitizeForFirestore(
    messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text,
      timestamp: m.timestamp,
      ...(m.suggestedActions && m.suggestedActions.length > 0
        ? { suggestedActions: m.suggestedActions }
        : {}),
    }))
  );

  const basePayload = sanitizeForFirestore({
    userId: uid,
    documentId: targetDocId,
    title: title.trim() || 'AI Study Chat',
    messages: cleanMessages,
    updatedAt: serverTimestamp(),
  });

  if (existingChatId) {
    await updateDoc(doc(db, COLLECTIONS.CHAT_HISTORY, existingChatId), basePayload);
    return existingChatId;
  }

  const existing = await getChatHistoryByDocument(uid, targetDocId);
  if (existing?.id) {
    await updateDoc(doc(db, COLLECTIONS.CHAT_HISTORY, existing.id), basePayload);
    return existing.id;
  }

  const newRef = await addDoc(collection(db, COLLECTIONS.CHAT_HISTORY), {
    ...basePayload,
    createdAt: serverTimestamp(),
  });
  return newRef.id;
}

export async function clearChatHistory(chatId: string): Promise<void> {
  if (!db || !chatId) return;
  await deleteDoc(doc(db, COLLECTIONS.CHAT_HISTORY, chatId));
}
