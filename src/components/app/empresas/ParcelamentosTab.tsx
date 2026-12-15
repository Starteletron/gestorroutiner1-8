import { realignInstallmentPayments } from "@/lib/installment-status";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Pencil, Trash2, Loader2, Landmark, Building2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface ParcelamentosTabProps {
  companyId: string;
}

interface Installment {
  id: string;
  tipo: string;
  orgao: string;
  numero_processo: string | null;
  descricao: string;
  valor_total: number;
  valor_parcela: number;
  total_parcelas: number;
  parcelas_pagas: number;
  dia_vencimento: number;
  data_inicio: string;
  data_fim: string | null;
  status: string;
  observacao: string | null;
}

const TIPO_OPTIONS = [
  { value: "federal", label: "Federal", icon: Landmark },
  { value: "estadual", label: "Estadual", icon: Building2 },
  { value: "municipal", label: "Municipal", icon: MapPin },
];

const ORGAO_OPTIONS: Record<string, { orgao: string; debitos: string[] }[]> = {
  federal: [
    { orgao: "Receita Federal", debitos: ["Simples Nacional", "IRPJ", "CSLL", "PIS", "COFINS", "IPI", "Outros Débitos"] },
    { orgao: "PGFN", debitos: ["Simplificado", "Ordinário", "Especial", "Transação Tributária", "Débitos Previdenciários", "Débitos do Simples Nacional", "Outros Débitos"] },
    { orgao: "INSS", debitos: ["Contribuições Previdenciárias", "Débitos Patronais", "Outros Débitos"] },
  ],
  estadual: [
    { orgao: "SEFAZ", debitos: ["ICMS", "ICMS-ST", "Multa de Ofício", "Outros Débitos"] },
    { orgao: "PGE", debitos: ["Auto de Infração", "TVI", "Multas", "Dívida Ativa", "Outros Débitos"] },
  ],
  municipal: [
    { orgao: "Prefeitura", debitos: ["Alvará", "IPTU", "Taxa de Lixo", "Contribuição de Melhoria", "Outros Débitos"] },
    { orgao: "Secretaria de Fazenda", debitos: ["ISS", "ITBI", "Multas", "Dívida Ativa", "Outros Débitos"] },
  ],
};

export const ParcelamentosTab = ({ companyId }: ParcelamentosTabProps) => {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editingInstallment, setEditingInstallment] = useState<Installment | null>(null);
  const [formData, setFormData] = useState({
    tipo: "federal",
    orgao: "",
    numero_processo: "",
    descricao: "",
    valor_total: "",
    valor_parcela: "",
    total_parcelas: "",
    parcelas_pagas: "0",
    dia_vencimento: "",
    data_inicio: "",
    observacao: "",
  });

  const { data: installments, isLoading } = useQuery({
    queryKey: ["company-installments", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Installment[];
    },
    enabled: !!companyId,
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const payload = {
        company_id: companyId,
        tipo: data.tipo,
        orgao: data.orgao,
        numero_processo: data.numero_processo || null,
        descricao: data.descricao,
        valor_total: parseFloat(data.valor_total),
        valor_parcela: parseFloat(data.valor_parcela),
        total_parcelas: parseInt(data.total_parcelas),
        parcelas_pagas: parseInt(data.parcelas_pagas),
        dia_vencimento: parseInt(data.dia_vencimento),
        data_inicio: data.data_inicio,
        observacao: data.observacao || null,
      };

      if (editingInstallment) {
        const { error } = await supabase
          .from("company_installments")
          .update(payload)
          .eq("id", editingInstallment.id);
        if (error) throw error;
        if (payload.data_inicio) {
          await realignInstallmentPayments(
            supabase,
            editingInstallment.id,
            payload.data_inicio,
            payload.total_parcelas,
          );
        }
      } else {
        const { error } = await supabase
          .from("company_installments")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-installments", companyId] });
      setShowDialog(false);
      resetForm();
      toast.success(editingInstallment ? "Parcelamento atualizado!" : "Parcelamento cadastrado!");
    },
    onError: () => {
      toast.error("Erro ao salvar parcelamento");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("company_installments")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-installments", companyId] });
      toast.success("Parcelamento removido!");
    },
    onError: () => {
      toast.error("Erro ao remover parcelamento");
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("company_installments")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-installments", companyId] });
      toast.success("Status atualizado!");
    },
    onError: () => {
      toast.error("Erro ao atualizar status");
    },
  });

  const resetForm = () => {
    setFormData({
      tipo: "federal",
      orgao: "",
      numero_processo: "",
      descricao: "",
      valor_total: "",
      valor_parcela: "",
      total_parcelas: "",
      parcelas_pagas: "0",
      dia_vencimento: "",
      data_inicio: "",
      observacao: "",
    });
    setEditingInstallment(null);
  };

  const handleEdit = (installment: Installment) => {
    setEditingInstallment(installment);
    setFormData({
      tipo: installment.tipo,
      orgao: installment.orgao,
      numero_processo: installment.numero_processo || "",
      descricao: installment.descricao,
      valor_total: installment.valor_total.toString(),
      valor_parcela: installment.valor_parcela.toString(),
      total_parcelas: installment.total_parcelas.toString(),
      parcelas_pagas: installment.parcelas_pagas.toString(),
      dia_vencimento: installment.dia_vencimento.toString(),
      data_inicio: installment.data_inicio,
      observacao: installment.observacao || "",
    });
    setShowDialog(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(formData);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ativo":
        return <Badge variant="default">Ativo</Badge>;
      case "quitado":
        return <Badge variant="secondary" className="bg-green-600 text-white">Quitado</Badge>;
      case "cancelado":
        return <Badge variant="destructive">Cancelado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTipoIcon = (tipo: string) => {
    const option = TIPO_OPTIONS.find(t => t.value === tipo);
    if (!option) return null;
    const Icon = option.icon;
    return <Icon className="h-4 w-4" />;
  };

  const calculateProgress = (pagas: number, total: number) => {
    return Math.round((pagas / total) * 100);
  };

  // Summary cards
  const activeInstallments = installments?.filter(i => i.status === "ativo") || [];
  const totalRemaining = activeInstallments.reduce(
    (sum, i) => sum + (i.total_parcelas - i.parcelas_pagas) * i.valor_parcela,
    0
  );
  const monthlyPayment = activeInstallments.reduce((sum, i) => sum + i.valor_parcela, 0);

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{activeInstallments.length}</div>
            <p className="text-sm text-muted-foreground">Parcelamentos ativos</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{formatCurrency(monthlyPayment)}</div>
            <p className="text-sm text-muted-foreground">Valor mensal total</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{formatCurrency(totalRemaining)}</div>
            <p className="text-sm text-muted-foreground">Saldo devedor total</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Parcelamentos</CardTitle>
          <Button
            className="btn-gold"
            onClick={() => {
              resetForm();
              setShowDialog(true);
            }}
          >
            <Plus className="h-4 w-4 mr-2" />
            Adicionar Parcelamento
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : installments && installments.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Órgão</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Parcelas</TableHead>
                  <TableHead>Valor Parcela</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {installments.map((installment) => (
                  <TableRow key={installment.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getTipoIcon(installment.tipo)}
                        <span className="capitalize">{installment.tipo}</span>
                      </div>
                    </TableCell>
                    <TableCell>{installment.orgao}</TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{installment.descricao}</div>
                        {installment.numero_processo && (
                          <div className="text-xs text-muted-foreground">
                            Processo: {installment.numero_processo}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span>
                          {installment.parcelas_pagas}/{installment.total_parcelas}
                        </span>
                        <div className="w-16 h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{
                              width: `${calculateProgress(
                                installment.parcelas_pagas,
                                installment.total_parcelas
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{formatCurrency(installment.valor_parcela)}</TableCell>
                    <TableCell>Dia {installment.dia_vencimento}</TableCell>
                    <TableCell>{getStatusBadge(installment.status)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {installment.status === "ativo" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              updateStatusMutation.mutate({
                                id: installment.id,
                                status: "quitado",
                              })
                            }
                          >
                            Quitar
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(installment)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (confirm("Tem certeza que deseja remover este parcelamento?")) {
                              deleteMutation.mutate(installment.id);
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              Nenhum parcelamento cadastrado.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Form Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingInstallment ? "Editar Parcelamento" : "Novo Parcelamento"}
            </DialogTitle>
            <DialogDescription>
              Cadastre os dados do parcelamento tributário
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select
                  value={formData.tipo}
                  onValueChange={(value) =>
                    setFormData({ ...formData, tipo: value, orgao: "" })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPO_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Órgão</Label>
                <Select
                  value={formData.orgao}
                  onValueChange={(value) => setFormData({ ...formData, orgao: value, descricao: "" })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o órgão" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORGAO_OPTIONS[formData.tipo]?.map((item) => (
                      <SelectItem key={item.orgao} value={item.orgao}>
                        {item.orgao}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo de Débito</Label>
                <Select
                  value={formData.descricao}
                  onValueChange={(value) => setFormData({ ...formData, descricao: value })}
                  disabled={!formData.orgao}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o tipo de débito" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORGAO_OPTIONS[formData.tipo]
                      ?.find((item) => item.orgao === formData.orgao)
                      ?.debitos.map((debito) => (
                        <SelectItem key={debito} value={debito}>
                          {debito}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Nº do Processo (opcional)</Label>
                <Input
                  value={formData.numero_processo}
                  onChange={(e) =>
                    setFormData({ ...formData, numero_processo: e.target.value })
                  }
                  placeholder="Ex: 12345678901234567"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Descrição Adicional (opcional)</Label>
              <Textarea
                value={formData.observacao}
                onChange={(e) =>
                  setFormData({ ...formData, observacao: e.target.value })
                }
                placeholder="Detalhes adicionais sobre o parcelamento"
                rows={2}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Valor Total</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.valor_total}
                  onChange={(e) =>
                    setFormData({ ...formData, valor_total: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Valor Parcela</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.valor_parcela}
                  onChange={(e) =>
                    setFormData({ ...formData, valor_parcela: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Total Parcelas</Label>
                <Input
                  type="number"
                  value={formData.total_parcelas}
                  onChange={(e) =>
                    setFormData({ ...formData, total_parcelas: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Parcelas Pagas</Label>
                <Input
                  type="number"
                  value={formData.parcelas_pagas}
                  onChange={(e) =>
                    setFormData({ ...formData, parcelas_pagas: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Dia Vencimento</Label>
                <Input
                  type="number"
                  min="1"
                  max="31"
                  value={formData.dia_vencimento}
                  onChange={(e) =>
                    setFormData({ ...formData, dia_vencimento: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Data Início</Label>
                <Input
                  type="date"
                  value={formData.data_inicio}
                  onChange={(e) =>
                    setFormData({ ...formData, data_inicio: e.target.value })
                  }
                  required
                />
              </div>
            </div>


            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="btn-gold" disabled={createMutation.isPending}>
                {createMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                {editingInstallment ? "Atualizar" : "Cadastrar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
