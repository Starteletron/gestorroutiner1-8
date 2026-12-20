import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2, Save, Users } from "lucide-react";
import { useDecimoConfig } from "@/hooks/useDecimoTerceiro";
import { DECIMO_MODALIDADE_LABELS, type DecimoModalidade } from "@/lib/decimo-terceiro";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyName?: string;
  onOpenColaboradores?: () => void;
}

const MESES = [
  { value: 11, label: "Novembro" },
  { value: 12, label: "Dezembro" },
];

/** Configuração da modalidade do 13º salário por empresa. */
export function DecimoConfigDialog({ open, onOpenChange, companyId, companyName, onOpenColaboradores }: Props) {
  const { config, save } = useDecimoConfig(companyId);
  const [modalidade, setModalidade] = useState<DecimoModalidade>("duas_parcelas");
  const [mesIntegral, setMesIntegral] = useState(12);
  const [ativo, setAtivo] = useState(true);

  useEffect(() => {
    if (!open || !config) return;
    setModalidade(config.modalidade);
    setMesIntegral(config.mes_pagamento_integral || 12);
    setAtivo(config.ativo);
  }, [open, config]);

  const handleSave = () => {
    save.mutate(
      { modalidade, mes_pagamento_integral: mesIntegral, ativo },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>13º salário — configuração</DialogTitle>
          <DialogDescription>
            {companyName || "Empresa"}: defina como o 13º será processado nas tarefas do DP.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label className="text-sm font-medium">Disponibilizar tarefas de 13º</Label>
              <p className="text-xs text-muted-foreground">Quando desativado, as tarefas de 13º não aparecem.</p>
            </div>
            <Switch checked={ativo} onCheckedChange={setAtivo} />
          </div>

          <div className="space-y-2">
            <Label>Modalidade de pagamento</Label>
            <Select value={modalidade} onValueChange={(v) => setModalidade(v as DecimoModalidade)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="duas_parcelas">{DECIMO_MODALIDADE_LABELS.duas_parcelas}</SelectItem>
                <SelectItem value="integral">{DECIMO_MODALIDADE_LABELS.integral}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {modalidade === "duas_parcelas"
                ? "1ª parcela em novembro (prazo 30/11) e 2ª parcela em dezembro (prazo 20/12)."
                : "Uma única folha, com um único conjunto de documentos e comprovantes."}
            </p>
          </div>

          {modalidade === "integral" && (
            <div className="space-y-2">
              <Label>Mês do pagamento integral</Label>
              <Select value={String(mesIntegral)} onValueChange={(v) => setMesIntegral(Number(v))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MESES.map((m) => (
                    <SelectItem key={m.value} value={String(m.value)}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {onOpenColaboradores && (
            <Button variant="outline" className="w-full justify-start" onClick={onOpenColaboradores}>
              <Users className="h-4 w-4 mr-2" />
              Valores por colaborador
            </Button>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
