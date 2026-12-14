import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { GiftCardPublic, RedemptionRecord, UserProfile } from '../../shared/types';

// Configured using the user's Firebase web project (gigbounty---answer),
// with optional VITE_FIREBASE_* environment overrides.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBqLEcUiLjd54tu15O_OMPRUaRQaaP0428',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'gigbounty---answer.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'gigbounty---answer',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'gigbounty---answer.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '368747884488',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:368747884488:web:371f38272ec2596205dafd',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-9B7V2BXKZN',
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let firestoreInstance: Firestore | null = null;
export function getDb(): Firestore {
  if (!firestoreInstance) {
    firestoreInstance = getFirestore(app);
  }
  return firestoreInstance;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity validation (only runs once authenticated so unauthenticated visitors never trigger premature 400s)
let connectionTested = false;
export async function testFirestoreConnection(): Promise<boolean> {
  if (!auth.currentUser) return false;
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(getDb(), 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore appears offline or not yet initialized in the Firebase console.');
    }
    return false;
  }
}

// Non-blocking Firestore mirrors for non-secret metadata (raw PINs & plaintext codes NEVER written)
export async function mirrorUserProfileToFirestore(profile: UserProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) return;
  try {
    await setDoc(
      doc(getDb(), 'users', profile.uid),
      {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName,
        pinSetupCompleted: profile.pinSetupCompleted,
        role: profile.role,
        createdAt: profile.createdAt,
      },
      { merge: true },
    );
  } catch (error) {
    // Log structured context without blocking the server-verified vault flow
    const info = buildFirestoreErrorInfo(error, OperationType.WRITE, `users/${profile.uid}`);
    console.info('Firestore profile sync skipped:', info.error);
  }
}

export async function mirrorEncryptedGiftCardToFirestore(
  card: GiftCardPublic,
  encryptedCode: string,
): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await setDoc(
      doc(getDb(), 'giftCards', card.giftCardId),
      {
        giftCardId: card.giftCardId,
        brand: card.brand,
        country: card.country,
        currency: card.currency,
        amount: card.amount,
        encryptedCode,
        assignedUserId: card.assignedUserId || '',
        assignedUserEmail: card.assignedUserEmail,
        status: card.status,
        assignedAt: card.assignedAt,
        expiryDate: card.expiryDate || '',
      },
      { merge: true },
    );
  } catch (error) {
    const info = buildFirestoreErrorInfo(error, OperationType.WRITE, `giftCards/${card.giftCardId}`);
    console.info('Firestore gift card sync skipped:', info.error);
  }
}

export async function mirrorRedemptionToFirestore(record: RedemptionRecord): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await setDoc(doc(getDb(), 'redemptionHistory', record.redemptionId), record, { merge: true });
  } catch (error) {
    const info = buildFirestoreErrorInfo(
      error,
      OperationType.CREATE,
      `redemptionHistory/${record.redemptionId}`,
    );
    console.info('Firestore redemption sync skipped:', info.error);
  }
}
