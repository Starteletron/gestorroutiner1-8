// Token desta máquina para o login sem código. Fica só neste navegador; o servidor guarda apenas o hash.
const KEY = "gr-trusted-device";

export function getDeviceToken(): string | null {
  try {
    const value = localStorage.getItem(KEY);
    return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function ensureDeviceToken(): string | null {
  const current = getDeviceToken();
  if (current) return current;
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY, token);
    return token;
  } catch {
    return null;
  }
}
