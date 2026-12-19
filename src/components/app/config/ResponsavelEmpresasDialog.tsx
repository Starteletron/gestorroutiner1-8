import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  friendlyResponsavelError,
  useResponsavelCompanyLinks,
  useSaveResponsavelCompanies,
} from "@/hooks/useResponsaveisTecnicos";
import type { ResponsavelTecnico } from "@/lib/responsaveis-tecnicos";
import { ResponsavelEmpresasPicker, type EmpresaVinculoRow } from "./ResponsavelEmpresasPicker";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  responsavel: ResponsavelTecnico | null;
}

/** Vincula/desvincula um responsável técnico às empresas do escritório. */
export function ResponsavelEmpresasDialog({ open, onOpenChange, responsavel }: Props) {
  const [rows, setRows] = useState<EmpresaVinculoRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { data: links = [], isLoading } = useResponsavelCompanyLinks(open ? responsavel?.id : null);
  const save = useSaveResponsavelCompanies();

  useEffect(() => {
    if (!open) return;
    setRows([]);
    setLoaded(false);
  }, [open, responsavel?.id]);

  useEffect(() => {
    if (!open || !responsavel?.id || isLoading || loaded) return;
    setRows(
      links.map((l) => ({
        company_id: l.company_id,
        principal: l.principal,
        funcao: l.funcao || "",
      })),
    );
    setLoaded(true);
  }, [open, responsavel?.id, links, isLoading, loaded]);

  const handleSave = async () => {
    if (!responsavel?.id) return;
    try {
      await save.mutateAsync({
        responsavelId: responsavel.id,
        vinculos: rows.map((r) => ({
          company_id: r.company_id,
          principal: r.principal,
          funcao: r.funcao.trim() || null,
        })),
      });
      toast.success("Empresas do responsável técnico atualizadas!");
      onOpenChange(false);
    } catch (e: any) {
      toast.error(friendlyResponsavelError(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Empresas de {responsavel?.nome || "responsável técnico"}</DialogTitle>
          <DialogDescription>
            Selecione as empresas pelas quais este contador é responsável. O vínculo aparece na aba Resp. Técnica da empresa e no painel do módulo Fiscal.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !loaded ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <ResponsavelEmpresasPicker
            value={rows}
            onChange={setRows}
            defaultFuncao={responsavel?.cargo || "Contador Responsável"}
          />
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>Cancelar</Button>
          <Button className="btn-gold" onClick={handleSave} disabled={save.isPending || isLoading || !loaded}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar empresas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
