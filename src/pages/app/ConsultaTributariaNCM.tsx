import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Search, FileSearch, Info, CheckCircle2, XCircle, Database, Loader2, Car, Users, FileText, Landmark, Printer } from "lucide-react";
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
import { supabase } from "@/integrations/supabase/client";
import {
  UFS,
  buscarNcm,
  calcularTributacao,
  formatarNcm,
  type NcmInfo,
  type ResultadoTributario,
} from "@/lib/ncm-tributacao";

type Etapa = "busca" | "ncm" | "resultado";

const db = supabase as any;

interface BaseInfo {
  fonte: string;
  atualizadaEm: string | null;
  versao: string | null;
}

const ConsultaTributariaNCM = () => {
  const navigate = useNavigate();
  const [etapa, setEtapa] = useState<Etapa>("busca");
  const [ncmInput, setNcmInput] = useState("");
  const [uf, setUf] = useState("");
  const [ncm, setNcm] = useState<NcmInfo | null>(null);
  const [ex, setEx] = useState<string>("nenhum");
  const [resultado, setResultado] = useState<ResultadoTributario | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [baseInfo, setBaseInfo] = useState<BaseInfo | null>(null);
  const [situacaoOficial, setSituacaoOficial] = useState<string | null>(null);
  const [tributo, setTributo] = useState<"ipi" | "piscofins" | "desoneracao" | "icms">("ipi");

  const estado = UFS.find((u) => u.sigla === uf);

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getUser();
      if (sessionData.user) {
        const { data: perm } = await db.rpc("can_manage_ncm", { _user_id: sessionData.user.id });
        setCanManage(Boolean(perm));
      }
      const [{ data: cfg }, { data: versao }] = await Promise.all([
        db.from("ncm_source_settings").select("nome_fonte,ultima_atualizacao").limit(1).maybeSingle(),
        db.from("ncm_database_versions").select("nome_versao").eq("is_ativa", true).limit(1).maybeSingle(),
      ]);
      setBaseInfo({
        fonte: cfg?.nome_fonte ?? "Receita Federal – Sistema Classif",
        atualizadaEm: cfg?.ultima_atualizacao ?? null,
        versao: versao?.nome_versao ?? null,
      });
    })();
  }, []);

  const pesquisar = async () => {
    if (!uf) return toast.error("Selecione o estado (UF) da empresa.");
    const codigo = (ncmInput || "").replace(/\D/g, "");
    if (codigo.length !== 8) return toast.error("Digite os 8 dígitos da NCM conforme a TIPI vigente.");

    setBuscando(true);
    try {
      const { data: oficial } = await db
        .from("ncm_official_records")
        .select("*")
        .eq("codigo", codigo)
        .maybeSingle();

      if (oficial) {
        setSituacaoOficial(oficial.situacao);
        const local = buscarNcm(codigo);
        setNcm({
          ncm: oficial.codigo,
          capitulo: `Capítulo ${oficial.capitulo}`,
          posicao: oficial.posicao,
          subposicao: oficial.subposicao,
          item: oficial.descricao_completa || oficial.descricao,
          subitem: oficial.descricao,
          vigenteTipi: oficial.situacao === "VIGENTE",
          exs: local?.exs ?? [],
        });
      } else {
        setSituacaoOficial(null);
        const encontrado = buscarNcm(codigo);
        if (!encontrado) return toast.error("NCM não localizada.");
        setNcm(encontrado);
      }
      setEx("nenhum");
      setEtapa("ncm");
    } finally {
      setBuscando(false);
    }
  };

  const consultar = () => {
    if (!ncm) return;
    setResultado(calcularTributacao(ncm, uf, ex === "nenhum" ? null : ex));
    setEtapa("resultado");
  };

  const voltar = () => {
    if (etapa === "resultado") setEtapa("ncm");
    else if (etapa === "ncm") setEtapa("busca");
    else navigate("/app/ferramentas");
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={voltar} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground font-display">Consulta Tributária por NCM</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Consulte a partir de uma NCM ou a descrição do produto, para obter informações tributárias.
          </p>
        </div>
        {canManage && (
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => navigate("/app/ferramentas/consulta-ncm/base")}
          >
            <Database className="h-4 w-4" /> Gerenciar base de NCM
          </Button>
        )}
      </div>

      {baseInfo && (
        <p className="text-xs text-muted-foreground">
          Fonte da classificação: {baseInfo.fonte} · Base atualizada em:{" "}
          {baseInfo.atualizadaEm
            ? new Date(baseInfo.atualizadaEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
            : "não inicializada"}
          {baseInfo.versao ? ` · Versão ${baseInfo.versao}` : ""}
        </p>
      )}

      {etapa === "busca" && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
          <div className="rounded-xl border border-border bg-card p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>NCM (8 dígitos)</Label>
                <Input
                  value={ncmInput}
                  onChange={(e) => setNcmInput(formatarNcm(e.target.value))}
                  placeholder="Ex.: 88069400"
                  inputMode="numeric"
                  onKeyDown={(e) => e.key === "Enter" && pesquisar()}
                />
              </div>
              <div className="space-y-2">
                <Label>Estado (UF) da empresa</Label>
                <Select value={uf} onValueChange={setUf}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o estado" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {UFS.map((u) => (
                      <SelectItem key={u.sigla} value={u.sigla}>
                        {u.nome} ({u.sigla})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button onClick={pesquisar} disabled={buscando} className="gap-2">
              {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Pesquisar NCM
            </Button>
          </div>

          <aside className="rounded-xl border border-border bg-muted/30 p-5 text-sm text-muted-foreground space-y-3">
            <p className="flex gap-2">
              <Info className="h-4 w-4 mt-0.5 text-primary shrink-0" />
              Para uma pesquisa assertiva, digite os 8 dígitos da NCM conforme a tabela atual da TIPI.
            </p>
            <p className="flex gap-2">
              <Info className="h-4 w-4 mt-0.5 text-primary shrink-0" />
              Com a Consulta Tributária por NCM você poderá consultar IPI, PIS/COFINS, Desoneração da Folha e ICMS.
            </p>
            <p className="flex gap-2">
              <Info className="h-4 w-4 mt-0.5 text-primary shrink-0" />
              Para consulta por NCM com operação interestadual sujeita a ST, cálculo e espelho de DANFE, acesse o Simulador de ICMS ST.
            </p>
          </aside>
        </div>
      )}

      {etapa === "ncm" && ncm && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-5 max-w-3xl">
          <div className="flex items-center gap-3">
            <FileSearch className="h-5 w-5 text-primary" />
            <span className="text-xl font-bold tracking-wide">{ncm.ncm}</span>
            {ncm.vigenteTipi ? (
              <Badge variant="secondary" className="gap-1">
                <CheckCircle2 className="h-3 w-3" /> NCM vigente na TIPI
              </Badge>
            ) : (
              <Badge variant="destructive" className="gap-1">
                <XCircle className="h-3 w-3" /> NCM não vigente
              </Badge>
            )}
            {situacaoOficial && situacaoOficial !== "VIGENTE" && (
              <Badge variant="destructive">
                {situacaoOficial === "REVOGADA" ? "Revogada" : "Ausente na base vigente"}
              </Badge>
            )}
          </div>

          <dl className="space-y-2 text-sm">
            <Linha label="Capítulo" valor={ncm.capitulo} />
            <Linha label="Posição" valor={ncm.posicao} />
            <Linha label="Subposição" valor={ncm.subposicao} />
            <Linha label="Item" valor={ncm.item} />
          </dl>

          {ncm.exs.length > 0 && (
            <div className="space-y-2 max-w-xl">
              <Label>EX (TIPI)</Label>
              <Select value={ex} onValueChange={setEx}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Sem EX</SelectItem>
                  {ncm.exs.map((e) => (
                    <SelectItem key={e.codigo} value={e.codigo}>
                      {e.descricao}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button onClick={consultar} className="gap-2">
            <Search className="h-4 w-4" />
            Consultar
          </Button>
        </div>
      )}

      {etapa === "resultado" && ncm && resultado && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Descrição:{" "}
              <span className="font-semibold text-primary">{formatarNcm(ncm.ncm)}</span>
            </p>
            <Button variant="outline" size="sm" onClick={() => setEtapa("busca")}>
              Nova consulta
            </Button>
          </div>

          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <tbody>
                {[
                  ["Estado selecionado", estado?.nome ?? uf],
                  ["NCM", ncm.ncm],
                  ["Capítulo TIPI", ncm.capitulo],
                  ["Posição TIPI", ncm.posicao],
                  ["Subposição TIPI", ncm.subposicao],
                  ["Subitem TIPI", ncm.subitem],
                ].map(([label, valor]) => (
                  <tr key={label} className="border-b border-border last:border-0">
                    <th className="w-[220px] bg-muted/60 px-4 py-2.5 text-left font-medium text-muted-foreground align-top">
                      {label}:
                    </th>
                    <td className="px-4 py-2.5 text-foreground break-words">
                      {valor?.toString().trim() ? valor : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Institutos / Tributos que podem ser consultados
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TRIBUTOS.map((t) => {
                const ativo = tributo === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTributo(t.id)}
                    className={`flex flex-col items-center justify-center gap-2 rounded-lg border px-3 py-4 transition-colors ${
                      ativo
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    <t.icon className="h-5 w-5" />
                    <span className="text-xs font-medium text-center">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <BlocoTributo
            titulo={TRIBUTOS.find((t) => t.id === tributo)?.label ?? ""}
            subabas={montarSubabas(tributo, resultado)}
          />
        </div>
      )}
    </div>
  );
};

interface Subaba {
  id: string;
  label: string;
  linhas: { descricao: string; baseLegal?: string }[];
}

const montarSubabas = (tributo: string, r: ResultadoTributario): Subaba[] => {
  if (tributo === "ipi") {
    return [
      { id: "aliquota", label: "Alíquota", linhas: [{ descricao: r.ipi.aliquota, baseLegal: r.ipi.baseLegal }] },
      { id: "vigencia", label: "Vigência", linhas: [{ descricao: r.ipi.vigencia, baseLegal: r.ipi.baseLegal }] },
      {
        id: "complementares",
        label: "Informações Complementares",
        linhas: [{ descricao: r.ipi.informacoesComplementares, baseLegal: r.ipi.baseLegal }],
      },
    ];
  }
  if (tributo === "piscofins") {
    const bl = r.pisCofins.baseLegal;
    return [
      { id: "basica", label: "Alíquota Básica", linhas: [{ descricao: r.pisCofins.aliquotaBasica, baseLegal: bl }] },
      { id: "zero", label: "Alíquota Zero", linhas: [{ descricao: r.pisCofins.aliquotaZero, baseLegal: bl }] },
      {
        id: "diferenciada",
        label: "Alíquota Diferenciada",
        linhas: [{ descricao: r.pisCofins.aliquotaDiferenciada, baseLegal: bl }],
      },
      { id: "regime", label: "Regime de Tributação", linhas: [{ descricao: r.pisCofins.regime, baseLegal: bl }] },
      {
        id: "condicoes",
        label: "Condições",
        linhas: [
          { descricao: `Remetente: ${r.pisCofins.condicoesRemetente}`, baseLegal: bl },
          { descricao: `Destinatário: ${r.pisCofins.condicoesDestinatario}`, baseLegal: bl },
        ],
      },
      { id: "cst", label: "CST de Saída", linhas: [{ descricao: r.pisCofins.cstSaida, baseLegal: bl }] },
      { id: "suspensao", label: "Suspensão", linhas: [{ descricao: r.pisCofins.suspensao, baseLegal: bl }] },
      {
        id: "complementares",
        label: "Informações Complementares",
        linhas: [{ descricao: r.pisCofins.informacoesComplementares, baseLegal: bl }],
      },
    ];
  }
  if (tributo === "desoneracao") {
    const bl = r.desoneracaoFolha.baseLegal;
    return [
      {
        id: "sujeicao",
        label: "Sujeição",
        linhas: [{ descricao: r.desoneracaoFolha.sujeito ? "Sujeito à desoneração da folha" : "Não sujeito à desoneração da folha", baseLegal: bl }],
      },
      { id: "aliquota", label: "Alíquota", linhas: [{ descricao: r.desoneracaoFolha.aliquota, baseLegal: bl }] },
    ];
  }
  const bl = r.icms.baseLegal;
  return [
    { id: "interna", label: "Alíquota Interna", linhas: [{ descricao: r.icms.aliquotaInterna, baseLegal: bl }] },
    { id: "diferenciada", label: "Alíquota Diferenciada", linhas: [{ descricao: r.icms.aliquotaDiferenciada, baseLegal: bl }] },
    {
      id: "base-reduzida",
      label: "Base Reduzida",
      linhas: [
        { descricao: `ICMS próprio: ${r.icms.baseReduzidaPropria}`, baseLegal: bl },
        { descricao: `ICMS-ST: ${r.icms.baseReduzidaSt}`, baseLegal: bl },
      ],
    },
    { id: "diferimento", label: "Diferimento", linhas: [{ descricao: r.icms.diferimento, baseLegal: bl }] },
    { id: "fcp", label: "Fundo de Combate à Pobreza", linhas: [{ descricao: r.icms.fcp, baseLegal: bl }] },
    { id: "isencao", label: "Isenção", linhas: [{ descricao: r.icms.isencao, baseLegal: bl }] },
    { id: "nao-incidencia", label: "Não Incidência", linhas: [{ descricao: r.icms.naoIncidencia, baseLegal: bl }] },
    {
      id: "st",
      label: "Substituição Tributária",
      linhas: [
        {
          descricao: r.icms.st.sujeito
            ? `Sujeito à ST — CEST ${r.icms.st.cest} / MVA original ${r.icms.st.mvaOriginal}`
            : "Não sujeito à substituição tributária",
          baseLegal: bl,
        },
      ],
    },
    { id: "suspensao", label: "Suspensão", linhas: [{ descricao: r.icms.suspensao, baseLegal: bl }] },
    {
      id: "complementares",
      label: "Informações Complementares",
      linhas: [{ descricao: r.icms.informacoesComplementares, baseLegal: bl }],
    },
  ];
};

const BlocoTributo = ({ titulo, subabas }: { titulo: string; subabas: Subaba[] }) => {
  const [ativa, setAtiva] = useState(subabas[0]?.id);
  useEffect(() => {
    setAtiva(subabas[0]?.id);
  }, [titulo, subabas.length]);

  const atual = subabas.find((s) => s.id === ativa) ?? subabas[0];

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between bg-primary px-4 py-2.5">
        <span className="text-sm font-semibold text-primary-foreground">{titulo}</span>
        <Button
          variant="secondary"
          size="sm"
          className="gap-2"
          onClick={() => window.print()}
        >
          <Printer className="h-4 w-4" /> Imprimir
        </Button>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-border px-4 pt-3">
        {subabas.map((s) => {
          const ativo = s.id === atual?.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setAtiva(s.id)}
              className={`-mb-px border-b-2 pb-2 text-sm transition-colors ${
                ativo
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {atual && (
        <div className="p-4">
          <div className="overflow-hidden rounded-lg border border-border">
            <div className="bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">
              {titulo} — {atual.label}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/60 text-left text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Descrição</th>
                  <th className="w-[45%] px-4 py-2 font-medium">Base Legal</th>
                </tr>
              </thead>
              <tbody>
                {atual.linhas.map((l, i) => (
                  <tr key={i} className="border-t border-border align-top">
                    <td className="px-4 py-2.5 text-foreground break-words">
                      {l.descricao?.trim() ? l.descricao : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-primary break-words">
                      {l.baseLegal?.trim() ? l.baseLegal : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};


const TRIBUTOS = [
  { id: "ipi" as const, label: "IPI", icon: Car },
  { id: "piscofins" as const, label: "PIS/COFINS", icon: Users },
  { id: "desoneracao" as const, label: "Desoneração da Folha", icon: FileText },
  { id: "icms" as const, label: "ICMS", icon: Landmark },
];

const Linha = ({ label, valor }: { label: string; valor?: string }) => (
  <tr className="border-b border-border last:border-0">
    <th className="w-[240px] bg-muted/60 px-4 py-2.5 text-left align-top font-medium text-muted-foreground">
      {label}:
    </th>
    <td className="px-4 py-2.5 text-foreground break-words">{valor?.trim() ? valor : "—"}</td>
  </tr>
);

export default ConsultaTributariaNCM;
