import { useMemo, useRef, useState } from "react";
import {
  Copy,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Upload,
  XCircle,
  CheckCircle2,
  Search,
  GitBranch,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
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
import { toast } from "sonner";
import {
  IcmsBase,
  IcmsRule,
  MERCADORIAS,
  Mercadoria,
  UFS,
  icmsStore,
  searchRules,
  useIcmsStore,
} from "@/lib/icms-interstate";

interface Props {
  usuario: string;
  autorizado: boolean;
}

const emptyRule = (versao: string): IcmsRule => ({
  id: "",
  ufOrigem: "SP",
  ufDestino: "MA",
  regiaoOrigem: "Sudeste",
  regiaoDestino: "Nordeste",
  mercadoria: "Nacional",
  aliquota: 7,
  fundamento: "Resolução do Senado Federal nº 22/1989",
  link: "",
  explicacao: "",
  observacoes: [],
  vigenciaInicio: new Date().toISOString().slice(0, 10),
  vigenciaFim: null,
  status: "Vigente",
  versao,
  ultimaAtualizacao: new Date().toISOString().slice(0, 10),
});

export default function AdministracaoTab({ usuario, autorizado }: Props) {
  const { base, changelog } = useIcmsStore();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<IcmsRule | null>(null);
  const [original, setOriginal] = useState<IcmsRule | null>(null);
  const [novaVersao, setNovaVersao] = useState("");
  const [descVersao, setDescVersao] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [importFmt, setImportFmt] = useState<"json" | "csv" | "xlsx">("json");

  const rows = useMemo(() => searchRules(base.regras, q).slice(0, 200), [base.regras, q]);

  if (!autorizado) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <ShieldAlert className="h-10 w-10 text-muted-foreground" />
          <p className="font-medium">Acesso restrito</p>
          <p className="text-sm text-muted-foreground max-w-md">
            A administração da base tributária está disponível apenas para usuários autorizados
            (administradores do escritório).
          </p>
        </CardContent>
      </Card>
    );
  }

  const salvar = () => {
    if (!editing) return;
    const regra: IcmsRule = {
      ...editing,
      id: editing.id || `${editing.ufOrigem}-${editing.ufDestino}-${Date.now()}`,
      regiaoOrigem: UFS.find((u) => u.sigla === editing.ufOrigem)?.regiao ?? editing.regiaoOrigem,
      regiaoDestino: UFS.find((u) => u.sigla === editing.ufDestino)?.regiao ?? editing.regiaoDestino,
      aliquota: Number(editing.aliquota),
      ultimaAtualizacao: new Date().toISOString().slice(0, 10),
    };
    icmsStore.salvarRegra(regra, usuario, original ?? undefined);
    toast.success(original ? "Regra atualizada." : "Regra cadastrada.");
    setEditing(null);
    setOriginal(null);
  };

  const exportarBase = (fmt: "json" | "csv") => {
    const stamp = new Date().toISOString().slice(0, 10);
    let blob: Blob;
    if (fmt === "json") {
      blob = new Blob([JSON.stringify(base, null, 2)], { type: "application/json" });
    } else {
      const headers = [
        "ufOrigem","ufDestino","regiaoOrigem","regiaoDestino","mercadoria","aliquota","fundamento","vigenciaInicio","vigenciaFim","status","versao","ultimaAtualizacao",
      ];
      const csv = [
        headers.join(";"),
        ...base.regras.map((r) => headers.map((h) => `"${(r as any)[h] ?? ""}"`).join(";")),
      ].join("\n");
      blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `base-icms-interestadual-${stamp}.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importar = async (file: File) => {
    try {
      let regras: IcmsRule[] = [];
      let versao = base.versao;
      if (importFmt === "json") {
        const parsed = JSON.parse(await file.text());
        const b = (parsed.regras ? parsed : { regras: parsed }) as IcmsBase;
        regras = b.regras;
        versao = (b as any).versao || versao;
      } else {
        let records: any[] = [];
        if (importFmt === "csv") {
          const text = await file.text();
          const [head, ...lines] = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
          const sep = head.includes(";") ? ";" : ",";
          const headers = head.split(sep).map((h) => h.replace(/"/g, "").trim());
          records = lines.map((l) => {
            const cells = l.split(sep).map((c) => c.replace(/^"|"$/g, ""));
            return Object.fromEntries(headers.map((h, i) => [h, cells[i]]));
          });
        } else {
          const XLSX = await import("xlsx");
          const wb = XLSX.read(await file.arrayBuffer());
          records = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        }
        regras = records.map((r) => ({
          ...emptyRule(versao),
          ...r,
          aliquota: Number(r.aliquota ?? r["Alíquota (%)"] ?? 0),
          ufOrigem: r.ufOrigem ?? r["UF Origem"],
          ufDestino: r.ufDestino ?? r["UF Destino"],
          id: `${r.ufOrigem ?? r["UF Origem"]}-${r.ufDestino ?? r["UF Destino"]}-${r.mercadoria ?? r["Tipo Mercadoria"] ?? "N"}`,
          observacoes: r.observacoes ?? [],
          vigenciaFim: r.vigenciaFim || null,
        })) as IcmsRule[];
      }
      if (!regras?.length) throw new Error("Nenhuma regra encontrada no arquivo.");
      icmsStore.importarBase(
        { versao, ultimaAtualizacao: new Date().toISOString().slice(0, 10), fonte: base.fonte, regras },
        usuario,
        importFmt === "json" ? "Importação JSON" : "Importação CSV"
      );
      toast.success(`${regras.length} regras importadas.`);
    } catch (e) {
      toast.error("Falha na importação: " + (e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <GitBranch className="h-4 w-4" /> Versionamento da base
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-3 text-sm">
              <Badge variant="secondary">Versão atual: {base.versao}</Badge>
              <Badge variant="secondary">Regras: {base.regras.length}</Badge>
              <Badge variant="secondary">Atualização: {base.ultimaAtualizacao}</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nova versão</Label>
                <Input
                  value={novaVersao}
                  onChange={(e) => setNovaVersao(e.target.value)}
                  placeholder="Ex.: 2026.02"
                />
              </div>
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Input
                  value={descVersao}
                  onChange={(e) => setDescVersao(e.target.value)}
                  placeholder="Motivo da nova versão"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => {
                  if (!novaVersao.trim()) return toast.error("Informe a nova versão.");
                  icmsStore.novaVersao(novaVersao.trim(), usuario, descVersao.trim());
                  setNovaVersao("");
                  setDescVersao("");
                  toast.success("Nova versão criada.");
                }}
              >
                <Save className="mr-2 h-4 w-4" /> Versionar base
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  icmsStore.restaurarOficial(usuario);
                  toast.success("Base oficial restaurada.");
                }}
              >
                <RotateCcw className="mr-2 h-4 w-4" /> Restaurar versão oficial
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Upload className="h-4 w-4" /> Importação e exportação
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-2">
                <Label>Formato de importação</Label>
                <Select value={importFmt} onValueChange={(v) => setImportFmt(v as any)}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="json">JSON</SelectItem>
                    <SelectItem value="csv">CSV</SelectItem>
                    <SelectItem value="xlsx">Excel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" /> Importar arquivo
              </Button>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept=".json,.csv,.xlsx,.xls"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importar(f);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => exportarBase("json")}>
                <Download className="mr-2 h-4 w-4" /> Exportar JSON
              </Button>
              <Button size="sm" variant="outline" onClick={() => exportarBase("csv")}>
                <Download className="mr-2 h-4 w-4" /> Exportar CSV
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              As importações geram nova entrada no histórico de atualizações e mantêm a base
              versionada.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Regras cadastradas</CardTitle>
            <Button
              size="sm"
              onClick={() => {
                setOriginal(null);
                setEditing(emptyRule(base.versao));
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> Cadastrar regra
            </Button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Pesquisar regras..."
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-auto rounded-lg border border-border max-h-[55vh]">
            <table className="w-full text-sm">
              <thead className="bg-muted sticky top-0">
                <tr>
                  {["Origem","Destino","Mercadoria","Alíquota","Fundamento","Vigência","Status","Versão","Ações"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} className={i % 2 ? "bg-muted/40" : ""}>
                    <td className="px-3 py-2 font-medium">{r.ufOrigem}</td>
                    <td className="px-3 py-2 font-medium">{r.ufDestino}</td>
                    <td className="px-3 py-2">{r.mercadoria}</td>
                    <td className="px-3 py-2 font-semibold text-primary">{r.aliquota}%</td>
                    <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{r.fundamento}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {r.vigenciaInicio} — {r.vigenciaFim ?? "atual"}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={r.status === "Vigente" ? "default" : "secondary"}>{r.status}</Badge>
                    </td>
                    <td className="px-3 py-2">{r.versao}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Editar"
                          onClick={() => {
                            setOriginal(r);
                            setEditing({ ...r });
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Duplicar"
                          onClick={() => {
                            setOriginal(null);
                            setEditing({ ...r, id: "" });
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        {r.status === "Vigente" ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Desativar (exclusão lógica)"
                            onClick={() => {
                              icmsStore.desativarRegra(r.id, usuario);
                              toast.success("Regra desativada.");
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Reativar"
                            onClick={() => {
                              icmsStore.reativarRegra(r.id, usuario);
                              toast.success("Regra reativada.");
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Exibindo até 200 regras filtradas. Exclusão é sempre lógica — nenhuma regra é apagada
            fisicamente.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Log de alterações ({changelog.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 max-h-[40vh] overflow-auto text-sm">
          {changelog.map((c) => (
            <div key={c.id} className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="secondary">{c.versao}</Badge>
                {new Date(c.data).toLocaleString("pt-BR")} · {c.usuario} · {c.origem}
              </div>
              <p className="mt-1">{c.descricao}</p>
              {c.alteracoes?.map((a, i) => (
                <p key={i} className="text-xs text-muted-foreground">
                  • {a.campo}: "{a.de}" → "{a.para}"
                </p>
              ))}
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{original ? "Editar regra" : "Cadastrar regra"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>UF de origem</Label>
                <Select
                  value={editing.ufOrigem}
                  onValueChange={(v) => setEditing({ ...editing, ufOrigem: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {UFS.map((u) => <SelectItem key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>UF de destino</Label>
                <Select
                  value={editing.ufDestino}
                  onValueChange={(v) => setEditing({ ...editing, ufDestino: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {UFS.map((u) => <SelectItem key={u.sigla} value={u.sigla}>{u.sigla} — {u.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Mercadoria</Label>
                <Select
                  value={editing.mercadoria}
                  onValueChange={(v) => setEditing({ ...editing, mercadoria: v as Mercadoria })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MERCADORIAS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Alíquota (%)</Label>
                <Input
                  type="number"
                  value={editing.aliquota}
                  onChange={(e) => setEditing({ ...editing, aliquota: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Fundamento legal</Label>
                <Input
                  value={editing.fundamento}
                  onChange={(e) => setEditing({ ...editing, fundamento: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Link da legislação</Label>
                <Input
                  value={editing.link ?? ""}
                  onChange={(e) => setEditing({ ...editing, link: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Explicação resumida</Label>
                <Textarea
                  rows={3}
                  value={editing.explicacao}
                  onChange={(e) => setEditing({ ...editing, explicacao: e.target.value })}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Observações (uma por linha)</Label>
                <Textarea
                  rows={3}
                  value={editing.observacoes.join("\n")}
                  onChange={(e) =>
                    setEditing({ ...editing, observacoes: e.target.value.split("\n").filter(Boolean) })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Vigência inicial</Label>
                <Input
                  type="date"
                  value={editing.vigenciaInicio}
                  onChange={(e) => setEditing({ ...editing, vigenciaInicio: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Vigência final</Label>
                <Input
                  type="date"
                  value={editing.vigenciaFim ?? ""}
                  onChange={(e) => setEditing({ ...editing, vigenciaFim: e.target.value || null })}
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={editing.status}
                  onValueChange={(v) => setEditing({ ...editing, status: v as IcmsRule["status"] })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Vigente">Vigente</SelectItem>
                    <SelectItem value="Inativa">Inativa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Versão</Label>
                <Input
                  value={editing.versao}
                  onChange={(e) => setEditing({ ...editing, versao: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button onClick={salvar}>
              <Save className="mr-2 h-4 w-4" /> Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
