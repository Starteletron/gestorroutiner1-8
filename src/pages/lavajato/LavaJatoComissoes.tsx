import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useLavaJatoOrders } from "@/hooks/useLavaJato";
import { useLavaJatoWashers } from "@/hooks/useLavaJatoOperations";
import { commissionByEmployee } from "@/lib/lavajato-rules";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { z } from "zod";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const brl = (n: number) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const schema = z.object({ employeeId: z.string().uuid(), month: z.string().regex(/^\d{4}-\d{2}$/), percent: z.coerce.number().min(0).max(100), washing: z.coerce.number().min(0).max(100), addon: z.coerce.number().min(0).max(100), note: z.string().max(1000) });

export default function LavaJatoComissoes({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const month = params.get("lj_month") || new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  const { data: orders = [], isLoading, isError } = useLavaJatoOrders(companyId);
  const { data: washers = [] } = useLavaJatoWashers(companyId);
  const { roles, user, isAdmin, isSuperAdmin } = useAuth();
  const { data: member } = useQuery({
    queryKey: ["lavajato-commission-permission", companyId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("company_members").select("role_cliente, modulos_escrita")
        .eq("company_id", companyId).eq("user_id", user!.id).eq("status", "ativo").maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const canManage = isAdmin || isSuperAdmin || roles.includes("dp") ||
    ["cliente_admin", "cliente_rh"].includes(member?.role_cliente || "") ||
    (member?.modulos_escrita || []).some((m) => m === "rh_lista" || m === "funcionarios");
  const { data: rates = [], isError: ratesError } = useQuery({
    queryKey: ["lavajato-commission-rates", companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("employee_commission_rates").select("*").eq("company_id", companyId).order("vigente_desde", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
  const rows = useMemo(() => commissionByEmployee(orders.filter((o) => ["aguardando_retirada", "finalizada"].includes(o.status) && o.fim_at && new Date(o.fim_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7) === month)), [orders, month]);
  const total = rows.reduce((sum, r) => sum + r.total, 0);
  const [editing, setEditing] = useState(false);
  const [rateId, setRateId] = useState<string | null>(null);
  const [form, setForm] = useState({ employeeId: "", month, percent: "0", washing: "0", addon: "0", note: "" });
  const save = useMutation({
    mutationFn: async () => {
      const p = schema.safeParse(form);
      if (!p.success) throw new Error("Selecione o funcionário, o mês e percentuais de 0 a 100.");
      const { error } = await supabase.rpc("save_employee_commission_types", { p_employee_id: p.data.employeeId, p_vigente_desde: `${p.data.month}-01`, p_percent: p.data.percent, p_washing_percent: p.data.washing, p_addon_percent: p.data.addon, p_observacao: p.data.note || null, p_rate_id: rateId });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["lavajato-commission-rates", companyId] }); qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] }); setEditing(false); toast.success("Vigência salva. As comissões foram recalculadas pelo sistema."); },
    onError: (e: any) => toast.error(e?.message || "Não foi possível salvar a vigência"),
  });
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-bold">Comissões dos lavadores</h1><p className="mt-1 text-sm text-muted-foreground">Valores calculados pelo sistema na conclusão de cada lavagem.</p></div><div><Label htmlFor="commission-month">Mês da conclusão</Label><Input id="commission-month" type="month" value={month} onChange={(e) => setParams((p) => { if (e.target.value) p.set("lj_month", e.target.value); return p; })} /></div></div>
    <Card><CardContent className="flex items-center justify-between p-4"><span className="text-sm text-muted-foreground">Total de comissões do mês</span><strong className="text-2xl text-primary">{brl(total)}</strong></CardContent></Card>
    {isLoading && <p className="text-sm text-muted-foreground">Carregando comissões...</p>}{isError && <p className="text-sm text-destructive">Não foi possível carregar as lavagens.</p>}
    <Card><CardContent className="overflow-x-auto p-0"><Table><TableHeader><TableRow><TableHead>Lavador</TableHead><TableHead className="text-right">Lavagens</TableHead><TableHead className="text-right">Comissão das lavagens</TableHead><TableHead className="text-right">Comissão dos adicionais</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader><TableBody>{rows.map((r) => <TableRow key={r.employeeId}><TableCell className="font-medium">{r.nome}</TableCell><TableCell className="text-right">{r.lavagens}</TableCell><TableCell className="text-right">{brl(r.comissaoLavagens)}</TableCell><TableCell className="text-right">{brl(r.comissaoAdicionais)}</TableCell><TableCell className="text-right font-semibold">{brl(r.total)}</TableCell></TableRow>)}{!isLoading && !rows.length && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Nenhuma comissão neste mês.</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    <Card><CardHeader className="flex flex-row items-center justify-between gap-2"><CardTitle className="text-base">Vigências dos percentuais</CardTitle>{canManage && <Button size="sm" onClick={() => { setRateId(null); setForm({ employeeId: "", month, percent: "0", washing: "0", addon: "0", note: "" }); setEditing(true); }}><Plus className="mr-1 h-4 w-4" />Nova vigência</Button>}</CardHeader><CardContent className="space-y-3">
      <p className="text-xs text-muted-foreground">Alterar uma vigência recalcula as comissões das lavagens daquele período. A alteração só é permitida a quem pode gerenciar funcionários.</p>
      {ratesError && <p className="text-xs text-destructive">Sua conta não conseguiu consultar as vigências.</p>}{!rates.length && !ratesError && <p className="text-sm text-muted-foreground">Sem vigências cadastradas. O percentual do cadastro do funcionário é usado como base.</p>}
      {rates.map((r) => <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div><p className="font-semibold">{washers.find((w) => w.id === r.employee_id)?.nome || rows.find((w) => w.employeeId === r.employee_id)?.nome || "Funcionário não disponível"}</p><p className="text-xs text-muted-foreground">Desde {r.vigente_desde.slice(0, 7)} · Geral {r.percent}% · Lavagens {r.washing_percent ?? r.percent}% · Adicionais {r.addon_percent ?? r.percent}%</p>{r.observacao && <p className="mt-1 text-xs text-muted-foreground">{r.observacao}</p>}</div>{canManage && <Button variant="ghost" size="icon" aria-label="Editar vigência" onClick={() => { setRateId(r.id); setForm({ employeeId: r.employee_id, month: r.vigente_desde.slice(0, 7), percent: String(r.percent), washing: String(r.washing_percent ?? r.percent), addon: String(r.addon_percent ?? r.percent), note: r.observacao || "" }); setEditing(true); }}><Pencil className="h-4 w-4" /></Button>}</div>)}
    </CardContent></Card>
    <Dialog open={editing} onOpenChange={setEditing}><DialogContent><DialogHeader><DialogTitle>{rateId ? "Editar vigência de comissão" : "Nova vigência de comissão"}</DialogTitle><DialogDescription>Os percentuais passam a valer a partir do primeiro dia do mês escolhido e recalculam as lavagens do período.</DialogDescription></DialogHeader>
      <div className="space-y-2"><Label htmlFor="rate-employee">Funcionário</Label><Select value={form.employeeId} onValueChange={(v) => setForm((f) => ({ ...f, employeeId: v }))} disabled={!!rateId}><SelectTrigger id="rate-employee"><SelectValue placeholder="Selecione o lavador" /></SelectTrigger><SelectContent>{washers.map((w) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="rate-month">Mês de início</Label><Input id="rate-month" type="month" value={form.month} onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))} /></div>
      <div className="grid grid-cols-3 gap-2">{([['percent', 'Geral (%)'], ['washing', 'Lavagens (%)'], ['addon', 'Adicionais (%)']] as const).map(([key, label]) => <div key={key}><Label htmlFor={`rate-${key}`}>{label}</Label><Input id={`rate-${key}`} type="number" min="0" max="100" step="0.01" value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} /></div>)}</div>
      <div><Label htmlFor="rate-note">Observação</Label><Input id="rate-note" maxLength={1000} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></div><Button disabled={save.isPending || !form.employeeId} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar e recalcular comissões</Button>
    </DialogContent></Dialog>
  </div>;
}
