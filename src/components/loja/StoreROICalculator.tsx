import { useState, useMemo } from "react";
import {
  Calculator, BarChart3, CheckCircle, Trophy, Settings,
  TrendingUp, DollarSign, Clock, Zap, Droplets, Target,
  Leaf, ArrowRight, Star, ChevronDown
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

interface StoreROICalculatorProps {
  primary: string;
  secondary: string;
  storeName: string;
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const formatNumber = (v: number, d = 1) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: d }).format(v);

/* ===== DATA ===== */

const culturas = [
  { value: "soja_milho", label: "Soja / Milho (Lavoura Temporária)" },
  { value: "frutiferas_cafe", label: "Árvores Frutíferas / Café" },
];

const modelos = [
  {
    id: "t25p", label: "DJI T25P",
    preco: 302049, haDia: 80, custoVarHa: 21.28,
    capacidade: "25L", vazao: "16L/min",
    ideal: ["Propriedades até 100ha", "Iniciantes", "Orçamento limitado"],
  },
  {
    id: "t70p", label: "DJI T70P",
    preco: 437649, haDia: 141.75, custoVarHa: 18.98,
    capacidade: "70L", vazao: "36L/min",
    ideal: ["Propriedades 100-500ha", "Melhor custo-benefício", "Prestadores de serviço"],
  },
  {
    id: "t100", label: "DJI T100",
    preco: 482849, haDia: 141.75, custoVarHa: 18.98,
    capacidade: "100L", vazao: "48L/min",
    ideal: ["Grandes propriedades >500ha", "Frutíferas e café", "Alta capacidade"],
  },
];

const comparativo = [
  {
    metodo: "DJI T100", tipo: "Drone", investimento: "R$ 482.849", custoHa: "R$ 18,98",
    eficiencia: "540 ha/dia",
    pros: ["Sem compactação", "Alta precisão", "Baixo custo"],
    contras: ["Autonomia limitada"],
  },
  {
    metodo: "DJI T70P", tipo: "Drone", investimento: "R$ 437.649", custoHa: "R$ 18,98",
    eficiencia: "540 ha/dia",
    pros: ["Melhor custo-benefício", "Versátil"],
    contras: ["Menor carga"],
  },
  {
    metodo: "DJI T25P", tipo: "Drone", investimento: "R$ 302.049", custoHa: "R$ 21,28",
    eficiencia: "160 ha/dia",
    pros: ["Menor investimento", "Ideal iniciantes"],
    contras: ["Menor capacidade"],
  },
  {
    metodo: "Trator + Pulverizador", tipo: "Tradicional", investimento: "R$ 350.000", custoHa: "R$ 35,00",
    eficiencia: "80-100 ha/dia",
    pros: ["Autonomia ilimitada"],
    contras: ["Compactação 4-7%", "Alto custo/ha", "Depende de janela"],
  },
  {
    metodo: "Avião Agrícola", tipo: "Aviação", investimento: "R$ 1.200.000", custoHa: "R$ 45,00",
    eficiencia: "600-800 ha/dia",
    pros: ["Máxima velocidade"],
    contras: ["Altíssimo custo", "Alta deriva", "Manutenção cara"],
  },
];

const recomendacoes: { cultura: string; faixas: string[] }[] = [
  { cultura: "Soja", faixas: ["T25P", "T25P", "T70P", "T100", "T100"] },
  { cultura: "Milho", faixas: ["T25P", "T25P", "T70P", "T100", "T100"] },
  { cultura: "Arroz", faixas: ["T25P", "T25P", "T70P", "T70P", "T100"] },
  { cultura: "Café", faixas: ["T25P", "T70P", "T100", "T100", "T100"] },
  { cultura: "Cana-de-açúcar", faixas: ["T25P", "T25P", "T70P", "T100", "T100"] },
  { cultura: "Pastagem", faixas: ["T25P", "T25P", "T25P", "T70P", "T100"] },
  { cultura: "Frutíferas", faixas: ["T25P", "T70P", "T100", "T100", "T100"] },
];

const faixaHeaders = ["<10ha", "10-50ha", "50-100ha", "100-500ha", ">500ha"];

const cases = [
  {
    cultura: "Soja", local: "Caiçara/RS", nome: "João Lazarotto", area: "17 hectares",
    desc: "Produtor que utilizava pulverizador de arrasto e migrou para drones. Resultados impressionantes em segurança e eficiência.",
    resultados: ["Redução de 40% nos custos operacionais", "100% redução na exposição a químicos", "+5% produtividade (sem amassamento)", "Aplicação imediata após chuva"],
  },
  {
    cultura: "Milho", local: "Montanha/ES", nome: "Vitor Z. Alves", area: "700 hectares",
    desc: "Produtor de milho e soja que substituiu máquinas terrestres por drones em 2023.",
    resultados: ["93% economia de água (150L → 10L/ha)", "Redução significativa de custos", "Operação rápida após chuva", "Sem perda de janela de aplicação"],
  },
  {
    cultura: "Arroz", local: "Tapes/RS", nome: "", area: "100 hectares",
    desc: "Substituição completa de pulverizadores terrestres por drones para semeadura e pulverização.",
    resultados: ["2-3x mais eficiência que terrestre", "90% economia de água", "+6-8% produtividade", "Custo 50% menor que tratores"],
  },
  {
    cultura: "Pastagem", local: "Marabá/PA", nome: "", area: "200 hectares",
    desc: "Uso 50% próprio e 50% como prestador de serviço com drone T50.",
    resultados: ["ROI em 1,5 anos", "4-5x mais eficiência"],
  },
];

/* ===== TABS ===== */

type TabKey = "calculadora" | "comparativo" | "recomendacoes" | "cases";

const tabs: { key: TabKey; label: string; icon: typeof Calculator }[] = [
  { key: "calculadora", label: "Calculadora ROI", icon: Calculator },
  { key: "comparativo", label: "Comparativo", icon: BarChart3 },
  { key: "recomendacoes", label: "Recomendações", icon: CheckCircle },
  { key: "cases", label: "Cases de Sucesso", icon: Trophy },
];

/* ===== MAIN ===== */

export default function StoreROICalculator({ primary, secondary, storeName }: StoreROICalculatorProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("calculadora");

  // inputs
  const [cultura, setCultura] = useState("soja_milho");
  const [modeloId, setModeloId] = useState("t70p");
  const [precoHa, setPrecoHa] = useState(80);
  const [diasAno, setDiasAno] = useState(120);
  const [areaTotal, setAreaTotal] = useState(500);

  const modelo = modelos.find((m) => m.id === modeloId) || modelos[1];

  const results = useMemo(() => {
    const sel = modelos.find((m) => m.id === modeloId) || modelos[1];
    const receitaDia = sel.haDia * precoHa;
    const custoDia = sel.haDia * sel.custoVarHa;
    const lucroDia = receitaDia - custoDia;
    const receitaAnual = receitaDia * diasAno;
    const custoAnual = custoDia * diasAno;
    const lucroAnual = lucroDia * diasAno;
    const tempoRetorno = lucroAnual > 0 ? sel.preco / lucroAnual : Infinity;
    const roiPrimeiroAno = sel.preco > 0 ? ((lucroAnual - sel.preco) / sel.preco) * 100 + 100 : 0;
    const diasParaRoi = lucroDia > 0 ? sel.preco / lucroDia : Infinity;

    const diasNecessarios = sel.haDia > 0 ? areaTotal / sel.haDia : Infinity;
    const receitaArea = areaTotal * precoHa;
    const custoArea = areaTotal * sel.custoVarHa;
    const lucroArea = receitaArea - custoArea;

    return {
      investimento: sel.preco,
      tempoRetorno,
      lucroAnual,
      receitaAnual,
      custoAnual,
      haDia: sel.haDia,
      custoVarHa: sel.custoVarHa,
      roiPrimeiroAno: Math.max(roiPrimeiroAno, 0),
      diasParaRoi,
      diasNecessarios,
      receitaArea,
      lucroArea,
    };
  }, [modeloId, precoHa, diasAno, areaTotal]);

  const chartData = [
    { name: "Investimento", valor: results.investimento, fill: "#94a3b8" },
    { name: "Receita Anual", valor: results.receitaAnual, fill: primary },
    { name: "Lucro Anual", valor: results.lucroAnual, fill: "#10b981" },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="text-center space-y-3">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
          Modelo de Retorno sobre Investimento (ROI)
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex justify-center gap-1 border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-all whitespace-nowrap ${
              activeTab === tab.key
                ? "border-current"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
            style={activeTab === tab.key ? { color: primary, borderColor: primary } : {}}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Calculadora ROI */}
      {activeTab === "calculadora" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Config */}
          <div className="lg:col-span-4">
            <div className="bg-white rounded-2xl border border-slate-100 p-6 space-y-5">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5" style={{ color: primary }} />
                <h2 className="text-lg font-bold" style={{ color: primary }}>Configuração</h2>
              </div>

              <SelectField label="Tipo de Cultura" value={cultura} onChange={setCultura} options={culturas.map(c => ({ value: c.value, label: c.label }))} />
              <SelectField label="Modelo do Drone" value={modeloId} onChange={setModeloId} options={modelos.map(m => ({ value: m.id, label: m.label }))} />

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Preço por Hectare (R$)</label>
                <input type="number" value={precoHa} onChange={(e) => setPrecoHa(+e.target.value || 0)}
                  className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-slate-400 focus:ring-0 outline-none" />
                <p className="text-xs text-slate-400">Média de mercado: R$ 80-140/ha</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Dias de Trabalho/Ano</label>
                <input type="number" value={diasAno} onChange={(e) => setDiasAno(+e.target.value || 0)}
                  className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-slate-400 focus:ring-0 outline-none" />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Área Total (hectares)</label>
                <input type="number" value={areaTotal} onChange={(e) => setAreaTotal(+e.target.value || 0)}
                  className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-slate-400 focus:ring-0 outline-none" />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <p className="text-xs text-amber-800">
                  <strong>Dica:</strong> O T70P oferece o melhor custo-benefício para propriedades entre 100-500 hectares com ROI de ~1 ano.
                </p>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="lg:col-span-8 space-y-5">
            {/* KPIs */}
            <div className="grid grid-cols-3 gap-4">
              <KPICard label="INVESTIMENTO INICIAL" value={formatCurrency(results.investimento)} color={primary} />
              <KPICard label="TEMPO DE RETORNO" value={results.tempoRetorno === Infinity ? "∞" : `${formatNumber(results.tempoRetorno, 2)} anos`} color="#f59e0b" />
              <KPICard label="LUCRO ANUAL" value={formatCurrency(results.lucroAnual)} color="#10b981" />
            </div>

            {/* Financial Analysis */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="h-5 w-5" style={{ color: primary }} />
                <h3 className="text-lg font-bold" style={{ color: primary }}>Análise Financeira</h3>
              </div>

              {/* Area info */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 mb-5">
                <p className="text-sm font-semibold text-slate-700 mb-3">Para sua área de {formatNumber(areaTotal, 0)} hectares:</p>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Dias necessários:</p>
                    <p className="text-lg font-bold text-slate-800">{formatNumber(results.diasNecessarios)} dias</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Receita potencial:</p>
                    <p className="text-lg font-bold" style={{ color: primary }}>{formatCurrency(results.receitaArea)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Lucro na sua área:</p>
                    <p className="text-lg font-bold text-emerald-600">{formatCurrency(results.lucroArea)}</p>
                  </div>
                </div>
              </div>

              {/* Chart */}
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: number) => formatCurrency(v)} />
                    <Bar dataKey="valor" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Specs */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6">
              <h3 className="text-sm font-semibold text-slate-600 mb-4">Especificações Técnicas</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <SpecCard value={formatNumber(results.haDia)} unit="ha/dia" color={primary} />
                <SpecCard value={`R$ ${formatNumber(results.custoVarHa, 2)}`} unit="Custo Variável/ha" color="#3b82f6" />
                <SpecCard value={`${formatNumber(results.roiPrimeiroAno, 0)}%`} unit="ROI 1º Ano" color="#10b981" />
                <SpecCard value={formatNumber(results.diasParaRoi === Infinity ? 0 : results.diasParaRoi, 0)} unit="Dias para ROI" color="#f59e0b" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Comparativo */}
      {activeTab === "comparativo" && (
        <div className="space-y-6">
          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-800">Comparativo de Métodos de Aplicação</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-100">
                    <th className="text-left px-5 py-3 font-semibold text-slate-600">Método</th>
                    <th className="text-center px-5 py-3 font-semibold text-slate-600">Investimento</th>
                    <th className="text-center px-5 py-3 font-semibold text-slate-600">Custo/ha</th>
                    <th className="text-center px-5 py-3 font-semibold text-slate-600">Eficiência</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-600">Prós</th>
                    <th className="text-left px-5 py-3 font-semibold text-slate-600">Contras</th>
                  </tr>
                </thead>
                <tbody>
                  {comparativo.map((row, i) => (
                    <tr key={i} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">{row.metodo}</p>
                        <p className="text-xs text-slate-400">{row.tipo}</p>
                      </td>
                      <td className="px-5 py-4 text-center text-slate-600">{row.investimento}</td>
                      <td className="px-5 py-4 text-center font-semibold" style={{ color: primary }}>{row.custoHa}</td>
                      <td className="px-5 py-4 text-center text-slate-600">{row.eficiencia}</td>
                      <td className="px-5 py-4">
                        <ul className="text-xs text-slate-600 space-y-0.5">
                          {row.pros.map((p, j) => <li key={j}>✓ {p}</li>)}
                        </ul>
                      </td>
                      <td className="px-5 py-4">
                        <ul className="text-xs text-slate-500 space-y-0.5">
                          {row.contras.map((c, j) => <li key={j}>• {c}</li>)}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Info cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <InfoCard primary={primary} icon={DollarSign} title="Melhor Custo-Benefício"
              items={["Drone: R$ 120.000-220.000", "Trator: R$ 300.000-500.000", "T25P: 80 ha/dia", "T70P/T100: 280 ha/dia"]} />
            <InfoCard primary={primary} icon={Leaf} title="Menos Amassamento"
              items={["EMBRAPA: 4-7% perdas", "Soja: +R$ 360/ha", "Milho: +R$ 520/ha", "Café: +10-15% produção"]} />
            <InfoCard primary={primary} icon={Droplets} title="Economia de Água"
              items={["Drone: 10 L/ha", "Trator: 150 L/ha", "Economia: 90-97%"]} />
          </div>
        </div>
      )}

      {/* Recomendações */}
      {activeTab === "recomendacoes" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-800">Recomendações por Cultura e Tamanho</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-100">
                    <th className="text-left px-5 py-3 font-semibold text-slate-600">Cultura</th>
                    {faixaHeaders.map((h) => (
                      <th key={h} className="text-center px-4 py-3 font-semibold text-slate-600">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recomendacoes.map((row, i) => (
                    <tr key={i} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-5 py-3 font-semibold text-slate-800">{row.cultura}</td>
                      {row.faixas.map((f, j) => (
                        <td key={j} className="text-center px-4 py-3">
                          <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
                            style={{
                              backgroundColor: f === "T100" ? `${primary}15` : f === "T70P" ? "#10b98115" : "#3b82f615",
                              color: f === "T100" ? primary : f === "T70P" ? "#10b981" : "#3b82f6",
                            }}>
                            {f}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Model cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {modelos.map((m) => (
              <div key={m.id} className="bg-white rounded-2xl border border-slate-100 p-5 space-y-3">
                <h4 className="text-lg font-bold" style={{ color: primary }}>{m.label}</h4>
                <p className="text-xs font-semibold text-slate-500 uppercase">Ideal para:</p>
                <ul className="text-sm text-slate-600 space-y-1">
                  {m.ideal.map((it, j) => <li key={j} className="flex items-center gap-1.5"><ArrowRight className="h-3 w-3 shrink-0" style={{ color: primary }} />{it}</li>)}
                </ul>
                <div className="pt-3 border-t border-slate-100 space-y-1 text-sm">
                  <p><span className="text-slate-500">Investimento:</span> <strong>{formatCurrency(m.preco)}</strong></p>
                  <p><span className="text-slate-500">ROI:</span> <strong>{formatNumber(m.preco / ((m.haDia * 80 - m.haDia * m.custoVarHa) * 120), 2)} anos</strong></p>
                  <p><span className="text-slate-500">Eficiência:</span> <strong>{m.haDia} ha/dia</strong></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cases de Sucesso */}
      {activeTab === "cases" && (
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-slate-800">Cases de Sucesso no Brasil</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {cases.map((c, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-100 p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ backgroundColor: `${primary}15`, color: primary }}>
                    {c.cultura}
                  </span>
                  <span className="text-xs text-slate-400">{c.local}</span>
                </div>
                <h4 className="text-base font-bold text-slate-800">
                  {c.nome || c.local} - {c.area}
                </h4>
                <p className="text-sm text-slate-500">{c.desc}</p>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Resultados:</p>
                  <ul className="space-y-1.5">
                    {c.resultados.map((r, j) => (
                      <li key={j} className="flex items-start gap-2 text-sm text-slate-700">
                        <CheckCircle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: primary }} />
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ===== Sub-components ===== */

function KPICard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 text-center">
      <p className="text-2xl sm:text-3xl font-extrabold" style={{ color }}>{value}</p>
      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-2">{label}</p>
    </div>
  );
}

function SpecCard({ value, unit, color }: { value: string; unit: string; color: string }) {
  return (
    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-center">
      <p className="text-2xl font-bold" style={{ color }}>{value}</p>
      <p className="text-xs text-slate-500 mt-1">{unit}</p>
    </div>
  );
}

function SelectField({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-slate-700">{label}</label>
      <div className="relative">
        <select value={value} onChange={(e) => onChange(e.target.value)}
          className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 pr-8 text-sm text-slate-800 focus:border-slate-400 focus:ring-0 outline-none appearance-none">
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
      </div>
    </div>
  );
}

function InfoCard({ primary, icon: Icon, title, items }: {
  primary: string; icon: typeof DollarSign; title: string; items: string[];
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-3">
      <div className="flex items-center gap-2">
        <div className="p-2 rounded-full" style={{ backgroundColor: `${primary}15` }}>
          <Icon className="h-4 w-4" style={{ color: primary }} />
        </div>
        <h4 className="text-sm font-bold text-slate-800">{title}</h4>
      </div>
      <ul className="text-sm text-slate-600 space-y-1">
        {items.map((item, i) => <li key={i}>• {item}</li>)}
      </ul>
    </div>
  );
}
