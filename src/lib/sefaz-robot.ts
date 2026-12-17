import { supabase } from "@/integrations/supabase/client";
import type { SefazQueryRequest } from "@/lib/central-rules";

// O código da função sefaz-central não está neste repositório: o nome da ação foi deduzido.
// Só tentamos o próximo nome quando o robô responde que não reconheceu a ação (nada é executado nesse caso).
const ACTIONS = ["query", "consultar", "run"];
const UNKNOWN_ACTION = /a[cç][aã]o|action/i;

export interface SefazRobotAnswer { ok: boolean; message: string }

async function errorText(error: unknown): Promise<{ status?: number; text: string }> {
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.text === "function") {
    const raw = await ctx.text().catch(() => "");
    let text = raw;
    try { const j = JSON.parse(raw); text = j.error?.message ?? j.error ?? j.message ?? j.mensagem ?? raw; } catch { /* texto puro */ }
    return { status: ctx.status, text: typeof text === "string" ? text : JSON.stringify(text) };
  }
  return { text: (error as Error)?.message || "Falha ao falar com o robô." };
}

/** Pede ao robô da SEFAZ uma consulta manual e devolve exatamente o que ele respondeu. */
export async function requestSefazQuery(req: SefazQueryRequest): Promise<SefazRobotAnswer> {
  let last: SefazRobotAnswer = { ok: false, message: "O robô não respondeu." };
  for (const action of ACTIONS) {
    const { data, error } = await supabase.functions.invoke("sefaz-central", { body: { action, ...req } });
    if (!error) {
      const d = (data ?? {}) as Record<string, any>;
      if (d.error) return { ok: false, message: String(d.error?.message ?? d.error) };
      const run = d.run ?? d.data ?? d;
      const message = run.mensagem ?? d.mensagem ?? d.message ?? (run.status ? `Situação: ${run.status}` : "Pedido recebido pelo robô.");
      return { ok: true, message: String(message) };
    }
    const { status, text } = await errorText(error);
    last = { ok: false, message: text };
    if (!(status && [400, 404, 422].includes(status) && UNKNOWN_ACTION.test(text))) break;
  }
  return last;
}
