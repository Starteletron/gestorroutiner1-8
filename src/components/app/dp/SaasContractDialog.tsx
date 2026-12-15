import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileDown, Eye, FileSignature } from "lucide-react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import {
  DEFAULT_SAAS_CONTRACT,
  SaasContractData,
  buildSaasContractBlocks,
  generateSaasContractPdf,
} from "@/lib/saas-contract-template";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function SaasContractDialog({ open, onOpenChange }: Props) {
  const { isDark, theme } = useClientThemeClasses();
  const [data, setData] = useState<SaasContractData>(DEFAULT_SAAS_CONTRACT);
  const [preview, setPreview] = useState(false);

  const set = (k: keyof SaasContractData, v: string) => setData((d) => ({ ...d, [k]: v }));

  const fieldCn = cn(
    "h-9 rounded-none",
    isDark ? "bg-[#050505] border-white/10 text-white" : "bg-white border-slate-200"
  );
  const areaCn = cn(
    "rounded-none min-h-[70px]",
    isDark ? "bg-[#050505] border-white/10 text-white" : "bg-white border-slate-200"
  );

  const handlePdf = () => {
    try {
      generateSaasContractPdf(data);
      toast.success("Contrato gerado em PDF!");
    } catch (e: any) {
      toast.error("Erro ao gerar PDF: " + e.message);
    }
  };

  const blocks = buildSaasContractBlocks(data);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "rounded-none max-w-4xl max-h-[92vh] overflow-hidden flex flex-col",
          isDark && "bg-[#050505] border-white/10"
        )}
      >
        <DialogHeader>
          <DialogTitle className={cn("text-sm uppercase tracking-[0.16em] flex items-center gap-2", theme.textPrimary)}>
            <FileSignature className="h-4 w-4" />
            Contrato SaaS — Licenciamento e Suporte
          </DialogTitle>
          <DialogDescription className={theme.textSecondary}>
            Modelo completo de prestação de serviços, licenciamento de uso, manutenção e suporte (SaaS).
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-3">
          {!preview ? (
            <div className="space-y-5 pb-2">
              <section className="space-y-3">
                <p className={cn("text-[10px] uppercase tracking-[0.18em]", theme.textMuted)}>Contratante</p>
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Razão social</Label>
                    <Input className={fieldCn} value={data.contratanteRazao} onChange={(e) => set("contratanteRazao", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>CNPJ</Label>
                    <Input className={fieldCn} value={data.contratanteCnpj} onChange={(e) => set("contratanteCnpj", e.target.value)} />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className={cn("text-xs", theme.textSecondary)}>Endereço da sede</Label>
                    <Textarea className={areaCn} value={data.contratanteEndereco} onChange={(e) => set("contratanteEndereco", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Representante legal</Label>
                    <Input className={fieldCn} value={data.contratanteRepresentante} onChange={(e) => set("contratanteRepresentante", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>CPF do representante</Label>
                    <Input className={fieldCn} value={data.contratanteCpf} onChange={(e) => set("contratanteCpf", e.target.value)} />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <p className={cn("text-[10px] uppercase tracking-[0.18em]", theme.textMuted)}>Contratada</p>
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Razão social</Label>
                    <Input className={fieldCn} value={data.contratadaRazao} onChange={(e) => set("contratadaRazao", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>CNPJ</Label>
                    <Input className={fieldCn} value={data.contratadaCnpj} onChange={(e) => set("contratadaCnpj", e.target.value)} />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label className={cn("text-xs", theme.textSecondary)}>Qualificação / CNAE</Label>
                    <Textarea className={areaCn} value={data.contratadaQualificacao} onChange={(e) => set("contratadaQualificacao", e.target.value)} />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <p className={cn("text-[10px] uppercase tracking-[0.18em]", theme.textMuted)}>Dados gerais</p>
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Nome do software</Label>
                    <Input className={fieldCn} value={data.softwareNome} onChange={(e) => set("softwareNome", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Cidade de assinatura</Label>
                    <Input className={fieldCn} value={data.cidade} onChange={(e) => set("cidade", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Data (texto)</Label>
                    <Input className={fieldCn} value={data.dataTexto} onChange={(e) => set("dataTexto", e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className={cn("text-xs", theme.textSecondary)}>Comarca do foro</Label>
                    <Input className={fieldCn} value={data.foro} onChange={(e) => set("foro", e.target.value)} />
                  </div>
                </div>
              </section>
            </div>
          ) : (
            <div className={cn("space-y-3 pb-2 px-1", theme.textPrimary)}>
              {blocks.map((b, i) =>
                b.type === "h1" ? (
                  <h2 key={i} className={cn("text-xs font-bold text-center uppercase leading-relaxed", theme.textPrimary)}>
                    {b.text}
                  </h2>
                ) : b.type === "h2" ? (
                  <h3 key={i} className={cn("text-[11px] font-semibold uppercase tracking-wide pt-2", theme.textPrimary)}>
                    {b.text}
                  </h3>
                ) : (
                  <p key={i} className={cn("text-[12px] leading-relaxed text-justify", theme.textSecondary)}>
                    {b.text}
                  </p>
                )
              )}
            </div>
          )}
        </ScrollArea>

        <DialogFooter className="gap-2">
          <Button variant="ghost" className="rounded-none" onClick={() => setPreview((p) => !p)}>
            <Eye className="h-4 w-4 mr-2" />
            {preview ? "Editar dados" : "Pré-visualizar"}
          </Button>
          <Button
            onClick={handlePdf}
            className={cn(
              "rounded-none gap-2",
              isDark ? "bg-white text-black hover:bg-white/90" : "bg-slate-900 text-white hover:bg-slate-800"
            )}
          >
            <FileDown className="h-4 w-4" />
            Gerar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
