export const OWNER_EMAIL = "diqwae@gmail.com";
export const OWNER_WHATSAPP = "087809128841";
export const OWNER_WHATSAPP_E164 = "6287809128841";
export const TRIAL_MS = 30 * 60 * 1000;
export const TRIAL_KEY = "dvision-trial-started";

export type AccessStatus = "pending" | "active" | "rejected";

export type AccountAccess = {
  userId: string;
  email: string;
  name: string;
  status: AccessStatus;
  isOwner: boolean;
  createdAt: string;
};

export function isOwnerEmail(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase() === OWNER_EMAIL;
}

export function ownerWhatsAppHref(text?: string) {
  const base = `https://wa.me/${OWNER_WHATSAPP_E164}`;
  if (!text) return base;
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function readTrialStarted(): number {
  if (typeof window === "undefined") return Date.now();
  try {
    const raw = localStorage.getItem(TRIAL_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const now = Date.now();
    localStorage.setItem(TRIAL_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

export function trialRemainingMs(started = readTrialStarted(), now = Date.now()) {
  return Math.max(0, started + TRIAL_MS - now);
}

export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function hasAppAccess(opts: {
  trialLeft: number;
  access: AccountAccess | null | undefined;
  email?: string | null;
}) {
  if (opts.trialLeft > 0) return true;
  if (isOwnerEmail(opts.email) || opts.access?.isOwner) return true;
  return opts.access?.status === "active";
}
