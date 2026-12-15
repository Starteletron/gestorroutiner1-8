import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, FileDown, Monitor, Calculator } from "lucide-react";
import {
  DEFAULT_SAAS_CONTRACT,
  SaasContractData,
  generateSaasProposalPdf,
} from "@/lib/saas-contract-template";

type ProposalType = "sistema" | "contabilidade";

interface ProposalItem {
  id: string;
  descricao: string;
  detalhe: string;
  quantidade: number;
  valor: number;
}

const money = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(v) ? v : 0);

const uid = () => Math.random().toString(36).slice(2, 10);

const PRESETS: Record<ProposalType, { label: string; icon: typeof Monitor; escopo: string; items: Omit<ProposalItem, "id">[] }> = {
  sistema: {
    label: "Uso do Sistema",
    icon: Monitor,
    escopo:
      "Disponibilização da plataforma de gestão (licença de uso), implantação, treinamento da equipe, suporte técnico e atualizações contínuas do sistema durante a vigência do contrato.",
    items: [
      { descricao: "Licença de uso da plataforma", detalhe: "Acesso mensal por usuário", quantidade: 1, valor: 0 },
      { descricao: "Implantação e configuração", detalhe: "Parametrização inicial e importação de dados", quantidade: 1, valor: 0 },
      { descricao: "Treinamento da equipe", detalhe: "Sessões online de capacitação", quantidade: 1, valor: 0 },
      { descricao: "Suporte técnico", detalhe: "Atendimento em horário comercial", quantidade: 1, valor: 0 },
    ],
  },
  contabilidade: {
    label: "Serviços Contábeis",
    icon: Calculator,
    escopo:
      "Execução dos serviços de contabilidade, escrituração fiscal, departamento pessoal e atendimento às obrigações acessórias, conforme a legislação vigente e o regime tributário da empresa.",
    items: [
      { descricao: "Honorários contábeis", detalhe: "Escrituração contábil e balancetes mensais", quantidade: 1, valor: 0 },
      { descricao: "Escrituração fiscal", detalhe: "Apuração de tributos e obrigações acessórias", quantidade: 1, valor: 0 },
      { descricao: "Departamento pessoal", detalhe: "Folha de pagamento e eSocial", quantidade: 1, valor: 0 },
      { descricao: "13º honorário", detalhe: "Cobrado no mês de dezembro", quantidade: 1, valor: 0 },
    ],
  },
};

export default function ServiceProposalGenerator() {
  const [tipo, setTipo] = useState<ProposalType>("sistema");
  const [numero, setNumero] = useState(() => `PROP-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`);
  const [emissao, setEmissao] = useState(() => new Date().toISOString().slice(0, 10));
  const [validade, setValidade] = useState("30");

  const [prestador, setPrestador] = useState({ nome: "", cnpj: "", contato: "", email: "" });
  const [cliente, setCliente] = useState({ nome: "", cnpj: "", contato: "", email: "", regime: "" });

  const [escopo, setEscopo] = useState(PRESETS.sistema.escopo);
  const [items, setItems] = useState<ProposalItem[]>(PRESETS.sistema.items.map((i) => ({ ...i, id: uid() })));
  const [periodicidade, setPeriodicidade] = useState("mensal");
  const [desconto, setDesconto] = useState(0);
  const [condicoes, setCondicoes] = useState("Pagamento até o dia 10 de cada mês, via boleto ou PIX.");
  const [observacoes, setObservacoes] = useState("");
  const [contrato, setContrato] = useState<SaasContractData>({ ...DEFAULT_SAAS_CONTRACT });
  const setC = (k: keyof SaasContractData, v: string) => setContrato((d) => ({ ...d, [k]: v }));

  const subtotal = useMemo(() => items.reduce((s, i) => s + (i.quantidade || 0) * (i.valor || 0), 0), [items]);
  const total = Math.max(subtotal - (desconto || 0), 0);

  const applyPreset = (t: ProposalType) => {
    setTipo(t);
    setEscopo(PRESETS[t].escopo);
    setItems(PRESETS[t].items.map((i) => ({ ...i, id: uid() })));
  };

  const updateItem = (id: string, patch: Partial<ProposalItem>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const generatePdf = () => {
    if (!cliente.nome.trim()) {
      toast.error("Informe o nome do cliente");
      return;
    }

    if (tipo === "sistema") {
      generateSaasProposalPdf(
        {
          ...contrato,
          contratanteRazao: cliente.nome || contrato.contratanteRazao,
          contratanteCnpj: cliente.cnpj || contrato.contratanteCnpj,
          contratadaRazao: prestador.nome || contrato.contratadaRazao,
          contratadaCnpj: prestador.cnpj || contrato.contratadaCnpj,
        },
        {
          numero,
          emissaoISO: emissao,
          validadeDias: validade,
          periodicidade,
          condicoes,
          observacoes,
          items: items.map(({ descricao, detalhe, quantidade, valor }) => ({ descricao, detalhe, quantidade, valor })),
          subtotal,
          desconto,
          total,
        },
      );
      toast.success("Proposta gerada");
      return;
    }

    const doc = new jsPDF();
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(30, 58, 95);
    doc.rect(0, 0, pageW, 30, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.text("PROPOSTA DE SERVIÇOS", 14, 14);
    doc.setFontSize(10);
    doc.text(PRESETS[tipo].label.toUpperCase(), 14, 22);
    doc.text(`Nº ${numero}`, pageW - 14, 14, { align: "right" });
    doc.text(new Date(`${emissao}T12:00:00`).toLocaleDateString("pt-BR"), pageW - 14, 22, { align: "right" });

    doc.setTextColor(0, 0, 0);
    let y = 40;
    doc.setFontSize(11);
    doc.text("PRESTADOR", 14, y);
    doc.text("CLIENTE", pageW / 2 + 2, y);
    doc.setFontSize(9);
    const left = [prestador.nome, prestador.cnpj && `CNPJ: ${prestador.cnpj}`, prestador.contato, prestador.email].filter(Boolean) as string[];
    const right = [cliente.nome, cliente.cnpj && `CNPJ: ${cliente.cnpj}`, cliente.regime && `Regime: ${cliente.regime}`, cliente.contato, cliente.email].filter(Boolean) as string[];
    left.forEach((t, i) => doc.text(String(t), 14, y + 6 + i * 5));
    right.forEach((t, i) => doc.text(String(t), pageW / 2 + 2, y + 6 + i * 5));
    y += 6 + Math.max(left.length, right.length) * 5 + 6;

    doc.setFontSize(11);
    doc.text("ESCOPO DOS SERVIÇOS", 14, y);
    doc.setFontSize(9);
    const escopoLines = doc.splitTextToSize(escopo || "-", pageW - 28);
    doc.text(escopoLines, 14, y + 6);
    y += 6 + escopoLines.length * 4.5 + 6;

    autoTable(doc, {
      startY: y,
      head: [["Descrição", "Detalhe", "Qtd", "Valor unit.", "Total"]],
      body: items.map((i) => [
        i.descricao,
        i.detalhe,
        String(i.quantidade),
        money(i.valor),
        money((i.quantidade || 0) * (i.valor || 0)),
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [30, 58, 95] },
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
    });

    let afterY = (doc as any).lastAutoTable.finalY + 8;
    doc.setFontSize(10);
    doc.text(`Subtotal: ${money(subtotal)}`, pageW - 14, afterY, { align: "right" });
    if (desconto > 0) {
      afterY += 5;
      doc.text(`Desconto: -${money(desconto)}`, pageW - 14, afterY, { align: "right" });
    }
    afterY += 6;
    doc.setFontSize(12);
    doc.text(`TOTAL ${periodicidade.toUpperCase()}: ${money(total)}`, pageW - 14, afterY, { align: "right" });

    afterY += 12;
    doc.setFontSize(11);
    doc.text("CONDIÇÕES COMERCIAIS", 14, afterY);
    doc.setFontSize(9);
    const cond = doc.splitTextToSize(
      `${condicoes}\nValidade da proposta: ${validade} dias a partir da emissão.${observacoes ? `\n${observacoes}` : ""}`,
      pageW - 28,
    );
    doc.text(cond, 14, afterY + 6);

    doc.save(`${numero}-${tipo}.pdf`);
    toast.success("Proposta gerada");
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Tipo de proposta</CardTitle>
          <CardDescription>Escolha o modelo — os itens e o escopo são preenchidos automaticamente.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={tipo} onValueChange={(v) => applyPreset(v as ProposalType)}>
            <TabsList className="grid w-full max-w-md grid-cols-2">
              <TabsTrigger value="sistema" className="gap-2">
                <Monitor className="h-4 w-4" /> Uso do Sistema
              </TabsTrigger>
              <TabsTrigger value="contabilidade" className="gap-2">
                <Calculator className="h-4 w-4" /> Contabilidade
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Dados da proposta</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Número</Label>
              <Input value={numero} onChange={(e) => setNumero(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Emissão</Label>
              <Input type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Validade (dias)</Label>
              <Input type="number" value={validade} onChange={(e) => setValidade(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label>Prestador</Label>
              <Input placeholder="Razão social" value={prestador.nome} onChange={(e) => setPrestador({ ...prestador, nome: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>CNPJ</Label>
              <Input value={prestador.cnpj} onChange={(e) => setPrestador({ ...prestador, cnpj: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Contato</Label>
              <Input value={prestador.contato} onChange={(e) => setPrestador({ ...prestador, contato: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input value={prestador.email} onChange={(e) => setPrestador({ ...prestador, email: e.target.value })} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Cliente</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Nome / Razão social *</Label>
              <Input value={cliente.nome} onChange={(e) => setCliente({ ...cliente, nome: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>CNPJ / CPF</Label>
              <Input value={cliente.cnpj} onChange={(e) => setCliente({ ...cliente, cnpj: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Regime tributário</Label>
              <Input value={cliente.regime} onChange={(e) => setCliente({ ...cliente, regime: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Contato</Label>
              <Input value={cliente.contato} onChange={(e) => setCliente({ ...cliente, contato: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input value={cliente.email} onChange={(e) => setCliente({ ...cliente, email: e.target.value })} />
            </div>
          </CardContent>
        </Card>
      </div>

      {tipo === "sistema" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dados da minuta contratual (SaaS)</CardTitle>
            <CardDescription>
              A proposta é gerada no modelo do contrato de licenciamento SaaS, com o investimento na primeira página.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Endereço da contratante</Label>
              <Input value={contrato.contratanteEndereco} onChange={(e) => setC("contratanteEndereco", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Representante da contratante</Label>
              <Input value={contrato.contratanteRepresentante} onChange={(e) => setC("contratanteRepresentante", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>CPF do representante</Label>
              <Input value={contrato.contratanteCpf} onChange={(e) => setC("contratanteCpf", e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Qualificação da contratada</Label>
              <Textarea rows={2} value={contrato.contratadaQualificacao} onChange={(e) => setC("contratadaQualificacao", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Nome do software</Label>
              <Input value={contrato.softwareNome} onChange={(e) => setC("softwareNome", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Cidade</Label>
              <Input value={contrato.cidade} onChange={(e) => setC("cidade", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Data (texto)</Label>
              <Input value={contrato.dataTexto} onChange={(e) => setC("dataTexto", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Foro</Label>
              <Input value={contrato.foro} onChange={(e) => setC("foro", e.target.value)} />
            </div>
          </CardContent>
        </Card>
      )}

      {tipo === "contabilidade" && (
        <Card>
          <CardHeader><CardTitle className="text-base">Escopo dos serviços</CardTitle></CardHeader>
          <CardContent>
            <Textarea rows={4} value={escopo} onChange={(e) => setEscopo(e.target.value)} />
          </CardContent>
        </Card>
      )}


      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Itens da proposta</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setItems((p) => [...p, { id: uid(), descricao: "", detalhe: "", quantidade: 1, valor: 0 }])}
          >
            <Plus className="h-4 w-4 mr-1" /> Item
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="grid gap-2 md:grid-cols-12 items-end border rounded-lg p-3">
              <div className="md:col-span-4 space-y-1.5">
                <Label className="text-xs">Descrição</Label>
                <Input value={item.descricao} onChange={(e) => updateItem(item.id, { descricao: e.target.value })} />
              </div>
              <div className="md:col-span-4 space-y-1.5">
                <Label className="text-xs">Detalhe</Label>
                <Input value={item.detalhe} onChange={(e) => updateItem(item.id, { detalhe: e.target.value })} />
              </div>
              <div className="md:col-span-1 space-y-1.5">
                <Label className="text-xs">Qtd</Label>
                <Input type="number" min={0} value={item.quantidade} onChange={(e) => updateItem(item.id, { quantidade: Number(e.target.value) })} />
              </div>
              <div className="md:col-span-2 space-y-1.5">
                <Label className="text-xs">Valor unit.</Label>
                <Input type="number" min={0} step="0.01" value={item.valor} onChange={(e) => updateItem(item.id, { valor: Number(e.target.value) })} />
              </div>
              <div className="md:col-span-1 flex items-center justify-between gap-2">
                <Badge variant="secondary" className="whitespace-nowrap">{money((item.quantidade || 0) * (item.valor || 0))}</Badge>
                <Button variant="ghost" size="icon" onClick={() => setItems((p) => p.filter((i) => i.id !== item.id))}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
          {items.length === 0 && <p className="text-sm text-muted-foreground">Nenhum item adicionado.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Condições e totais</CardTitle></CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Periodicidade</Label>
              <Select value={periodicidade} onValueChange={setPeriodicidade}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="mensal">Mensal</SelectItem>
                  <SelectItem value="trimestral">Trimestral</SelectItem>
                  <SelectItem value="anual">Anual</SelectItem>
                  <SelectItem value="único">Pagamento único</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Desconto (R$)</Label>
              <Input type="number" min={0} step="0.01" value={desconto} onChange={(e) => setDesconto(Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label>Condições de pagamento</Label>
              <Textarea rows={3} value={condicoes} onChange={(e) => setCondicoes(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Observações</Label>
              <Textarea rows={3} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
            </div>
          </div>

          <div className="rounded-lg border bg-muted/40 p-5 space-y-3 h-fit">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{money(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Desconto</span>
              <span>-{money(desconto)}</span>
            </div>
            <Separator />
            <div className="flex justify-between text-lg font-semibold">
              <span>Total {periodicidade}</span>
              <span className="text-primary">{money(total)}</span>
            </div>
            <Button className="w-full gap-2" onClick={generatePdf}>
              <FileDown className="h-4 w-4" /> Gerar proposta em PDF
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
