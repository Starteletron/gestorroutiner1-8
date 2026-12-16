// Máquina autorizada no login: o navegador guarda um token aleatório e o banco guarda só o hash dele.
export const TRUSTED_DEVICE_DAYS = 365;

export function isDeviceToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export async function deviceHash(token: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function trustedUntil(now: Date = new Date()) {
  return new Date(now.getTime() + TRUSTED_DEVICE_DAYS * 24 * 60 * 60 * 1000);
}

export function isStillTrusted(expiresAt: string | null | undefined, now: Date = new Date()) {
  if (!expiresAt) return false;
  const t = new Date(expiresAt).getTime();
  return Number.isFinite(t) && t > now.getTime();
}
