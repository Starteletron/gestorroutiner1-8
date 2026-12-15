import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  Database,
  Download,
  Upload,
  History,
  Settings2,
  RefreshCw,
  AlertTriangle,
  PackageSearch,
  Loader2,
  Undo2,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useNcmBase, callNcmFunction } from "@/hooks/useNcmBase";

const db = supabase as any;

const fmtDate = (v?: string | null) =>
  v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

const STATUS_LABEL: Record<string, string> = {
  concluida: "Concluída",
  em_andamento: "Em andamento",
  suspeita: "Suspeita — revisão manual",
  erro: "Erro",
};

const SITUACAO_LABEL: Record<string, string> = {
  VIGENTE: "Vigente",
  AUSENTE_NA_BASE_VIGENTE: "Ausente na base vigente",
  REVOGADA: "Revogada",
  NAO_ENCONTRADA: "Não encontrada na base oficial",
  NCM_INVALIDA: "NCM inválida",
  SEM_NCM: "Sem NCM",
};

interface Preview {
  hash: string;
  total: number;
  resumo: Record<string, number>;
  amostras: {
    novos: { codigo: string; codigo_formatado: string; descricao: string; hierarquia: string }[];
    alterados: { codigo: string; descricao_anterior: string; descricao_nova: string }[];
    hierarquia: { codigo: string; pai_anterior: string | null; pai_novo: string | null }[];
    ausentes: { codigo: string; descricao: string; situacao: string }[];
    erros: { linha: number; codigo: string; tipo_erro: string; mensagem: string }[];
  };
  fileContent?: string;
}

const Metric = ({ label, value, tone }: { label: string; value: string | number; tone?: "warn" | "ok" }) => (
  <div className="rounded-lg border border-border bg-card p-4">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p
      className={`text-xl font-bold mt-1 ${
        tone === "warn" ? "text-destructive" : tone === "ok" ? "text-primary" : "text-foreground"
      }`}
    >
      {value}
    </p>
  </div>
);

const NcmBaseManager = () => {
  const navigate = useNavigate();
  const { canManage, settings, versions, counts, loading, refresh } = useNcmBase();
  const fileRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [impacted, setImpacted] = useState<any[] | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [justificativa, setJustificativa] = useState("");
  const [form, setForm] = useState<Record<string, any>>({});

  const cfg = useMemo(() => ({ ...(settings ?? {}), ...form }) as any, [settings, form]);
  const activeVersion = versions.find((v) => v.is_ativa) ?? versions[0];

  const statusBase = counts.total === 0 ? "Não inicializada" : counts.ausentes > 0 ? "Atualizada com pendências" : "Atualizada";

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const buscarAtualizacao = () =>
    run("buscar", async () => {
      const data = await callNcmFunction("preview");
      if (data.unchanged) {
        toast.success("Nenhuma alteração foi encontrada na fonte oficial.");
        setPreview(null);
        return;
      }
      setPreview(data);
      toast.success("Uma nova versão da base foi encontrada.");
    });

  const onFile = (file: File) =>
    run("arquivo", async () => {
      if (!file.name.toLowerCase().endsWith(".json")) throw new Error("Selecione um arquivo com extensão .json.");
      if (file.size > 60 * 1024 * 1024) throw new Error("Arquivo acima do tamanho máximo permitido (60 MB).");
      const text = await file.text();
      try {
        JSON.parse(text);
      } catch {
        throw new Error("O arquivo enviado não é um JSON válido.");
      }
      const data = await callNcmFunction("preview", { fileContent: text });
      setPreview({ ...data, fileContent: text });
      toast.success("Arquivo válido. Revise as diferenças antes de confirmar.");
    });

  const aplicar = (force = false) =>
    run("aplicar", async () => {
      const data = await callNcmFunction("apply", {
        fileContent: preview?.fileContent,
        force,
      });
      toast.success(
        `A atualização foi concluída com sucesso. ${data.resumo.novos} novos, ${data.resumo.alterados} alterados, ${data.resumo.ausentes} ausentes.`,
      );
      setPreview(null);
      await refresh();
    });

  const carregarImpactados = () =>
    run("impactados", async () => {
      const data = await callNcmFunction("impacted_products");
      setImpacted(data.impacted ?? []);
      if (!data.total) toast.success("Nenhum produto impactado pela base vigente.");
    });

  const restaurar = () =>
    run("restaurar", async () => {
      await callNcmFunction("restore", { versao_id: restoreTarget, justificativa });
      toast.success("Versão restaurada. O histórico foi preservado.");
      setRestoreTarget(null);
      setJustificativa("");
      await refresh();
    });

  const salvarConfig = () =>
    run("config", async () => {
      const { error } = await db
        .from("ncm_source_settings")
        .update({
          url_fonte: cfg.url_fonte,
          auto_update_enabled: cfg.auto_update_enabled,
          frequencia: cfg.frequencia,
          horario: cfg.horario,
          tentativas: Number(cfg.tentativas),
          intervalo_tentativas_min: Number(cfg.intervalo_tentativas_min),
          notificar_admins: cfg.notificar_admins,
          limite_reducao_percentual: Number(cfg.limite_reducao_percentual),
          updated_at: new Date().toISOString(),
        })
        .eq("id", settings!.id);
      if (error) throw new Error(error.message);
      toast.success("Configurações salvas.");
      setForm({});
      await refresh();
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" /> Carregando base de NCM...
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="max-w-xl mx-auto rounded-xl border border-border bg-card p-8 text-center space-y-3">
        <ShieldAlert className="h-8 w-8 text-destructive mx-auto" />
        <h1 className="text-lg font-semibold text-foreground">Acesso restrito</h1>
        <p className="text-sm text-muted-foreground">
          Esta área exige a permissão <strong>Gerenciar base oficial de NCM</strong>. Solicite o acesso a um
          administrador.
        </p>
        <Button variant="outline" onClick={() => navigate("/app/ferramentas/consulta-ncm")}>
          Voltar para a consulta
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Button variant="ghost" size="sm" className="gap-2" onClick={() => navigate("/app/ferramentas/consulta-ncm")}>
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground font-display flex items-center gap-2">
            <Database className="h-6 w-6 text-primary" /> Base oficial de NCM
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {cfg.nome_fonte ?? "Receita Federal – Sistema Classif"} · versão ativa{" "}
            <strong>{activeVersion?.nome_versao ?? "—"}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={buscarAtualizacao} disabled={!!busy} className="gap-2">
            {busy === "buscar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Buscar atualização na Receita Federal
          </Button>
          <Button variant="outline" className="gap-2" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            {busy === "arquivo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Importar JSON manualmente
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void onFile(f);
            }}
          />
          <Button variant="outline" className="gap-2" disabled={!!busy} onClick={carregarImpactados}>
            <PackageSearch className="h-4 w-4" /> Revisar produtos impactados
          </Button>
        </div>
      </div>

      <Tabs defaultValue="painel" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="painel">Painel</TabsTrigger>
          <TabsTrigger value="diferencas">Comparação da base</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
          <TabsTrigger value="produtos">Produtos impactados</TabsTrigger>
          <TabsTrigger value="config">Configurações</TabsTrigger>
        </TabsList>

        <TabsContent value="painel" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Metric label="Status da base" value={statusBase} tone={counts.total === 0 ? "warn" : "ok"} />
            <Metric label="Registros ativos" value={counts.total.toLocaleString("pt-BR")} />
            <Metric label="NCM vigentes" value={counts.vigentes.toLocaleString("pt-BR")} />
            <Metric label="Registros hierárquicos" value={counts.hierarquicos.toLocaleString("pt-BR")} />
            <Metric label="Novos na última atualização" value={activeVersion?.quantidade_novos ?? 0} />
            <Metric label="Descrições alteradas" value={activeVersion?.quantidade_alterados ?? 0} />
            <Metric
              label="Ausentes na base vigente"
              value={counts.ausentes}
              tone={counts.ausentes > 0 ? "warn" : undefined}
            />
            <Metric label="Erros" value={activeVersion?.quantidade_erros ?? 0} tone={(activeVersion?.quantidade_erros ?? 0) > 0 ? "warn" : undefined} />
          </div>

          <div className="rounded-xl border border-border bg-card p-5 text-sm grid gap-2 sm:grid-cols-2">
            <p><span className="text-muted-foreground">Fonte:</span> {cfg.nome_fonte}</p>
            <p><span className="text-muted-foreground">Status da fonte:</span> {cfg.status_fonte}</p>
            <p><span className="text-muted-foreground">Última consulta:</span> {fmtDate(cfg.ultima_consulta)}</p>
            <p><span className="text-muted-foreground">Última atualização:</span> {fmtDate(cfg.ultima_atualizacao)}</p>
            <p><span className="text-muted-foreground">Próxima atualização:</span> {fmtDate(cfg.proxima_atualizacao)}</p>
            <p><span className="text-muted-foreground">Atualização automática:</span> {cfg.auto_update_enabled ? "Ativa" : "Inativa"} ({cfg.frequencia}, {String(cfg.horario ?? "").slice(0, 5)})</p>
            <p className="sm:col-span-2 break-all"><span className="text-muted-foreground">Hash da versão:</span> {cfg.ultimo_hash ?? "—"}</p>
          </div>
        </TabsContent>

        <TabsContent value="diferencas" className="space-y-4">
          {!preview ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              Nenhuma comparação carregada. Use “Buscar atualização” ou “Importar JSON manualmente”.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                <p className="text-sm font-medium text-foreground">
                  Arquivo válido · Registros encontrados: {preview.total.toLocaleString("pt-BR")}
                </p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge variant="secondary">Novos: {preview.resumo.novos}</Badge>
                  <Badge variant="secondary">Descrições alteradas: {preview.resumo.alterados}</Badge>
                  <Badge variant="secondary">Alterações hierárquicas: {preview.resumo.hierarquia}</Badge>
                  <Badge variant="secondary">Ausentes: {preview.resumo.ausentes}</Badge>
                  <Badge variant="secondary">Sem alteração: {preview.resumo.sem_alteracao}</Badge>
                  <Badge variant={preview.resumo.erros ? "destructive" : "secondary"}>Erros: {preview.resumo.erros}</Badge>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="outline" onClick={() => setPreview(null)}>Cancelar</Button>
                  <Button onClick={() => aplicar(false)} disabled={busy === "aplicar"} className="gap-2">
                    {busy === "aplicar" && <Loader2 className="h-4 w-4 animate-spin" />} Confirmar importação
                  </Button>
                  {preview.resumo.ausentes > 0 && (
                    <Button variant="destructive" onClick={() => aplicar(true)} disabled={busy === "aplicar"} className="gap-2">
                      <AlertTriangle className="h-4 w-4" /> Aplicar mesmo com muitas ausências
                    </Button>
                  )}
                </div>
              </div>

              <Tabs defaultValue="novos">
                <TabsList className="flex-wrap h-auto">
                  <TabsTrigger value="novos">Novos códigos</TabsTrigger>
                  <TabsTrigger value="alterados">Descrições alteradas</TabsTrigger>
                  <TabsTrigger value="ausentes">Códigos ausentes</TabsTrigger>
                  <TabsTrigger value="hierarquia">Alterações hierárquicas</TabsTrigger>
                  <TabsTrigger value="erros">Erros de validação</TabsTrigger>
                </TabsList>

                <TabsContent value="novos">
                  <DataTable
                    head={["Código", "Descrição", "Hierarquia", "Situação"]}
                    rows={preview.amostras.novos.map((n) => [n.codigo_formatado, n.descricao, n.hierarquia, "Vigente"])}
                  />
                </TabsContent>
                <TabsContent value="alterados">
                  <DataTable
                    head={["Código", "Descrição anterior", "Nova descrição"]}
                    rows={preview.amostras.alterados.map((a) => [a.codigo, a.descricao_anterior, a.descricao_nova])}
                  />
                </TabsContent>
                <TabsContent value="ausentes">
                  <DataTable
                    head={["Código", "Descrição atual", "Situação atual", "Tratamento"]}
                    rows={preview.amostras.ausentes.map((a) => [
                      a.codigo,
                      a.descricao,
                      SITUACAO_LABEL[a.situacao] ?? a.situacao,
                      "Ausente na base vigente — necessita validação de histórico",
                    ])}
                  />
                </TabsContent>
                <TabsContent value="hierarquia">
                  <DataTable
                    head={["Código", "Código pai anterior", "Novo código pai"]}
                    rows={preview.amostras.hierarquia.map((h) => [h.codigo, h.pai_anterior ?? "—", h.pai_novo ?? "—"])}
                  />
                </TabsContent>
                <TabsContent value="erros">
                  <DataTable
                    head={["Linha", "Código", "Tipo", "Mensagem"]}
                    rows={preview.amostras.erros.map((e) => [String(e.linha), e.codigo || "—", e.tipo_erro, e.mensagem])}
                  />
                </TabsContent>
              </Tabs>
            </div>
          )}
        </TabsContent>

        <TabsContent value="historico">
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Versão</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Execução</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Registros</TableHead>
                  <TableHead className="text-right">Novos</TableHead>
                  <TableHead className="text-right">Alterados</TableHead>
                  <TableHead className="text-right">Ausentes</TableHead>
                  <TableHead className="text-right">Erros</TableHead>
                  <TableHead>Início</TableHead>
                  <TableHead>Duração</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center text-muted-foreground py-8">
                      Nenhuma atualização registrada.
                    </TableCell>
                  </TableRow>
                )}
                {versions.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">
                      {v.nome_versao} {v.is_ativa && <Badge variant="secondary" className="ml-1">Ativa</Badge>}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate">{v.origem}</TableCell>
                    <TableCell>{v.tipo_execucao}</TableCell>
                    <TableCell>
                      <Badge variant={v.status === "concluida" ? "secondary" : "destructive"}>
                        {STATUS_LABEL[v.status] ?? v.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{v.quantidade_registros}</TableCell>
                    <TableCell className="text-right">{v.quantidade_novos}</TableCell>
                    <TableCell className="text-right">{v.quantidade_alterados}</TableCell>
                    <TableCell className="text-right">{v.quantidade_ausentes}</TableCell>
                    <TableCell className="text-right">{v.quantidade_erros}</TableCell>
                    <TableCell>{fmtDate(v.iniciado_em)}</TableCell>
                    <TableCell>
                      {v.finalizado_em
                        ? `${Math.max(1, Math.round((new Date(v.finalizado_em).getTime() - new Date(v.iniciado_em).getTime()) / 1000))}s`
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {!v.is_ativa && v.status === "concluida" && (
                        <Button variant="ghost" size="sm" className="gap-1" onClick={() => setRestoreTarget(v.id)}>
                          <Undo2 className="h-4 w-4" /> Restaurar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="produtos" className="space-y-3">
          <Button variant="outline" className="gap-2" onClick={carregarImpactados} disabled={busy === "impactados"}>
            {busy === "impactados" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Atualizar lista
          </Button>
          {impacted && impacted.length > 0 && (
            <p className="text-sm text-destructive">
              Existem produtos vinculados a NCMs ausentes na base vigente. O NCM não é alterado automaticamente.
            </p>
          )}
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>NCM atual</TableHead>
                  <TableHead>Última descrição</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Ação necessária</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!impacted || impacted.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      Nenhum produto impactado carregado.
                    </TableCell>
                  </TableRow>
                )}
                {(impacted ?? []).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell>{p.sku ?? "—"}</TableCell>
                    <TableCell>{p.ncm ?? "—"}</TableCell>
                    <TableCell className="max-w-[280px] truncate">{p.descricao ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="destructive">{SITUACAO_LABEL[p.situacao] ?? p.situacao}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      Revisar a classificação fiscal do produto junto à base oficial vigente.
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="config">
          <div className="rounded-xl border border-border bg-card p-6 space-y-5 max-w-2xl">
            <div className="flex items-center gap-2 text-foreground font-medium">
              <Settings2 className="h-4 w-4 text-primary" /> Fonte oficial e atualização automática
            </div>
            <div className="space-y-2">
              <Label>URL da fonte</Label>
              <Input value={cfg.url_fonte ?? ""} onChange={(e) => setForm((f) => ({ ...f, url_fonte: e.target.value }))} />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-foreground">Ativar atualização automática</p>
                <p className="text-xs text-muted-foreground">Executada no backend, sem intervenção do usuário.</p>
              </div>
              <Switch
                checked={!!cfg.auto_update_enabled}
                onCheckedChange={(v) => setForm((f) => ({ ...f, auto_update_enabled: v }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Frequência</Label>
                <Input value={cfg.frequencia ?? ""} onChange={(e) => setForm((f) => ({ ...f, frequencia: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Horário</Label>
                <Input
                  type="time"
                  value={String(cfg.horario ?? "03:00").slice(0, 5)}
                  onChange={(e) => setForm((f) => ({ ...f, horario: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Tentativas em caso de erro</Label>
                <Input type="number" value={cfg.tentativas ?? 3} onChange={(e) => setForm((f) => ({ ...f, tentativas: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Intervalo entre tentativas (min)</Label>
                <Input
                  type="number"
                  value={cfg.intervalo_tentativas_min ?? 15}
                  onChange={(e) => setForm((f) => ({ ...f, intervalo_tentativas_min: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Limite de redução aceito (%)</Label>
                <Input
                  type="number"
                  value={cfg.limite_reducao_percentual ?? 5}
                  onChange={(e) => setForm((f) => ({ ...f, limite_reducao_percentual: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-foreground">Notificar administradores em caso de falha</p>
              <Switch
                checked={!!cfg.notificar_admins}
                onCheckedChange={(v) => setForm((f) => ({ ...f, notificar_admins: v }))}
              />
            </div>
            <Button onClick={salvarConfig} disabled={busy === "config"} className="gap-2">
              {busy === "config" && <Loader2 className="h-4 w-4 animate-spin" />} Salvar configurações
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!restoreTarget} onOpenChange={(o) => !o && setRestoreTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar versão anterior</DialogTitle>
            <DialogDescription>
              As alterações aplicadas após esta versão serão revertidas. O histórico será preservado e a restauração
              ficará registrada com o seu usuário.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Justificativa</Label>
            <Textarea
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder="Explique o motivo da restauração (mínimo 10 caracteres)"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRestoreTarget(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={restaurar} disabled={busy === "restaurar"} className="gap-2">
              {busy === "restaurar" && <Loader2 className="h-4 w-4 animate-spin" />} Confirmar restauração
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const DataTable = ({ head, rows }: { head: string[]; rows: string[][] }) => (
  <div className="rounded-xl border border-border bg-card overflow-x-auto max-h-[520px] overflow-y-auto">
    <Table>
      <TableHeader>
        <TableRow>
          {head.map((h) => (
            <TableHead key={h}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={head.length} className="text-center text-muted-foreground py-8">
              Nenhum registro nesta categoria.
            </TableCell>
          </TableRow>
        )}
        {rows.map((r, i) => (
          <TableRow key={i}>
            {r.map((c, j) => (
              <TableCell key={j} className="align-top text-sm">{c}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

export default NcmBaseManager;
