/**
 * Detecta se a aplicação está rodando no app desktop (Electron) em modo PDV.
 * No desktop só existem as telas de Login e PDV.
 * `?desktop=1` permite testar o mesmo modo no navegador.
 */
export function isDesktopPdv(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as any;
  if (w.__DESKTOP_PDV__ === true) return true;
  if (w.desktop?.isDesktop === true) return true;
  try {
    return new URLSearchParams(window.location.search).get("desktop") === "1";
  } catch {
    return false;
  }
}
