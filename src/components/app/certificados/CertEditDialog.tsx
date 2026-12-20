import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Save } from "lucide-react";
import { CERT_TYPES } from "@/lib/certificados";
import type { CertCompanyRow } from "@/hooks/useCertificados";

const db = supabase as any;

export function CertEditDialog({
  company,
  open,
  onOpenChange,
}: {
  company: CertCompanyRow | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState("");
  const [venc, setVenc] = useState("");
  const [valor, setValor] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!company) return;
    setTipo(company.certificado_digital_tipo || company.certificate_type || "");
    const v = company.certificado_digital_vencimento || company.certificate_valid_until || "";
    setVenc(v ? String(v).slice(0, 10) : "");
    setValor(company.certificado_digital_valor != null ? String(company.certificado_digital_valor) : "");
  }, [company]);

  const save = async () => {
    if (!company) return;
    setSaving(true);
    const valorNum = valor.trim() ? Number(valor.replace(",", ".")) : null;
    const { error } = await db
      .from("companies")
      .update({
        certificado_digital_tipo: tipo || null,
        certificado_digital_vencimento: venc || null,
        certificado_digital_valor: valorNum,
      })
      .eq("id", company.id);
    setSaving(false);
    if (error) {
      toast.error("Erro ao salvar certificado: " + error.message);
      return;
    }
    toast.success("Certificado atualizado com sucesso");
    qc.invalidateQueries({ queryKey: ["cert-manager-companies"] });
    qc.invalidateQueries({ queryKey: ["cert-manager-history"] });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Certificado digital</DialogTitle>
          <DialogDescription className="truncate">
            {company?.nome_fantasia || company?.razao_social || "Empresa"}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Tipo de certificado</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {CERT_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Vencimento</Label>
              <Input type="date" value={venc} onChange={(e) => setVenc(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
