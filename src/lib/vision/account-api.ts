import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '@/lib/firebase';
import { isOwnerEmail, type AccessStatus, type AccountAccess } from './access';

export interface AccountAccessDoc {
  userId: string;
  email: string;
  name: string;
  photoURL?: string | null;
  status: AccessStatus;
  role: 'user' | 'super_admin';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  decidedAt?: Timestamp | null;
}

function toIso(ts: Timestamp | string | null | undefined): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof ts.toDate === 'function') return ts.toDate().toISOString();
  return new Date().toISOString();
}

export function docToAccountAccess(data: AccountAccessDoc): AccountAccess {
  const isOwner = isOwnerEmail(data.email) || data.role === 'super_admin';
  return {
    userId: data.userId,
    email: data.email,
    name: data.name,
    status: isOwner ? 'active' : data.status,
    isOwner,
    createdAt: toIso(data.createdAt),
  };
}

function sanitizeName(rawName: string | null | undefined, email: string): string {
  const fallback = email.split('@')[0] || 'Pengguna';
  const trimmed = (rawName ?? '').trim();
  return (trimmed || fallback).slice(0, 120);
}

function sanitizePhoto(rawPhoto: string | null | undefined): string | null {
  const trimmed = (rawPhoto ?? '').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 1000);
}

export async function ensureAccount(): Promise<AccountAccess | null> {
  const user = auth.currentUser;
  if (!user) return null;

  const email = (user.email ?? '').trim().toLowerCase();
  if (!email) {
    throw new Error('Akun Google tidak memiliki alamat email yang terverifikasi.');
  }

  const name = sanitizeName(user.displayName, email);
  const photoURL = sanitizePhoto(user.photoURL);
  const isOwner = isOwnerEmail(email);

  // Bootstrap admin marker for Super Admin (diqwae@gmail.com)
  if (isOwner && user.emailVerified) {
    const adminPath = `admins/${user.uid}`;
    try {
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          userId: user.uid,
          email,
          role: 'super_admin',
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, adminPath);
    }
  }

  const accessPath = `accountAccess/${user.uid}`;
  const accessRef = doc(db, 'accountAccess', user.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(accessRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accessPath);
  }

  if (!existingSnap.exists()) {
    const payload: Record<string, unknown> = {
      userId: user.uid,
      email,
      name,
      status: isOwner ? 'active' : 'pending',
      role: isOwner ? 'super_admin' : 'user',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) payload.photoURL = photoURL;
    if (isOwner) payload.decidedAt = serverTimestamp();

    try {
      await setDoc(accessRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, accessPath);
    }

    return {
      userId: user.uid,
      email,
      name,
      status: isOwner ? 'active' : 'pending',
      isOwner,
      createdAt: new Date().toISOString(),
    };
  }

  const existing = existingSnap.data() as AccountAccessDoc;
  const needsOwnerUpgrade =
    isOwner && (existing.status !== 'active' || existing.role !== 'super_admin');
  const needsProfileUpdate =
    existing.name !== name || (existing.photoURL ?? null) !== photoURL;

  if (needsOwnerUpgrade || needsProfileUpdate) {
    const patch: Record<string, unknown> = {
      name,
      updatedAt: serverTimestamp(),
    };
    if (photoURL !== null) patch.photoURL = photoURL;
    if (needsOwnerUpgrade) {
      patch.status = 'active';
      patch.role = 'super_admin';
      patch.decidedAt = serverTimestamp();
    }
    try {
      await updateDoc(accessRef, patch);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, accessPath);
    }
  }

  return docToAccountAccess({
    ...existing,
    name,
    status: isOwner ? 'active' : existing.status,
    role: isOwner ? 'super_admin' : existing.role,
  });
}

export async function listAccounts(): Promise<AccountAccess[]> {
  const user = auth.currentUser;
  if (!user || !isOwnerEmail(user.email)) {
    throw new Error('Hanya Super Admin yang dapat meninjau daftar akun.');
  }

  const path = 'accountAccess';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToAccountAccess(d.data() as AccountAccessDoc));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setAccountStatus({
  data,
}: {
  data: { userId: string; status: AccessStatus };
}): Promise<AccountAccess[]> {
  const user = auth.currentUser;
  if (!user || !isOwnerEmail(user.email)) {
    throw new Error('Hanya Super Admin yang dapat mengubah status akun.');
  }
  if (
    data.status !== 'active' &&
    data.status !== 'rejected' &&
    data.status !== 'pending'
  ) {
    throw new Error('Status tidak valid.');
  }

  const path = `accountAccess/${data.userId}`;
  try {
    await updateDoc(doc(db, 'accountAccess', data.userId), {
      status: data.status,
      decidedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return listAccounts();
}
