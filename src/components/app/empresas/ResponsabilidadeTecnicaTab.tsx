import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2, Plus, Save, Star, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import {
  useCompanyResponsaveisTecnicos,
  useResponsaveisTecnicos,
  useSaveCompanyResponsaveis,
} from "@/hooks/useResponsaveisTecnicos";
import { crcLabel, formatCpf } from "@/lib/responsaveis-tecnicos";

interface Row {
  responsavel_id: string;
  principal: boolean;
  funcao: string;
}

export function ResponsabilidadeTecnicaTab({ companyId }: { companyId: string }) {
  const { data: responsaveis = [], isLoading: loadingResp } = useResponsaveisTecnicos();
  const { data: links = [], isLoading: loadingLinks } = useCompanyResponsaveisTecnicos(companyId);
  const save = useSaveCompanyResponsaveis();

  const [rows, setRows] = useState<Row[]>([]);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (loadingLinks || initialized) return;
    setRows(
      links.map((l) => ({
        responsavel_id: l.responsavel_id,
        principal: l.principal,
        funcao: l.funcao || "",
      })),
    );
    setInitialized(true);
  }, [links, loadingLinks, initialized]);

  const byId = useMemo(() => new Map(responsaveis.map((r) => [r.id, r])), [responsaveis]);

  const available = useMemo(() => {
    const used = new Set(rows.map((r) => r.responsavel_id));
    return responsaveis.filter((r) => !used.has(r.id) && r.ativo);
  }, [responsaveis, rows]);

  const addRow = (id: string) => {
    const r = byId.get(id);
    if (!r) return;
    if (!r.ativo) {
      toast.error("Responsáveis inativos não podem ser vinculados a novas empresas.");
      return;
    }
    setRows((prev) => [
      ...prev,
      { responsavel_id: id, principal: prev.length === 0, funcao: r.cargo || "" },
    ]);
  };

  const setPrincipal = (id: string) => {
    setRows((prev) => prev.map((r) => ({ ...r, principal: r.responsavel_id === id })));
  };

  const handleSave = async () => {
    try {
      await save.mutateAsync({
        companyId,
        vinculos: rows.map((r) => ({
          responsavel_id: r.responsavel_id,
          principal: r.principal,
          funcao: r.funcao.trim() || null,
        })),
      });
      toast.success("Responsabilidade técnica atualizada!");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar responsabilidade técnica.");
    }
  };

  if (loadingResp || loadingLinks) {
    return <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <UserRound className="h-4 w-4" />
          Responsabilidade Técnica
        </h2>
        <p className="text-sm text-muted-foreground">
          Selecione os contadores do escritório responsáveis por esta empresa. Um mesmo contador pode atender várias empresas e a empresa pode ter mais de um responsável.
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhum responsável técnico vinculado a esta empresa.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const r = byId.get(row.responsavel_id);
            return (
              <div key={row.responsavel_id} className="rounded-md border bg-card p-3 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{r?.nome || "Responsável"}</p>
                    <p className="text-xs text-muted-foreground">
                      CPF {formatCpf(r?.cpf || "")} · CRC {crcLabel(r)}
                      {r && !r.ativo && " · Inativo"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {row.principal && (
                      <Badge className="bg-primary/15 text-primary border-primary/30" variant="outline">
                        <Star className="mr-1 h-3 w-3" /> Principal
                      </Badge>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Remover vínculo"
                      onClick={() => setRows((prev) => prev.filter((x) => x.responsavel_id !== row.responsavel_id))}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
                  <div className="space-y-1">
                    <Label className="text-xs">Função nesta empresa</Label>
                    <Input
                      value={row.funcao}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x) => (x.responsavel_id === row.responsavel_id ? { ...x, funcao: e.target.value } : x)),
                        )
                      }
                      placeholder="Ex.: Contador responsável, Revisor fiscal..."
                    />
                  </div>
                  <div className="flex items-center gap-2 pb-1">
                    <Switch
                      checked={row.principal}
                      onCheckedChange={() => setPrincipal(row.responsavel_id)}
                      disabled={row.principal}
                    />
                    <span className="text-xs text-muted-foreground">Responsável principal</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label className="text-xs">Adicionar responsável técnico</Label>
          <Select value="" onValueChange={addRow}>
            <SelectTrigger>
              <SelectValue placeholder={available.length ? "Selecione um contador ativo..." : "Nenhum contador ativo disponível"} />
            </SelectTrigger>
            <SelectContent>
              {available.length === 0 ? (
                <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                  Cadastre contadores em Configurações → Responsáveis Técnicos.
                </div>
              ) : (
                available.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.nome} — CRC {crcLabel(r)}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" variant="outline" onClick={() => available[0] && addRow(available[0].id)} disabled={available.length === 0}>
          <Plus className="mr-2 h-4 w-4" /> Adicionar
        </Button>
      </div>

      <div className="flex justify-end">
        <Button type="button" className="btn-gold" onClick={handleSave} disabled={save.isPending}>
          {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Salvar responsabilidade técnica
        </Button>
      </div>
    </div>
  );
}
