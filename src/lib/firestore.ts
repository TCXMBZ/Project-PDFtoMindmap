import {
  collection,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  type FieldValue,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';

export const COLLECTIONS = {
  USERS: 'users',
  DOCUMENTS: 'documents',
  MINDMAPS: 'mindmaps',
  CHAT_HISTORY: 'chatHistory',
  STUDY_SESSIONS: 'studySessions',
} as const;

export interface FirestoreUserRecord {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  provider: string;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

export interface FirestoreDocumentRecord {
  id?: string;
  userId: string;
  name: string;
  fileType: 'pdf' | 'docx' | 'txt';
  fileSize: string;
  storagePath?: string;
  status: 'ready' | 'processing' | 'error';
  pageCount: number;
  overview?: string;
  topics?: string[];
  keywords?: string[];
  summary?: string[];
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
}

export interface FirestoreMindMapRecord {
  id?: string;
  userId: string;
  documentId?: string;
  title: string;
  nodes: unknown[];
  edges: unknown[];
  nodeCount: number;
  coverColor?: string;
  createdAt?: Timestamp | FieldValue;
  updatedAt?: Timestamp | FieldValue;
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
