import { useMemo, useState } from "react";
import {
  ArrowRight,
  Clock,
  Info,
  Search,
  Star,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import UfCombobox from "./UfCombobox";
import {
  findRule,
  MERCADORIAS,
  Mercadoria,
  TIPOS_OPERACAO,
  UF_INFO,
  UFS,
  icmsStore,
  searchRules,
  useIcmsStore,
  IcmsRule,
} from "@/lib/icms-interstate";

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

interface Props {
  usuario: string;
  empresa?: string | null;
}

export default function ConsultaTab({ usuario, empresa }: Props) {
  const { base, historico, favoritos } = useIcmsStore();
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [mercadoria, setMercadoria] = useState<Mercadoria | "Não Informado">("Nacional");
  const [operacao, setOperacao] = useState<string>("Venda");
  const [resultado, setResultado] = useState<IcmsRule | null>(null);
  const [busca, setBusca] = useState("");

  const sugestoes = useMemo(() => {
    if (busca.trim().length < 1) return [];
    return searchRules(base.regras.filter((r) => r.status === "Vigente"), busca).slice(0, 6);
  }, [busca, base.regras]);

  const consultar = (
    o = origem,
    d = destino,
    m: Mercadoria = (mercadoria === "Não Informado" ? "Nacional" : mercadoria) as Mercadoria
  ) => {
    if (!o || !d) {
      toast.error("Informe o estado de origem e o de destino.");
      return;
    }
    if (o === d) {
      toast.error("Operação interna: origem e destino não podem ser a mesma UF.");
      return;
    }
    const regra = findRule(base.regras, o, d, m);
    if (!regra) {
      toast.error("Nenhuma regra encontrada para essa combinação.");
      return;
    }
    setResultado(regra);
    setOrigem(o);
    setDestino(d);
    setMercadoria(m);
    icmsStore.registrarConsulta({
      usuario,
      empresa,
      ufOrigem: o,
      ufDestino: d,
      mercadoria: m,
      operacao,
      aliquota: regra.aliquota,
      versao: base.versao,
    });
  };

  const isFav =
    resultado &&
    favoritos.some(
      (f) =>
        f.ufOrigem === resultado.ufOrigem &&
        f.ufDestino === resultado.ufDestino &&
        f.mercadoria === resultado.mercadoria
    );

  return (
    <div className="space-y-6">
      {/* Pesquisa livre */}
      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder='Pesquisa inteligente: "SP para MA", "SP-MA", "São Paulo Maranhão", "7%", "Importada", "Resolução 13"...'
              className="pl-9"
            />
          </div>
          {sugestoes.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sugestoes.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setBusca("");
                    setMercadoria(s.mercadoria);
                    consultar(s.ufOrigem, s.ufDestino, s.mercadoria);
                  }}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm hover:border-primary/50 hover:bg-accent transition-colors text-left"
                >
                  <span className="flex items-center gap-2 font-medium">
                    {s.ufOrigem} <ArrowRight className="h-3 w-3 text-muted-foreground" />{" "}
                    {s.ufDestino}
                    <span className="text-xs text-muted-foreground">{s.mercadoria}</span>
                  </span>
                  <Badge variant="secondary">{s.aliquota}%</Badge>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Formulário */}
        <Card className="lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Consulta</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Estado de origem</Label>
              <UfCombobox value={origem} onChange={setOrigem} />
            </div>
            <div className="space-y-2">
              <Label>Estado de destino</Label>
              <UfCombobox value={destino} onChange={setDestino} />
            </div>
            <div className="space-y-2">
              <Label>Origem da mercadoria</Label>
              <Select
                value={mercadoria}
                onValueChange={(v) => setMercadoria(v as Mercadoria | "Não Informado")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Nacional">Mercadoria Nacional</SelectItem>
                  <SelectItem value="Importada">Mercadoria Importada</SelectItem>
                  <SelectItem value="Nacional com Conteúdo de Importação">
                    Nacional com Conteúdo de Importação
                  </SelectItem>
                  <SelectItem value="Não Informado">Não Informado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo de operação</Label>
              <Select value={operacao} onValueChange={setOperacao}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_OPERACAO.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={() => consultar()}>
              <Search className="mr-2 h-4 w-4" /> Consultar
            </Button>
          </CardContent>
        </Card>

        {/* Resultado */}
        <div className="lg:col-span-2 space-y-6">
          {resultado ? (
            <Card className="overflow-hidden">
              <div className="bg-primary/5 border-b border-border p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {UF_INFO[resultado.ufOrigem].nome}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                      <span className="font-medium text-foreground">
                        {UF_INFO[resultado.ufDestino].nome}
                      </span>
                    </div>
                    <div className="mt-2 text-5xl font-bold text-primary font-display">
                      {resultado.aliquota}%
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground max-w-xl">
                      {resultado.explicacao}
                    </p>
                  </div>
                  <Button
                    variant={isFav ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      const added = icmsStore.toggleFavorito({
                        ufOrigem: resultado.ufOrigem,
                        ufDestino: resultado.ufDestino,
                        mercadoria: resultado.mercadoria,
                        operacao,
                        aliquota: resultado.aliquota,
                      });
                      toast.success(added ? "Adicionado aos favoritos" : "Removido dos favoritos");
                    }}
                  >
                    <Star className={`mr-2 h-4 w-4 ${isFav ? "fill-current" : ""}`} />
                    {isFav ? "Favorito" : "Favoritar"}
                  </Button>
                </div>
              </div>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <tbody>
                    {[
                      ["Origem", `${resultado.ufOrigem} — ${UF_INFO[resultado.ufOrigem].nome}`],
                      ["Destino", `${resultado.ufDestino} — ${UF_INFO[resultado.ufDestino].nome}`],
                      ["Região de origem", resultado.regiaoOrigem],
                      ["Região de destino", resultado.regiaoDestino],
                      ["Tipo da mercadoria", resultado.mercadoria],
                      ["Tipo de operação", operacao],
                      ["Alíquota interestadual", `${resultado.aliquota}%`],
                      ["Fundamento legal", resultado.fundamento],
                      [
                        "Vigência",
                        `${resultado.vigenciaInicio}${
                          resultado.vigenciaFim ? ` até ${resultado.vigenciaFim}` : " (sem termo final)"
                        }`,
                      ],
                      ["Última atualização", resultado.ultimaAtualizacao],
                      ["Versão da base", resultado.versao],
                    ].map(([k, v], i) => (
                      <tr key={k} className={i % 2 ? "bg-muted/40" : ""}>
                        <td className="w-56 px-6 py-2.5 text-muted-foreground">{k}</td>
                        <td className="px-6 py-2.5 font-medium">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {resultado.link && (
                  <div className="px-6 py-3 border-t border-border">
                    <a
                      href={resultado.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center text-sm text-primary hover:underline"
                    >
                      Consultar legislação <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
                <Separator />
                <div className="p-6 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-500" /> Observações tributárias
                  </div>
                  <ul className="space-y-1.5 text-sm text-muted-foreground">
                    {resultado.observacoes.map((o) => (
                      <li key={o} className="flex gap-2">
                        <span className="text-primary">•</span>
                        {o}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full">
              <CardContent className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-muted-foreground gap-2 p-8">
                <Info className="h-8 w-8" />
                <p className="text-sm">
                  Selecione origem e destino (ou use a pesquisa inteligente) para ver a alíquota
                  interestadual, o fundamento legal e as observações.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Consultas recentes */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4" /> Consultas recentes
              </CardTitle>
            </CardHeader>
            <CardContent>
              {historico.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma consulta realizada ainda.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {historico.slice(0, 6).map((h) => (
                    <button
                      key={h.id}
                      onClick={() => consultar(h.ufOrigem, h.ufDestino, h.mercadoria)}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm hover:border-primary/50 hover:bg-accent transition-colors"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {h.ufOrigem} <ArrowRight className="h-3 w-3 text-muted-foreground" />{" "}
                        {h.ufDestino}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge variant="secondary">{h.aliquota}%</Badge>
                        <span className="text-xs text-muted-foreground">
                          {fmtDateTime(h.data)}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
