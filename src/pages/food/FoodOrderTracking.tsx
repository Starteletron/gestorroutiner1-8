import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2, ChefHat, PackageCheck, Bike, Home, ShoppingBag, Upload, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const STATUS_ORDER = ["recebido", "em_preparo", "pronto", "saiu_entrega", "concluido"] as const;
const STATUS_LABEL: Record<string, string> = {
  recebido: "Pedido recebido",
  em_preparo: "Em preparo",
  pronto: "Pronto",
  saiu_entrega: "Saiu para entrega",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
const STATUS_ICON: Record<string, any> = {
  recebido: ShoppingBag, em_preparo: ChefHat, pronto: PackageCheck,
  saiu_entrega: Bike, concluido: Home,
};

const money = (n: number) => `R$ ${Number(n || 0).toFixed(2).replace(".", ",")}`;

export default function FoodOrderTracking() {
  const { slug, id } = useParams<{ slug: string; id: string }>();
  const [status, setStatus] = useState<string>("recebido");

  const { data: order } = useQuery({
    queryKey: ["food-order", id],
    queryFn: async () => {
      const { data } = await supabase.from("food_orders").select("*").eq("id", id!).maybeSingle();
      return data;
    },
    enabled: !!id,
  });

  const { data: store } = useQuery({
    queryKey: ["food-store-track", order?.store_id],
    queryFn: async () => {
      const { data: s } = await supabase.from("food_stores").select("nome, cor_primaria, logo_url, company_id").eq("id", order!.store_id).maybeSingle();
      let telefone: string | null = null;
      if (s?.company_id) {
        const { data: c } = await supabase.from("companies").select("telefone").eq("id", s.company_id).maybeSingle();
        telefone = (c?.telefone as any) || null;
      }
      return { ...(s || {}), telefone };
    },
    enabled: !!order?.store_id,
  });

  const { data: items } = useQuery({
    queryKey: ["food-order-items", id],
    queryFn: async () => {
      const { data } = await supabase.from("food_order_items").select("*").eq("order_id", id!);
      return data ?? [];
    },
    enabled: !!id,
  });

  useEffect(() => { if (order?.status) setStatus(order.status); }, [order?.status]);

  useEffect(() => {
    if (!id) return;
    const ch = supabase.channel(`food_order_${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "food_orders", filter: `id=eq.${id}` },
        (payload: any) => setStatus(payload.new.status))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  if (!order) return <div className="min-h-screen grid place-items-center text-neutral-500">Pedido não encontrado.</div>;

  const primary = store?.cor_primaria || "#EA1D2C";
  const currentIdx = STATUS_ORDER.indexOf(status as any);

  return (
    <div className="min-h-screen bg-neutral-50 pb-10">
      <div className="max-w-2xl mx-auto p-4">
        <div className="text-center py-6">
          <div className="mx-auto h-14 w-14 rounded-full grid place-items-center mb-2"
            style={{ background: primary + "22", color: primary }}>
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <p className="text-sm text-neutral-500">Pedido</p>
          <h1 className="text-2xl font-bold">#{String(order.numero).padStart(4, "0")}</h1>
          <p className="text-sm text-neutral-600 mt-1">{store?.nome}</p>
        </div>

        <div className="bg-white rounded-xl border p-4">
          <p className="font-semibold mb-3">Status</p>
          {status === "cancelado" ? (
            <p className="text-red-600 font-semibold">Pedido cancelado</p>
          ) : (
            <ol className="space-y-3">
              {STATUS_ORDER.map((s, idx) => {
                const Icon = STATUS_ICON[s];
                const done = idx <= currentIdx;
                const active = idx === currentIdx;
                if (order.modo === "retirada" && s === "saiu_entrega") return null;
                if (order.modo === "retirada" && s === "pronto") {
                  // rename to "Pronto para retirar"
                }
                return (
                  <li key={s} className="flex items-center gap-3">
                    <div className={cn("h-9 w-9 rounded-full grid place-items-center border-2",
                      done ? "text-white" : "bg-white text-neutral-400 border-neutral-200")}
                      style={done ? { background: primary, borderColor: primary } : {}}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <p className={cn("text-sm", active ? "font-bold" : done ? "font-medium" : "text-neutral-500")}>
                        {order.modo === "retirada" && s === "pronto" ? "Pronto para retirar" : STATUS_LABEL[s]}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="bg-white rounded-xl border p-4 mt-4">
          <p className="font-semibold mb-2">Itens</p>
          <div className="divide-y text-sm">
            {items?.map((i: any) => (
              <div key={i.id} className="py-2">
                <div className="flex justify-between">
                  <span>{i.qtd}x {i.nome_snapshot}</span>
                  <span className="font-medium">{money(i.qtd * i.preco_unit)}</span>
                </div>
                {(i.addons as any[])?.map?.((a, k) => (
                  <p key={k} className="text-xs text-neutral-500">+ {a.nome}</p>
                ))}
                {i.observacoes && <p className="text-xs italic text-neutral-500">"{i.observacoes}"</p>}
              </div>
            ))}
          </div>
          <div className="border-t mt-2 pt-2 space-y-1 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
            <div className="flex justify-between"><span>Entrega</span><span>{order.modo === "retirada" ? "—" : money(order.taxa_entrega)}</span></div>
            <div className="flex justify-between font-bold text-base"><span>Total</span><span>{money(order.total)}</span></div>
          </div>
        </div>

        {order.pagamento === "pix" && (
          <ComprovanteBlock order={order} primary={primary} />
        )}

        {store?.telefone && order.status !== "cancelado" && (
          <button
            type="button"
            onClick={() => {
              const tel = String(store.telefone).replace(/\D/g, "");
              const end: any = order.endereco || {};
              const endStr = order.modo === "retirada"
                ? "Retirada no local"
                : [end.rua, end.numero, end.bairro, end.cidade, end.uf].filter(Boolean).join(", ");
              const itens = (items || []).map((i: any) =>
                `• ${i.qtd}x ${i.nome_snapshot} — ${money(i.qtd * i.preco_unit)}`
              ).join("\n");
              const msg =
                `Olá! Tenho uma dúvida sobre o meu pedido em *${store?.nome || ""}*.\n\n` +
                `🧾 Pedido *#${String(order.numero).padStart(4, "0")}*\n` +
                `👤 ${order.cliente_nome}\n\n` +
                `${itens}\n\n` +
                `💰 Total: *${money(order.total)}*\n` +
                `💳 Pagamento: ${order.pagamento}\n` +
                `${order.modo === "retirada" ? "📦 " : "🚚 "}${endStr}`;
              window.open(`https://wa.me/55${tel}?text=${encodeURIComponent(msg)}`, "_blank");
            }}
            className="mt-4 w-full h-11 rounded-xl inline-flex items-center justify-center gap-2 text-white font-medium"
            style={{ background: "#25D366" }}
          >
            <MessageCircle className="h-4 w-4" />
            Falar no WhatsApp
          </button>
        )}

        <Link to={`/food/${slug}`} className="block text-center mt-4 text-sm underline" style={{ color: primary }}>
          Voltar ao cardápio
        </Link>
      </div>
    </div>
  );
}

function ComprovanteBlock({ order, primary }: { order: any; primary: string }) {
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error("Arquivo muito grande (máx 10MB)");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${order.id}/${Date.now()}.${ext}`;
      const up = await supabase.storage.from("food-comprovantes").upload(path, file, { upsert: true, contentType: file.type });
      if (up.error) throw up.error;
      const { data: pub } = supabase.storage.from("food-comprovantes").getPublicUrl(path);
      const { data, error } = await supabase.functions.invoke("food-add-proof", {
        body: { order_id: order.id, comprovante_url: pub.publicUrl },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error?.message);
      toast.success("Comprovante enviado!");
      qc.invalidateQueries({ queryKey: ["food-order", order.id] });
    } catch (e: any) {
      toast.error(e.message || "Falha ao enviar");
    } finally { setUploading(false); }
  };

  return (
    <div className="bg-white rounded-xl border p-4 mt-4">
      <p className="font-semibold mb-1">Comprovante do PIX</p>
      <p className="text-xs text-neutral-500 mb-3">
        Envie a foto/PDF do comprovante para agilizar a confirmação do pagamento.
      </p>
      {order.comprovante_url ? (
        <a href={order.comprovante_url} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium underline" style={{ color: primary }}>
          <CheckCircle2 className="h-4 w-4" /> Comprovante enviado — ver arquivo
        </a>
      ) : (
        <label className="block">
          <input type="file" accept="image/*,application/pdf" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
          <Button asChild disabled={uploading} className="w-full h-11" style={{ background: primary }}>
            <span className="cursor-pointer inline-flex items-center justify-center gap-2">
              <Upload className="h-4 w-4" />
              {uploading ? "Enviando…" : "Enviar comprovante"}
            </span>
          </Button>
        </label>
      )}
    </div>
  );
}
