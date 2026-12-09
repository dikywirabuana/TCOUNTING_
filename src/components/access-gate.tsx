import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Clock3, LogOut, RefreshCw, ShieldCheck, Video } from 'lucide-react';
import { signInWithGoogle, signOutFirebase } from '@/lib/firebase';
import { Link, Navigate, useAppRouter } from '@/lib/router';
import {
  OWNER_EMAIL,
  OWNER_WHATSAPP,
  formatCountdown,
  hasAppAccess,
  isOwnerEmail,
  ownerWhatsAppHref,
  type AccountAccess,
  type AccessStatus,
} from '@/lib/vision/access';
import { listAccounts, setAccountStatus } from '@/lib/vision/account-api';
import {
  useAccountAccess,
  useCurrentUserState,
  useTrialRemaining,
  type AppUser,
} from '@/lib/vision/use-access';

type AccessValue = {
  user: AppUser | null;
  access: AccountAccess | null;
  trialLeft: number;
  loadingAccess: boolean;
};

const AccessContext = createContext<AccessValue | null>(null);

export function useAppAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) {
    throw new Error('useAppAccess must be used inside AccessGate');
  }
  return ctx;
}

export function AccessGate({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const trialLeft = useTrialRemaining();
  const { access, loading } = useAccountAccess(user);
  const allowed = hasAppAccess({
    trialLeft,
    access,
    email: user?.primaryEmail,
  });

  const value: AccessValue = {
    user,
    access,
    trialLeft,
    loadingAccess: loading,
  };

  if (trialLeft <= 0 && (isPending || (Boolean(user) && loading))) {
    return <AccessSkeleton />;
  }

  if (!allowed) {
    return <Navigate to="/login" />;
  }

  return (
    <AccessContext.Provider value={value}>{children}</AccessContext.Provider>
  );
}

export function AccessSkeleton() {
  return (
    <main className="app-shell login-shell">
      <section className="auth-panel access-card">
        <span className="access-skeleton-bar" />
        <span className="access-skeleton-bar short" />
        <span className="access-skeleton-bar" />
      </section>
    </main>
  );
}

function BrandMark() {
  return (
    <div className="access-brand">
      <span className="logo">
        <Video size={20} />
      </span>
      <span>
        <strong>D&apos;VISION</strong>
        <small>AI TRAFFIC COUNTER</small>
      </span>
    </div>
  );
}

function AppCopyright() {
  return (
    <p className="access-copy" data-testid="app-copyright">
      © D&apos;wirabuana 2026
    </p>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

function WhatsAppApproval({
  name,
  email,
  intent = 'persetujuan',
}: {
  name?: string | null;
  email?: string | null;
  intent?: string;
}) {
  const message = [
    `Halo, saya minta ${intent} akun D'Vision.`,
    name ? `Nama: ${name}` : null,
    email ? `Email: ${email}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div className="wa-card">
      <strong>WhatsApp untuk {intent}</strong>
      <span className="wa-number" data-testid="wa-number">
        {OWNER_WHATSAPP}
      </span>
      <small>
        Kirim identitas akun ke nomor ini. Pemilik akan mengaktifkan akses
        setelah memeriksa pendaftaran.
      </small>
      <a
        className="wa-cta"
        href={ownerWhatsAppHref(message)}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="wa-approval"
      >
        <WhatsAppIcon />
        Chat WhatsApp {OWNER_WHATSAPP}
      </a>
    </div>
  );
}

export function LoginScreen() {
  const { user, isPending } = useCurrentUserState();
  const trialLeft = useTrialRemaining();
  const { access, loading } = useAccountAccess(user);
  const allowed = hasAppAccess({
    trialLeft,
    access,
    email: user?.primaryEmail,
  });

  if (isPending || (Boolean(user) && loading)) return <AccessSkeleton />;
  if (!user) {
    return (
      <main className="app-shell login-shell">
        <LoginCard trialLeft={trialLeft} />
      </main>
    );
  }
  if (allowed) return <Navigate to="/" />;
  if (access?.status === 'rejected') {
    return <RejectedScreen name={user.displayName} email={user.primaryEmail} />;
  }
  return <WaitingScreen name={user.displayName} email={user.primaryEmail} />;
}

export function LoginCard({ trialLeft = 0 }: { trialLeft?: number }) {
  const { navigate } = useAppRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onGoogle() {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Jendela login Google ditutup sebelum selesai.');
      } else if (msg.includes('popup-blocked')) {
        setError('Popup diblokir browser. Izinkan popup untuk masuk dengan Google.');
      } else {
        setError(msg);
      }
      setBusy(false);
    }
  }

  return (
    <section className="auth-panel access-card">
      <BrandMark />
      <span className="eyebrow">D&apos;VISION ACCESS</span>
      <h2 data-testid="login-title">Masuk ke D&apos;Vision</h2>
      <p className="auth-help">
        Gratis 30 menit tanpa akun. Setelah trial habis, halaman ini terbuka
        otomatis. Masuk menggunakan akun Google untuk validasi akses. Persetujuan
        akun lewat WhatsApp <strong>{OWNER_WHATSAPP}</strong>.
      </p>

      <button
        className="google-login"
        type="button"
        data-testid="google-login"
        disabled={busy}
        onClick={() => void onGoogle()}
      >
        <span className="google-g">G</span>
        {busy ? 'Menghubungkan Google…' : 'Lanjutkan dengan Google'}
      </button>

      {error && <p className="form-error">{error}</p>}

      {trialLeft > 0 && (
        <button
          className="secondary wide"
          type="button"
          onClick={() => navigate('/')}
        >
          Kembali ke pemantauan (Trial {formatCountdown(trialLeft)})
        </button>
      )}

      <div className="license-card">
        <strong>Setelah masuk dengan Google</strong>
        <span>Akun baru menunggu validasi Super Admin ({OWNER_EMAIL})</span>
        <small>
          Hubungi WhatsApp {OWNER_WHATSAPP} atau {OWNER_EMAIL} untuk
          persetujuan akses penuh.
        </small>
      </div>
      <AppCopyright />
    </section>
  );
}

export function WaitingScreen({
  name,
  email,
}: {
  name?: string | null;
  email?: string | null;
}) {
  const { navigate } = useAppRouter();
  async function handleSignOut() {
    await signOutFirebase();
    navigate('/login', { replace: true });
  }

  return (
    <main className="app-shell login-shell">
      <section className="auth-panel access-card">
        <BrandMark />
        <span className="eyebrow">MENUNGGU VALIDASI</span>
        <h2 data-testid="waiting-title">Akun menunggu persetujuan</h2>
        <p className="auth-help">
          Anda sudah masuk dengan Google. Trial 30 menit berakhir, jadi akses penuh
          menunggu persetujuan Super Admin D&apos;Vision.
        </p>
        <div className="license-card">
          <strong>{name || 'Akun terdaftar'}</strong>
          <span>{email || 'Email terhubung'}</span>
          <small>
            Status: pending — halaman ini akan terbuka otomatis setelah disetujui.
          </small>
        </div>
        <WhatsAppApproval name={name} email={email} />
        <button
          className="secondary wide"
          type="button"
          onClick={() => void handleSignOut()}
        >
          Keluar dan ganti akun
        </button>
        <AppCopyright />
      </section>
    </main>
  );
}

export function RejectedScreen({
  name,
  email,
}: {
  name?: string | null;
  email?: string | null;
}) {
  const { navigate } = useAppRouter();
  async function handleSignOut() {
    await signOutFirebase();
    navigate('/login', { replace: true });
  }

  return (
    <main className="app-shell login-shell">
      <section className="auth-panel access-card">
        <BrandMark />
        <span className="eyebrow">AKSES DITOLAK</span>
        <h2>Permintaan akun ditolak</h2>
        <p className="auth-help">
          {name || email || 'Akun ini'} tidak mendapat akses. Hubungi WhatsApp{' '}
          <strong>{OWNER_WHATSAPP}</strong> jika ini sebuah kesalahan.
        </p>
        <WhatsAppApproval name={name} email={email} intent="peninjauan ulang" />
        <button
          className="secondary wide"
          type="button"
          onClick={() => void handleSignOut()}
        >
          Keluar dan ganti akun
        </button>
        <AppCopyright />
      </section>
    </main>
  );
}

export function TrialChip() {
  const { trialLeft, access, user } = useAppAccess();
  const approved =
    access?.status === 'active' ||
    access?.isOwner ||
    isOwnerEmail(user?.primaryEmail);

  if (approved) {
    return (
      <span className="trial-chip active">
        <ShieldCheck size={14} />
        {isOwnerEmail(user?.primaryEmail) || access?.isOwner
          ? 'Super Admin'
          : 'Akun aktif'}
      </span>
    );
  }
  if (trialLeft <= 0) return null;
  return (
    <span className={`trial-chip ${trialLeft < 60_000 ? 'warn' : ''}`}>
      <Clock3 size={14} />
      Trial {formatCountdown(trialLeft)}
    </span>
  );
}

export function AccountPanel() {
  const { user, access } = useAppAccess();
  const { navigate } = useAppRouter();
  const isOwner = Boolean(access?.isOwner || isOwnerEmail(user?.primaryEmail));

  if (!user) {
    return (
      <section className="auth-panel">
        <span className="eyebrow">D&apos;VISION ACCESS</span>
        <h2>Masuk untuk lanjut</h2>
        <p className="auth-help">
          Trial 30 menit berlaku tanpa akun. Setelah habis, halaman masuk
          terbuka otomatis. Persetujuan akun lewat WhatsApp {OWNER_WHATSAPP}.
        </p>
        <Link to="/login" className="primary wide account-login-link">
          Buka halaman masuk Google
        </Link>
      </section>
    );
  }

  async function handleLogout() {
    await signOutFirebase();
    navigate('/login', { replace: true });
  }

  return (
    <section className="auth-panel">
      <span className="eyebrow">
        {isOwner ? 'D’VISION / SUPER ADMIN' : 'AKUN GOOGLE ANDA'}
      </span>
      <h2>{isOwner ? 'Manajemen pengguna' : 'Status akun'}</h2>

      <div className="account-identity flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName}
              className="w-10 h-10 rounded-full object-cover border border-white/15"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-bold">
              {(user.displayName || user.primaryEmail || 'U')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-semibold text-sm truncate text-white">
              {user.displayName}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {user.primaryEmail}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="secondary flex items-center gap-1.5"
          onClick={() => void handleLogout()}
        >
          <LogOut size={14} />
          Keluar
        </button>
      </div>

      <p className="auth-help">
        {isOwner
          ? `Anda login sebagai Super Admin (${OWNER_EMAIL}). Aktifkan atau tolak akun Google baru yang mendaftar.`
          : access?.status === 'active'
            ? 'Akun Google sudah divalidasi Super Admin. Akses penuh aktif.'
            : access?.status === 'rejected'
              ? 'Permintaan akun ditolak.'
              : `Akun menunggu validasi. Hubungi WhatsApp ${OWNER_WHATSAPP} untuk persetujuan.`}
      </p>
      {isOwner && <OwnerQueue />}
    </section>
  );
}

function OwnerQueue() {
  const [rows, setRows] = useState<AccountAccess[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      const next = await listAccounts();
      setRows(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat antrean.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function decide(userId: string, status: AccessStatus) {
    setBusyId(userId);
    setError('');
    try {
      setRows(await setAccountStatus({ data: { userId, status } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status.');
    } finally {
      setBusyId(null);
    }
  }

  const queue = rows.filter((row) => !row.isOwner);

  return (
    <div className="owner-queue">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs text-slate-400">
          Daftar akun terdaftar ({queue.length})
        </span>
        <button
          type="button"
          className="secondary flex items-center gap-1"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <RefreshCw size={12} />
          Segarkan
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {!loading && queue.length === 0 && (
        <p className="auth-empty">Belum ada pendaftaran pengguna lain.</p>
      )}
      {queue.map((row) => (
        <div className="user-row" key={row.userId}>
          <strong>{row.name || row.email}</strong>
          <small>{row.email}</small>
          <span className={`user-status ${row.status}`}>{row.status}</span>
          {row.status !== 'active' && (
            <button
              className="primary"
              type="button"
              disabled={busyId === row.userId}
              onClick={() => void decide(row.userId, 'active')}
            >
              Aktifkan
            </button>
          )}
          {row.status !== 'rejected' && (
            <button
              className="secondary"
              type="button"
              disabled={busyId === row.userId}
              onClick={() => void decide(row.userId, 'rejected')}
            >
              Tolak
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
