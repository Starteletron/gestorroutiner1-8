import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, Plus, Pencil, Trash2, Calculator, Percent } from "lucide-react";

interface TaxRatesConfigProps {
  companyId: string;
}

interface TaxRate {
  id: string;
  company_id: string;
  nome: string;
  tipo: string;
  aliquota: number;
  base_calculo: string;
  ativo: boolean;
  observacao: string | null;
}

const COMMON_TAXES = [
  { nome: "ISS", aliquota: 5, base_calculo: "faturamento" },
  { nome: "PIS", aliquota: 0.65, base_calculo: "faturamento" },
  { nome: "COFINS", aliquota: 3, base_calculo: "faturamento" },
  { nome: "IRPJ", aliquota: 15, base_calculo: "lucro_bruto" },
  { nome: "CSLL", aliquota: 9, base_calculo: "lucro_bruto" },
  { nome: "ICMS", aliquota: 18, base_calculo: "faturamento" },
  { nome: "DAS (Simples)", aliquota: 6, base_calculo: "faturamento" },
  { nome: "DAS-MEI", aliquota: 5, base_calculo: "faturamento" },
  { nome: "INSS Patronal", aliquota: 20, base_calculo: "folha" },
  { nome: "FGTS", aliquota: 8, base_calculo: "folha" },
];

const BASE_CALCULO_LABELS: Record<string, string> = {
  faturamento: "Faturamento",
  lucro_bruto: "Lucro Bruto",
  folha: "Folha de Pagamento",
};

export function TaxRatesConfig({ companyId }: TaxRatesConfigProps) {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editingRate, setEditingRate] = useState<TaxRate | null>(null);
  const [formData, setFormData] = useState({
    nome: "",
    aliquota: "",
    base_calculo: "faturamento",
    ativo: true,
    observacao: "",
  });

  // Fetch company tax rates
  const { data: taxRates, isLoading } = useQuery({
    queryKey: ["company-tax-rates", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_tax_rates")
        .select("*")
        .eq("company_id", companyId)
        .order("nome");

      if (error) throw error;
      return data as TaxRate[];
    },
    enabled: !!companyId,
  });

  // Create/Update mutation
  const saveMutation = useMutation({
    mutationFn: async (data: Partial<TaxRate>) => {
      if (editingRate) {
        const { error } = await supabase
          .from("company_tax_rates")
          .update({
            nome: data.nome,
            aliquota: data.aliquota,
            base_calculo: data.base_calculo,
            ativo: data.ativo,
            observacao: data.observacao,
          })
          .eq("id", editingRate.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("company_tax_rates").insert({
          company_id: companyId,
          nome: data.nome,
          aliquota: data.aliquota,
          base_calculo: data.base_calculo,
          ativo: data.ativo ?? true,
          observacao: data.observacao,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editingRate ? "Alíquota atualizada!" : "Alíquota adicionada!");
      queryClient.invalidateQueries({ queryKey: ["company-tax-rates", companyId] });
      handleCloseDialog();
    },
    onError: (error: any) => {
      if (error.message?.includes("duplicate key")) {
        toast.error("Já existe um imposto com esse nome para esta empresa");
      } else {
        toast.error(error.message || "Erro ao salvar alíquota");
      }
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("company_tax_rates").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Alíquota removida!");
      queryClient.invalidateQueries({ queryKey: ["company-tax-rates", companyId] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao remover alíquota");
    },
  });

  // Toggle active mutation
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase
        .from("company_tax_rates")
        .update({ ativo })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-tax-rates", companyId] });
    },
  });

  const handleOpenDialog = (rate?: TaxRate) => {
    if (rate) {
      setEditingRate(rate);
      setFormData({
        nome: rate.nome,
        aliquota: rate.aliquota.toString(),
        base_calculo: rate.base_calculo,
        ativo: rate.ativo,
        observacao: rate.observacao || "",
      });
    } else {
      setEditingRate(null);
      setFormData({
        nome: "",
        aliquota: "",
        base_calculo: "faturamento",
        ativo: true,
        observacao: "",
      });
    }
    setShowDialog(true);
  };

  const handleCloseDialog = () => {
    setShowDialog(false);
    setEditingRate(null);
    setFormData({
      nome: "",
      aliquota: "",
      base_calculo: "faturamento",
      ativo: true,
      observacao: "",
    });
  };

  const handleSubmit = () => {
    if (!formData.nome.trim()) {
      toast.error("Informe o nome do imposto");
      return;
    }
    if (!formData.aliquota || parseFloat(formData.aliquota) < 0) {
      toast.error("Informe uma alíquota válida");
      return;
    }

    saveMutation.mutate({
      nome: formData.nome.trim(),
      aliquota: parseFloat(formData.aliquota),
      base_calculo: formData.base_calculo,
      ativo: formData.ativo,
      observacao: formData.observacao.trim() || null,
    });
  };

  const handleAddCommonTax = (tax: { nome: string; aliquota: number; base_calculo: string }) => {
    // Check if already exists
    if (taxRates?.some((r) => r.nome.toLowerCase() === tax.nome.toLowerCase())) {
      toast.error(`${tax.nome} já está configurado`);
      return;
    }
    
    saveMutation.mutate({
      nome: tax.nome,
      aliquota: tax.aliquota,
      base_calculo: tax.base_calculo,
      ativo: true,
      observacao: null,
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">
            Configuração de alíquotas para simulação de impostos
          </span>
        </div>
        <Button className="btn-gold" onClick={() => handleOpenDialog()}>
          <Plus className="h-4 w-4 mr-2" />
          Adicionar Alíquota
        </Button>
      </div>

      {/* Quick add common taxes */}
      {taxRates && taxRates.length < 5 && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-sm font-medium">Adicionar Impostos Comuns</CardTitle>
          </CardHeader>
          <CardContent className="py-2">
            <div className="flex flex-wrap gap-2">
              {COMMON_TAXES.filter(
                (ct) => !taxRates.some((r) => r.nome.toLowerCase() === ct.nome.toLowerCase())
              ).map((tax) => (
                <Button
                  key={tax.nome}
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddCommonTax(tax)}
                  disabled={saveMutation.isPending}
                >
                  {tax.nome} ({tax.aliquota}%)
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tax rates table */}
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-base">Alíquotas Configuradas</CardTitle>
        </CardHeader>
        <CardContent className="py-2">
          {taxRates && taxRates.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Imposto</TableHead>
                  <TableHead>Alíquota</TableHead>
                  <TableHead>Base de Cálculo</TableHead>
                  <TableHead>Ativo</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taxRates.map((rate) => (
                  <TableRow key={rate.id} className={!rate.ativo ? "opacity-50" : ""}>
                    <TableCell className="font-medium">{rate.nome}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Percent className="h-3 w-3 text-muted-foreground" />
                        {rate.aliquota.toFixed(2)}%
                      </div>
                    </TableCell>
                    <TableCell>{BASE_CALCULO_LABELS[rate.base_calculo] || rate.base_calculo}</TableCell>
                    <TableCell>
                      <Switch
                        checked={rate.ativo}
                        onCheckedChange={(checked) =>
                          toggleActiveMutation.mutate({ id: rate.id, ativo: checked })
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenDialog(rate)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            if (confirm("Remover esta alíquota?")) {
                              deleteMutation.mutate(rate.id);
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
              <Calculator className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>Nenhuma alíquota configurada</p>
              <p className="text-sm mt-1">
                Adicione as alíquotas dos impostos para ver a simulação no financeiro
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingRate ? "Editar Alíquota" : "Adicionar Alíquota"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome do Imposto *</Label>
              <Input
                value={formData.nome}
                onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                placeholder="Ex: ISS, ICMS, PIS..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Alíquota (%) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={formData.aliquota}
                  onChange={(e) => setFormData({ ...formData, aliquota: e.target.value })}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-2">
                <Label>Base de Cálculo</Label>
                <Select
                  value={formData.base_calculo}
                  onValueChange={(value) => setFormData({ ...formData, base_calculo: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="faturamento">Faturamento</SelectItem>
                    <SelectItem value="lucro_bruto">Lucro Bruto</SelectItem>
                    <SelectItem value="folha">Folha de Pagamento</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Observação</Label>
              <Input
                value={formData.observacao}
                onChange={(e) => setFormData({ ...formData, observacao: e.target.value })}
                placeholder="Observações opcionais..."
              />
            </div>

            <div className="flex items-center gap-2">
              <Switch
                checked={formData.ativo}
                onCheckedChange={(checked) => setFormData({ ...formData, ativo: checked })}
              />
              <Label>Alíquota ativa</Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button
              className="btn-gold"
              onClick={handleSubmit}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editingRate ? "Salvar" : "Adicionar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
