import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  type User,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { auth, isFirebaseConfigured } from './firebase';
import { upsertUserDocument } from './firestore';

function requireAuth() {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('ระบบยังไม่ได้ตั้งค่า Firebase Authentication กรุณาตรวจสอบไฟล์ .env.local');
  }
  return auth;
}

export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
      case 'auth/invalid-email':
        return 'รูปแบบอีเมลไม่ถูกต้อง กรุณากรอกอีเมลให้ถูกต้อง';
      case 'auth/email-already-in-use':
        return 'อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบหรือใช้อีเมลอื่น';
      case 'auth/weak-password':
        return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
      case 'auth/too-many-requests':
        return 'มีการลองเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง';
      case 'auth/user-disabled':
        return 'บัญชีผู้ใช้นี้ถูกระงับการใช้งาน';
      case 'auth/popup-closed-by-user':
        return 'คุณปิดหน้าต่างเลือกบัญชี Google ก่อนเข้าสู่ระบบสำเร็จ';
      case 'auth/cancelled-popup-request':
        return 'คำขอเข้าสู่ระบบถูกยกเลิก กรุณาลองใหม่อีกครั้ง';
      case 'auth/popup-blocked':
        return 'เบราว์เซอร์บล็อกหน้าต่าง Popup กำลังเปลี่ยนไปเข้าสู่ระบบแบบ Redirect...';
      case 'auth/operation-not-allowed':
        return 'วิธีการเข้าสู่ระบบนี้ยังไม่ได้เปิดใช้งานใน Firebase Console';
      case 'auth/network-request-failed':
        return 'ไม่สามารถเชื่อมต่อเครือข่ายได้ กรุณาตรวจสอบอินเทอร์เน็ตของคุณ';
      case 'auth/unauthorized-domain':
        return 'โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Authentication (Authorized Domains)';
      default:
        return `เกิดข้อผิดพลาดในการยืนยันตัวตน (${error.code})`;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่อีกครั้ง';
}

export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  const firebaseAuth = requireAuth();
  await setPersistence(firebaseAuth, browserLocalPersistence);

  const credential = await createUserWithEmailAndPassword(
    firebaseAuth,
    email.trim(),
    password
  );

  const trimmedName = fullName.trim();
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }

  await upsertUserDocument(credential.user, 'password');
  return credential.user;
}

export async function loginWithEmail(
  email: string,
  password: string,
  rememberMe = true
): Promise<User> {
  const firebaseAuth = requireAuth();
  await setPersistence(
    firebaseAuth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  const credential = await signInWithEmailAndPassword(
    firebaseAuth,
    email.trim(),
    password
  );

  await upsertUserDocument(credential.user, 'password');
  return credential.user;
}

export async function signInWithGoogle(): Promise<User | null> {
  const firebaseAuth = requireAuth();
  await setPersistence(firebaseAuth, browserLocalPersistence);

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const credential = await signInWithPopup(firebaseAuth, provider);
    await upsertUserDocument(credential.user, 'google.com');
    return credential.user;
  } catch (error) {
    if (error instanceof FirebaseError && error.code === 'auth/popup-blocked') {
      await signInWithRedirect(firebaseAuth, provider);
      return null;
    }
    throw error;
  }
}

export async function handleGoogleRedirectResult(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return null;
  try {
    const result = await getRedirectResult(auth);
    if (result?.user) {
      await upsertUserDocument(result.user, 'google.com');
      return result.user;
    }
  } catch (error) {
    console.warn('[Auth] Redirect result error:', error);
  }
  return null;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const firebaseAuth = requireAuth();
  await sendPasswordResetEmail(firebaseAuth, email.trim());
}

export async function logoutUser(): Promise<void> {
  const firebaseAuth = requireAuth();
  await signOut(firebaseAuth);
}
