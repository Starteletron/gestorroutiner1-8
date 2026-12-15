import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface PendencyData {
  id: string;
  company_id: string;
  tipo_pendencia: string | null;
  orgao: string | null;
  tributo: string | null;
  valor: number;
  competencia: string | null;
  situacao: string;
  observacoes: string | null;
}

interface PendencyEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pendency: PendencyData | null;
}

export default function PendencyEditDialog({ open, onOpenChange, pendency }: PendencyEditDialogProps) {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    tributo: "",
    valor: "",
    orgao: "",
    situacao: "",
    competencia: "",
    observacoes: "",
  });

  useEffect(() => {
    if (pendency) {
      setFormData({
        tributo: pendency.tributo || "",
        valor: String(pendency.valor || 0),
        orgao: pendency.orgao || "",
        situacao: pendency.situacao || "em_aberto",
        competencia: pendency.competencia || "",
        observacoes: pendency.observacoes || "",
      });
    }
  }, [pendency]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!pendency) return;
      const { error } = await supabase
        .from("fiscal_pendencies")
        .update({
          tributo: formData.tributo || null,
          valor: parseFloat(formData.valor) || 0,
          orgao: formData.orgao || null,
          situacao: formData.situacao,
          competencia: formData.competencia || null,
          observacoes: formData.observacoes || null,
        })
        .eq("id", pendency.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pendência atualizada!");
      queryClient.invalidateQueries({ queryKey: ["overdue-pendencies"] });
      onOpenChange(false);
    },
    onError: () => toast.error("Erro ao atualizar pendência"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Editar Pendência</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Descrição/Tributo</Label>
            <Input value={formData.tributo} onChange={e => setFormData(f => ({ ...f, tributo: e.target.value }))} />
          </div>
          <div>
            <Label>Valor</Label>
            <Input type="number" step="0.01" value={formData.valor} onChange={e => setFormData(f => ({ ...f, valor: e.target.value }))} />
          </div>
          <div>
            <Label>Órgão</Label>
            <Select value={formData.orgao} onValueChange={v => setFormData(f => ({ ...f, orgao: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="receita_federal">Receita Federal</SelectItem>
                <SelectItem value="receita_estadual">Receita Estadual</SelectItem>
                <SelectItem value="receita_municipal">Receita Municipal</SelectItem>
                <SelectItem value="pgfn">PGFN</SelectItem>
                <SelectItem value="cadin">CADIN</SelectItem>
                <SelectItem value="fgts">FGTS</SelectItem>
                <SelectItem value="inss">INSS</SelectItem>
                <SelectItem value="outros">Outros</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Situação</Label>
            <Select value={formData.situacao} onValueChange={v => setFormData(f => ({ ...f, situacao: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="em_aberto">Em Aberto</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="parcelado">Parcelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Competência</Label>
            <Input value={formData.competencia} onChange={e => setFormData(f => ({ ...f, competencia: e.target.value }))} placeholder="ex: dez/25" />
          </div>
          <div>
            <Label>Observações</Label>
            <Textarea value={formData.observacoes} onChange={e => setFormData(f => ({ ...f, observacoes: e.target.value }))} />
          </div>
          <Button className="w-full" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
