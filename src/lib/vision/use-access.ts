import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  onAuthStateChanged,
  type FirebaseUser,
} from '@/lib/firebase';
import {
  docToAccountAccess,
  ensureAccount,
  type AccountAccessDoc,
} from '@/lib/vision/account-api';
import {
  TRIAL_MS,
  trialRemainingMs,
  type AccountAccess,
} from '@/lib/vision/access';

export interface AppUser {
  id: string;
  primaryEmail: string;
  displayName: string;
  photoURL: string | null;
}

function mapFirebaseUser(user: FirebaseUser | null): AppUser | null {
  if (!user) return null;
  const email = (user.email ?? '').trim().toLowerCase();
  return {
    id: user.uid,
    primaryEmail: email,
    displayName: user.displayName || email.split('@')[0] || 'Pengguna',
    photoURL: user.photoURL,
  };
}

export function useCurrentUserState() {
  const [user, setUser] = useState<AppUser | null>(() =>
    mapFirebaseUser(auth.currentUser),
  );
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(mapFirebaseUser(fbUser));
      setAuthReady(true);
    });
    return unsub;
  }, []);

  return {
    user,
    authReady,
    isPending: !authReady,
  };
}

export function useTrialRemaining() {
  const [left, setLeft] = useState(TRIAL_MS);
  useEffect(() => {
    const tick = () => setLeft(trialRemainingMs());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return left;
}

export function useAccountAccess(user: AppUser | null) {
  const [access, setAccess] = useState<AccountAccess | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const uid = user?.id ?? null;

  useEffect(() => {
    if (!uid) {
      setAccess(null);
      setLoadedId(null);
      return;
    }

    let cancelled = false;
    void ensureAccount()
      .then((row) => {
        if (cancelled) return;
        if (row) setAccess(row);
        setLoadedId(uid);
      })
      .catch((err) => {
        console.error('Failed to ensure account:', err);
        if (cancelled) return;
        setLoadedId(uid);
      });

    const docPath = `accountAccess/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'accountAccess', uid),
      (snap) => {
        if (cancelled || !snap.exists()) return;
        setAccess(docToAccountAccess(snap.data() as AccountAccessDoc));
        setLoadedId(uid);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, docPath);
      },
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [uid]);

  const loading = Boolean(uid) && loadedId !== uid;
  return { access, loading };
}
