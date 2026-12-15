import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  FileText,
  Download,
  Trash2,
  Loader2,
  Search,
  AlertCircle,
  Wallet,
  CheckCircle2,
  Clock,
  FileSignature,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { SaasContractDialog } from "./SaasContractDialog";


interface ContractsTabProps {
  companyId: string;
}

const TIPOS = ["CLT", "PJ", "Estágio", "Temporário", "Aprendiz", "Autônomo"];

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

export function ContractsTab({ companyId }: ContractsTabProps) {
  const { openMedia } = useMediaViewer();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [saasOpen, setSaasOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    employee_id: "",
    tipo_contrato: "CLT",
    data_inicio: new Date().toISOString().slice(0, 10),
    data_fim: "",
    valor_mensal: "",
    status: "ativo",
  });

  const { data: contracts = [], isLoading } = useQuery({
    queryKey: ["employee-contracts", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_contracts")
        .select("*, employees(nome, cargo)")
        .eq("company_id", companyId)
        .order("data_inicio", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["contract-employees", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (contracts as any[]).filter((c) => {
      const matchStatus = statusFilter === "all" || c.status === statusFilter;
      const matchTerm =
        !term ||
        c.employees?.nome?.toLowerCase().includes(term) ||
        c.employees?.cargo?.toLowerCase().includes(term) ||
        c.tipo_contrato?.toLowerCase().includes(term);
      return matchStatus && matchTerm;
    });
  }, [contracts, search, statusFilter]);

  const stats = useMemo(() => {
    const list = contracts as any[];
    return {
      total: list.length,
      ativos: list.filter((c) => c.status === "ativo").length,
      pendentes: list.filter((c) => c.status === "pendente").length,
      folha: list
        .filter((c) => c.status === "ativo")
        .reduce((s, c) => s + (Number(c.valor_mensal) || 0), 0),
    };
  }, [contracts]);

  const handleCreate = async () => {
    if (!form.employee_id) return toast.error("Selecione o colaborador");
    if (!form.data_inicio) return toast.error("Informe a data de início");
    setSaving(true);
    try {
      const { error } = await supabase.from("employee_contracts").insert({
        company_id: companyId,
        employee_id: form.employee_id,
        tipo_contrato: form.tipo_contrato,
        data_inicio: form.data_inicio,
        data_fim: form.data_fim || null,
        valor_mensal: form.valor_mensal ? Number(form.valor_mensal) : null,
        status: form.status,
      });
      if (error) throw error;
      toast.success("Contrato criado!");
      setOpen(false);
      setForm({
        employee_id: "",
        tipo_contrato: "CLT",
        data_inicio: new Date().toISOString().slice(0, 10),
        data_fim: "",
        valor_mensal: "",
        status: "ativo",
      });
      queryClient.invalidateQueries({ queryKey: ["employee-contracts", companyId] });
    } catch (e: any) {
      toast.error("Erro ao salvar: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Deseja realmente excluir este contrato?")) return;
    setIsDeleting(id);
    try {
      const { error } = await supabase.from("employee_contracts").delete().eq("id", id);
      if (error) throw error;
      toast.success("Contrato removido!");
      queryClient.invalidateQueries({ queryKey: ["employee-contracts", companyId] });
    } catch (error: any) {
      toast.error("Erro ao excluir: " + error.message);
    } finally {
      setIsDeleting(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const base = "rounded-none border text-[11px] font-medium uppercase tracking-wide px-2 py-0.5";
    switch (status) {
      case "ativo":
        return (
          <span className={cn(base, theme.successBg, theme.successText, theme.successBorder)}>
            Ativo
          </span>
        );
      case "encerrado":
        return (
          <span className={cn(base, theme.mutedBg, theme.textSecondary, theme.border)}>
            Encerrado
          </span>
        );
      case "pendente":
        return (
          <span className={cn(base, theme.warningBg, theme.warningText, theme.warningBorder)}>
            Pendente
          </span>
        );
      default:
        return <Badge variant="outline" className="rounded-none">{status}</Badge>;
    }
  };

  const kpis = [
    { label: "Contratos", value: String(stats.total), icon: FileText },
    { label: "Ativos", value: String(stats.ativos), icon: CheckCircle2 },
    { label: "Pendentes", value: String(stats.pendentes), icon: Clock },
    { label: "Folha mensal", value: money(stats.folha), icon: Wallet },
  ];

  const fieldCn = cn(
    "h-9 rounded-none",
    isDark ? "bg-[#050505] border-white/10 text-white" : "bg-white border-slate-200"
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={cn("flex flex-wrap items-center justify-between gap-3 border-b pb-3", theme.border)}>
        <div>
          <h3 className={cn("text-sm font-semibold uppercase tracking-[0.16em]", theme.textPrimary)}>
            Contratos de Colaboradores
          </h3>
          <p className={cn("text-xs mt-1", theme.textSecondary)}>
            Gere, acompanhe e arquive os contratos da empresa.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSaasOpen(true)}
            className={cn(
              "rounded-none h-9 gap-2",
              isDark ? "border-white/15 text-white hover:bg-white/5" : "border-slate-300"
            )}
          >
            <FileSignature className="h-4 w-4" />
            Contrato SaaS
          </Button>
          <Button
            size="sm"
            onClick={() => setOpen(true)}
            className={cn(
              "rounded-none h-9 gap-2",
              isDark
                ? "bg-white text-black hover:bg-white/90"
                : "bg-slate-900 text-white hover:bg-slate-800"
            )}
          >
            <Plus className="h-4 w-4" />
            Gerar Contrato
          </Button>
        </div>
      </div>


      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-transparent">
        {kpis.map((k) => (
          <div
            key={k.label}
            className={cn("border p-4 flex items-start justify-between", theme.cardClass)}
          >
            <div>
              <p className={cn("text-[10px] uppercase tracking-[0.18em]", theme.textMuted)}>
                {k.label}
              </p>
              <p className={cn("text-xl font-semibold mt-1 tabular-nums", theme.textPrimary)}>
                {k.value}
              </p>
            </div>
            <k.icon className={cn("h-4 w-4", theme.textMuted)} />
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textMuted)} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por colaborador, cargo ou tipo..."
            className={cn(fieldCn, "pl-9")}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className={cn(fieldCn, "w-[170px]")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-none">
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="ativo">Ativos</SelectItem>
            <SelectItem value="pendente">Pendentes</SelectItem>
            <SelectItem value="encerrado">Encerrados</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card className={cn("overflow-hidden shadow-none", theme.cardClass)}>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-10 text-center">
              <Loader2 className={cn("h-5 w-5 animate-spin mx-auto", theme.textMuted)} />
            </div>
          ) : filtered.length === 0 ? (
            <div className={cn("p-12 text-center flex flex-col items-center gap-2", theme.textMuted)}>
              <AlertCircle className="h-7 w-7" />
              <p className="text-sm">Nenhum contrato encontrado.</p>
            </div>
          ) : (
            <Table>
              <TableHeader className={theme.tableHeaderBg}>
                <TableRow className={theme.border}>
                  {["Colaborador", "Tipo", "Início", "Vencimento / Fim", "Valor Mensal", "Status"].map((h) => (
                    <TableHead
                      key={h}
                      className={cn("text-[10px] uppercase tracking-[0.16em]", theme.textSecondary)}
                    >
                      {h}
                    </TableHead>
                  ))}
                  <TableHead className={cn("text-right text-[10px] uppercase tracking-[0.16em]", theme.textSecondary)}>
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((contract: any) => (
                  <TableRow key={contract.id} className={cn(theme.border, theme.tableRowHover)}>
                    <TableCell>
                      <div className={cn("font-medium text-sm", theme.textPrimary)}>
                        {contract.employees?.nome}
                      </div>
                      <div className={cn("text-xs", theme.textMuted)}>{contract.employees?.cargo}</div>
                    </TableCell>
                    <TableCell>
                      <span className={cn("text-xs border px-2 py-0.5 rounded-none", theme.border, theme.textSecondary)}>
                        {contract.tipo_contrato}
                      </span>
                    </TableCell>
                    <TableCell className={cn("text-sm tabular-nums", theme.textSecondary)}>
                      {format(new Date(contract.data_inicio), "dd/MM/yyyy")}
                    </TableCell>
                    <TableCell className={cn("text-sm tabular-nums", theme.textSecondary)}>
                      {contract.data_fim
                        ? format(new Date(contract.data_fim), "dd/MM/yyyy")
                        : "Indeterminado"}
                    </TableCell>
                    <TableCell className={cn("text-sm font-medium tabular-nums", theme.textPrimary)}>
                      {money(Number(contract.valor_mensal) || 0)}
                    </TableCell>
                    <TableCell>{getStatusBadge(contract.status)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {contract.arquivo_url && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn("h-8 w-8 rounded-none", theme.textSecondary)}
                            onClick={() => openMedia(contract.arquivo_url)}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn("h-8 w-8 rounded-none", theme.errorText)}
                          onClick={() => handleDelete(contract.id)}
                          disabled={isDeleting === contract.id}
                        >
                          {isDeleting === contract.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={cn("rounded-none max-w-lg", isDark && "bg-[#050505] border-white/10")}>
          <DialogHeader>
            <DialogTitle className={cn("text-sm uppercase tracking-[0.16em]", theme.textPrimary)}>
              Gerar Contrato
            </DialogTitle>
            <DialogDescription className={theme.textSecondary}>
              Preencha os dados do contrato do colaborador.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Colaborador</Label>
              <Select
                value={form.employee_id}
                onValueChange={(v) => setForm((f) => ({ ...f, employee_id: v }))}
              >
                <SelectTrigger className={fieldCn}>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  {(employees as any[]).map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.nome} {e.cargo ? `— ${e.cargo}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Tipo de contrato</Label>
                <Select
                  value={form.tipo_contrato}
                  onValueChange={(v) => setForm((f) => ({ ...f, tipo_contrato: v }))}
                >
                  <SelectTrigger className={fieldCn}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    {TIPOS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                  <SelectTrigger className={fieldCn}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="pendente">Pendente</SelectItem>
                    <SelectItem value="encerrado">Encerrado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Início</Label>
                <Input
                  type="date"
                  value={form.data_inicio}
                  onChange={(e) => setForm((f) => ({ ...f, data_inicio: e.target.value }))}
                  className={fieldCn}
                />
              </div>
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Fim (opcional)</Label>
                <Input
                  type="date"
                  value={form.data_fim}
                  onChange={(e) => setForm((f) => ({ ...f, data_fim: e.target.value }))}
                  className={fieldCn}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className={cn("text-xs", theme.textSecondary)}>Valor mensal (R$)</Label>
              <Input
                type="number"
                step="0.01"
                value={form.valor_mensal}
                onChange={(e) => setForm((f) => ({ ...f, valor_mensal: e.target.value }))}
                className={fieldCn}
                placeholder="0,00"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" className="rounded-none" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreate}
              disabled={saving}
              className={cn(
                "rounded-none gap-2",
                isDark ? "bg-white text-black hover:bg-white/90" : "bg-slate-900 text-white hover:bg-slate-800"
              )}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Salvar contrato
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SaasContractDialog open={saasOpen} onOpenChange={setSaasOpen} />
    </div>

  );
}
