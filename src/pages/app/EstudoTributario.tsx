import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  ArrowLeft, 
  Calculator, 
  Info, 
  CheckCircle2, 
  AlertCircle, 
  PieChart, 
  TrendingUp, 
  TrendingDown,
  Plus,
  Trash2,
  Package
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Regime = "simples" | "real" | "presumido";

interface SimplesNacionalTable {
  range: [number, number];
  nominalRate: number;
  deduction: number;
}

interface ProductItem {
  id: string;
  ncm_sh: string;
  cst: string;
  cfop: string;
  un: string;
  qtde: number;
  preco_un: number;
  desconto: number;
  bc_icms: number;
  perc_icms: number;
  perc_ipi: number;
  preco_compra_un?: number;
  perc_icms_compra?: number;
  perc_ipi_compra?: number;
}

const SIMPLES_TABLES: Record<string, SimplesNacionalTable[]> = {
  "I": [
    { range: [0, 180000], nominalRate: 0.04, deduction: 0 },
    { range: [180000.01, 360000], nominalRate: 0.073, deduction: 5940 },
    { range: [360000.01, 720000], nominalRate: 0.095, deduction: 13860 },
    { range: [720000.01, 1800000], nominalRate: 0.107, deduction: 22500 },
    { range: [1800000.01, 3600000], nominalRate: 0.143, deduction: 87300 },
    { range: [3600000.01, 4800000], nominalRate: 0.19, deduction: 378000 },
  ],
  "II": [
    { range: [0, 180000], nominalRate: 0.045, deduction: 0 },
    { range: [180000.01, 360000], nominalRate: 0.078, deduction: 5940 },
    { range: [360000.01, 720000], nominalRate: 0.1, deduction: 13860 },
    { range: [720000.01, 1800000], nominalRate: 0.112, deduction: 22500 },
    { range: [1800000.01, 3600000], nominalRate: 0.147, deduction: 85500 },
    { range: [3600000.01, 4800000], nominalRate: 0.3, deduction: 720000 },
  ],
  "III": [
    { range: [0, 180000], nominalRate: 0.06, deduction: 0 },
    { range: [180000.01, 360000], nominalRate: 0.112, deduction: 9360 },
    { range: [360000.01, 720000], nominalRate: 0.135, deduction: 17640 },
    { range: [720000.01, 1800000], nominalRate: 0.16, deduction: 35640 },
    { range: [1800000.01, 3600000], nominalRate: 0.21, deduction: 125640 },
    { range: [3600000.01, 4800000], nominalRate: 0.33, deduction: 648000 },
  ],
  "IV": [
    { range: [0, 180000], nominalRate: 0.045, deduction: 0 },
    { range: [180000.01, 360000], nominalRate: 0.09, deduction: 8100 },
    { range: [360000.01, 720000], nominalRate: 0.102, deduction: 12420 },
    { range: [720000.01, 1800000], nominalRate: 0.14, deduction: 39780 },
    { range: [1800000.01, 3600000], nominalRate: 0.22, deduction: 183780 },
    { range: [3600000.01, 4800000], nominalRate: 0.33, deduction: 828000 },
  ],
  "V": [
    { range: [0, 180000], nominalRate: 0.155, deduction: 0 },
    { range: [180000.01, 360000], nominalRate: 0.18, deduction: 4500 },
    { range: [360000.01, 720000], nominalRate: 0.195, deduction: 9900 },
    { range: [720000.01, 1800000], nominalRate: 0.205, deduction: 17100 },
    { range: [1800000.01, 3600000], nominalRate: 0.23, deduction: 62100 },
    { range: [3600000.01, 4800000], nominalRate: 0.305, deduction: 540000 },
  ],
};

const EstudoTributario = () => {
  const navigate = useNavigate();
  const [regime, setRegime] = useState<Regime>("simples");
  const [manualFaturamento, setManualFaturamento] = useState<number>(0);
  const [useItems, setUseItems] = useState<boolean>(false);
  
  // Product items state
  const [items, setItems] = useState<ProductItem[]>([
    {
      id: crypto.randomUUID(),
      ncm_sh: "",
      cst: "",
      cfop: "",
      un: "",
      qtde: 0,
      preco_un: 0,
      desconto: 0,
      bc_icms: 0,
      perc_icms: 18,
      perc_ipi: 0,
      preco_compra_un: 0,
      perc_icms_compra: 0,
      perc_ipi_compra: 0,
    }
  ]);

  // Simples Nacional states
  const [rbt12, setRbt12] = useState<number>(0);
  const [anexo, setAnexo] = useState<string>("I");
  
  // Shared ICMS/IPI states
  const [aliquotaIcms, setAliquotaIcms] = useState<number>(18);
  const [reducaoBaseIcms, setReducaoBaseIcms] = useState<number>(0);
  const [cargaAlvoIcms, setCargaAlvoIcms] = useState<number>(0);
  const [creditoIcms, setCreditoIcms] = useState<number>(0);
  const [aliquotaIpi, setAliquotaIpi] = useState<number>(0);
  const [creditoIpi, setCreditoIpi] = useState<number>(0);
  
  // Lucro Real states
  const [despesasCreditoPisCofins, setDespesasCreditoPisCofins] = useState<number>(0);
  const [valorCompra, setValorCompra] = useState<number>(0);
  const [manualPisCofinsCredit, setManualPisCofinsCredit] = useState<boolean>(false);
  const [creditoPisManual, setCreditoPisManual] = useState<number>(0);
  const [creditoCofinsManual, setCreditoCofinsManual] = useState<number>(0);

  const addItem = () => {
    setItems([
      ...items,
      {
        id: crypto.randomUUID(),
        ncm_sh: "",
        cst: "",
        cfop: "",
        un: "",
        qtde: 0,
        preco_un: 0,
        desconto: 0,
        bc_icms: 0,
        perc_icms: 18,
        perc_ipi: 0,
        preco_compra_un: 0,
        perc_icms_compra: 0,
        perc_ipi_compra: 0,
      }
    ]);
  };

  const removeItem = (id: string) => {
    if (items.length === 1) {
      toast.error("É necessário ter pelo menos um item.");
      return;
    }
    setItems(items.filter(item => item.id !== id));
  };

  const updateItem = (id: string, field: keyof ProductItem, value: string | number) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        
        // Auto-calculate BC ICMS when qty or price changes, unless BC was manually set to something else
        // We assume if it was 0 or equal to the previous product, we should update it
        if (field === "qtde" || field === "preco_un") {
          updatedItem.bc_icms = updatedItem.qtde * updatedItem.preco_un;
        }
        
        return updatedItem;
      }
      return item;
    }));
  };


  const itemTotals = useMemo(() => {
    return items.reduce((acc, item) => {
      const precoTotal = item.qtde * item.preco_un;
      const vlrIcms = (item.bc_icms * item.perc_icms) / 100;
      const vlrIpi = (precoTotal - item.desconto) * (item.perc_ipi / 100);
      
      const precoCompraTotal = item.qtde * (item.preco_compra_un || 0);
      const vlrIcmsCredito = precoCompraTotal * ((item.perc_icms_compra || 0) / 100);
      const vlrIpiCredito = precoCompraTotal * ((item.perc_ipi_compra || 0) / 100);
      
      return {
        totalFaturamento: acc.totalFaturamento + precoTotal,
        totalIcmsDebito: acc.totalIcmsDebito + vlrIcms,
        totalIpiDebito: acc.totalIpiDebito + vlrIpi,
        totalBcIcms: acc.totalBcIcms + item.bc_icms,
        totalCreditoIcms: acc.totalCreditoIcms + vlrIcmsCredito,
        totalCreditoIpi: acc.totalCreditoIpi + vlrIpiCredito,
        totalCompra: acc.totalCompra + precoCompraTotal,
      };
    }, { 
      totalFaturamento: 0, 
      totalIcmsDebito: 0, 
      totalIpiDebito: 0, 
      totalBcIcms: 0, 
      totalCreditoIcms: 0, 
      totalCreditoIpi: 0,
      totalCompra: 0
    });
  }, [items]);

  // Sync credits when items change
  React.useEffect(() => {
    if (useItems) {
      setCreditoIcms(Number(itemTotals.totalCreditoIcms.toFixed(2)));
      setCreditoIpi(Number(itemTotals.totalCreditoIpi.toFixed(2)));
      setValorCompra(Number(itemTotals.totalCompra.toFixed(2)));
    }
  }, [useItems, itemTotals.totalCreditoIcms, itemTotals.totalCreditoIpi, itemTotals.totalCompra]);

  const faturamento = useItems ? itemTotals.totalFaturamento : manualFaturamento;

  const handleCargaAlvoChange = (val: number) => {
    setCargaAlvoIcms(val);
    if (aliquotaIcms > 0) {
      const reducao = (1 - (val / aliquotaIcms)) * 100;
      setReducaoBaseIcms(Number(reducao.toFixed(4)));
    }
  };

  const handleReducaoBaseChange = (val: number) => {
    setReducaoBaseIcms(val);
    if (aliquotaIcms > 0) {
      const carga = aliquotaIcms * (1 - (val / 100));
      setCargaAlvoIcms(Number(carga.toFixed(4)));
    }
  };

  const handleAliquotaIcmsChange = (val: number) => {
    setAliquotaIcms(val);
    if (val > 0 && cargaAlvoIcms > 0) {
      const reducao = (1 - (cargaAlvoIcms / val)) * 100;
      setReducaoBaseIcms(Number(reducao.toFixed(4)));
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const results = useMemo(() => {
    let icms = 0, ipi = 0, pis = 0, cofins = 0, simples = 0;
    let icmsDebito = 0, ipiDebito = 0, pisDebito = 0, cofinsDebito = 0;
    let pisCredit = 0, cofinsCredit = 0;
    let effectiveRate = 0;

    if (regime === "simples") {
      const table = SIMPLES_TABLES[anexo];
      const range = table.find(r => rbt12 <= r.range[1]) || table[table.length - 1];
      
      if (rbt12 === 0) {
        effectiveRate = range.nominalRate;
      } else {
        effectiveRate = (rbt12 * range.nominalRate - range.deduction) / rbt12;
      }
      
      simples = faturamento * effectiveRate;
    } else if (regime === "real") {
      // ICMS
      if (useItems) {
        icmsDebito = itemTotals.totalIcmsDebito;
        // Since creditoIcms is already synced from itemTotals, we just use it
        icms = Math.max(0, icmsDebito - creditoIcms);
      } else {
        const baseReduzida = faturamento * (1 - reducaoBaseIcms / 100);
        icmsDebito = baseReduzida * (aliquotaIcms / 100);
        icms = Math.max(0, icmsDebito - creditoIcms);
      }

      // IPI
      if (useItems) {
        ipiDebito = itemTotals.totalIpiDebito;
        // Since creditoIpi is already synced from itemTotals, we just use it
        ipi = Math.max(0, ipiDebito - creditoIpi);
      } else {
        ipiDebito = faturamento * (aliquotaIpi / 100);
        ipi = Math.max(0, ipiDebito - creditoIpi);
      }

      // PIS/COFINS (Non-cumulative)
      pisDebito = faturamento * 0.0165;
      cofinsDebito = faturamento * 0.076;
      
      const currentValorCompra = valorCompra; // Already synced if useItems is true
      const baseCreditos = despesasCreditoPisCofins + currentValorCompra;
      pisCredit = manualPisCofinsCredit ? creditoPisManual : baseCreditos * 0.0165;
      cofinsCredit = manualPisCofinsCredit ? creditoCofinsManual : baseCreditos * 0.076;
      
      pis = Math.max(0, pisDebito - pisCredit);
      cofins = Math.max(0, cofinsDebito - cofinsCredit);
    } else if (regime === "presumido") {
      // ICMS
      if (useItems) {
        icmsDebito = itemTotals.totalIcmsDebito;
      } else {
        const baseReduzida = faturamento * (1 - reducaoBaseIcms / 100);
        icmsDebito = baseReduzida * (aliquotaIcms / 100);
      }
      icms = Math.max(0, icmsDebito - creditoIcms);

      // IPI
      if (useItems) {
        ipiDebito = itemTotals.totalIpiDebito;
      } else {
        ipiDebito = faturamento * (aliquotaIpi / 100);
      }
      ipi = Math.max(0, ipiDebito - creditoIpi);

      // PIS/COFINS (Cumulative)
      pisDebito = faturamento * 0.0065;
      cofinsDebito = faturamento * 0.03;
      
      pis = pisDebito; 
      cofins = cofinsDebito; 
    }

    const total = simples + icms + ipi + pis + cofins;
    const totalDebitos = icmsDebito + ipiDebito + pisDebito + cofinsDebito + simples;
    
    const combinedCreditoIcms = creditoIcms;
    const combinedCreditoIpi = creditoIpi;
    const combinedValorCompra = valorCompra;
    
    const totalCreditos = (regime === "simples" ? 0 : combinedCreditoIcms + combinedCreditoIpi + 
      (regime === "real" ? (manualPisCofinsCredit ? creditoPisManual + creditoCofinsManual : (despesasCreditoPisCofins + combinedValorCompra) * (0.0165 + 0.076)) : 0));

    return {
      icms, ipi, pis, cofins, simples, total,
      icmsDebito, ipiDebito, pisDebito, cofinsDebito,
      pisCredit, cofinsCredit,
      totalDebitos, totalCreditos,
      combinedCreditoIcms, combinedCreditoIpi,
      effectiveRate: faturamento > 0 ? total / faturamento : effectiveRate
    };
  }, [
    regime, faturamento, rbt12, anexo, aliquotaIcms, reducaoBaseIcms, cargaAlvoIcms,
    creditoIcms, aliquotaIpi, creditoIpi, despesasCreditoPisCofins, valorCompra,
    manualPisCofinsCredit, creditoPisManual, creditoCofinsManual, useItems, itemTotals
  ]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-[1400px] mx-auto pb-12">
      <div className="flex items-center gap-4 px-4">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => navigate("/app/ferramentas")}
          className="rounded-full"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-foreground font-display">Estudo Tributário</h1>
          <p className="text-muted-foreground">Compare regimes e simule a carga tributária com base em itens ou faturamento total.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 px-4">
        <div className="xl:col-span-3 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Calculator className="h-5 w-5 text-primary" />
                    Configurações da Operação
                  </CardTitle>
                  <CardDescription>Defina como deseja realizar o cálculo</CardDescription>
                </div>
                <div className="flex items-center gap-2 bg-muted p-1 rounded-lg">
                  <Button 
                    variant={!useItems ? "default" : "ghost"} 
                    size="sm"
                    onClick={() => setUseItems(false)}
                    className="text-xs h-8"
                  >
                    Faturamento Manual
                  </Button>
                  <Button 
                    variant={useItems ? "default" : "ghost"} 
                    size="sm"
                    onClick={() => setUseItems(true)}
                    className="text-xs h-8"
                  >
                    Detalhamento por Itens
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="regime">Regime Tributário</Label>
                  <Select value={regime} onValueChange={(v: Regime) => setRegime(v)}>
                    <SelectTrigger id="regime">
                      <SelectValue placeholder="Selecione o regime" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="simples">Simples Nacional</SelectItem>
                      <SelectItem value="real">Lucro Real</SelectItem>
                      <SelectItem value="presumido">Lucro Presumido</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {!useItems ? (
                  <div className="space-y-2">
                    <Label htmlFor="faturamento">Faturamento da Operação (Venda)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                      <Input 
                        id="faturamento" 
                        type="number" 
                        className="pl-9" 
                        value={manualFaturamento || ""} 
                        onChange={(e) => setManualFaturamento(Number(e.target.value))}
                        placeholder="0,00"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Faturamento Total (Itens)</Label>
                      <div className="h-10 px-3 py-2 rounded-md border border-input bg-muted/50 font-bold flex items-center">
                        {formatCurrency(itemTotals.totalFaturamento)}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Total ICMS (Itens)</Label>
                      <div className="h-10 px-3 py-2 rounded-md border border-input bg-emerald-50 text-emerald-700 font-bold flex items-center">
                        {formatCurrency(itemTotals.totalIcmsDebito)}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Total IPI (Itens)</Label>
                      <div className="h-10 px-3 py-2 rounded-md border border-input bg-orange-50 text-orange-700 font-bold flex items-center">
                        {formatCurrency(itemTotals.totalIpiDebito)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {useItems && (
                <div className="space-y-4 pt-4 border-t">
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Package className="h-4 w-4 text-primary" />
                      Itens da Operação
                    </h3>
                    <Button size="sm" onClick={addItem} className="h-8">
                      <Plus className="h-4 w-4 mr-1" /> Add Item
                    </Button>
                  </div>
                  
                  <div className="overflow-x-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/50 text-[10px] uppercase tracking-wider">
                          <TableHead rowSpan={2} className="w-[120px] border-r">Item/NCM</TableHead>
                          <TableHead rowSpan={2} className="w-[60px] text-center border-r">Qtde</TableHead>
                          <TableHead colSpan={4} className="text-center border-r bg-emerald-50/50">Venda (Saída)</TableHead>
                          <TableHead colSpan={4} className="text-center bg-blue-50/50">Compra (Entrada)</TableHead>
                          <TableHead rowSpan={2} className="w-[40px] border-l"></TableHead>
                        </TableRow>
                        <TableRow className="bg-muted/30 text-[9px] uppercase tracking-tight">
                          <TableHead className="text-center border-r px-1">Preço Un</TableHead>
                          <TableHead className="text-center border-r px-1">BC ICMS</TableHead>
                          <TableHead className="text-center border-r px-1">% ICMS</TableHead>
                          <TableHead className="text-center border-r px-1">% IPI</TableHead>
                          <TableHead className="text-center border-r px-1">Preço Un</TableHead>
                          <TableHead className="text-center border-r px-1">% ICMS</TableHead>
                          <TableHead className="text-center border-r px-1">% IPI</TableHead>
                          <TableHead className="text-center px-1">Créditos</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((item) => (
                          <TableRow key={item.id} className="hover:bg-muted/10">
                            <TableCell className="p-1 border-r">
                              <Input 
                                placeholder="NCM"
                                value={item.ncm_sh}
                                onChange={(e) => updateItem(item.id, "ncm_sh", e.target.value)}
                                className="h-7 text-[10px] px-1"
                              />
                            </TableCell>
                            <TableCell className="p-1 border-r">
                              <Input 
                                type="number"
                                value={item.qtde || ""}
                                onChange={(e) => updateItem(item.id, "qtde", parseFloat(e.target.value) || 0)}
                                className="h-7 text-[10px] text-center px-1"
                              />
                            </TableCell>
                            
                            {/* Venda columns */}
                            <TableCell className="p-1 border-r bg-emerald-50/10">
                              <Input 
                                type="number"
                                value={item.preco_un || ""}
                                onChange={(e) => updateItem(item.id, "preco_un", parseFloat(e.target.value) || 0)}
                                className="h-7 text-[10px] text-right px-1"
                                placeholder="0.00"
                              />
                            </TableCell>
                            <TableCell className="p-1 border-r bg-emerald-50/10">
                              <Input 
                                type="number"
                                value={item.bc_icms || ""}
                                onChange={(e) => updateItem(item.id, "bc_icms", parseFloat(e.target.value) || 0)}
                                className="h-7 text-[10px] text-right px-1"
                                placeholder="0.00"
                              />
                            </TableCell>
                            <TableCell className="p-1 border-r bg-emerald-50/10">
                              <div className="flex flex-col gap-0.5">
                                <Input 
                                  type="number"
                                  value={item.perc_icms || ""}
                                  onChange={(e) => updateItem(item.id, "perc_icms", parseFloat(e.target.value) || 0)}
                                  className="h-7 text-[10px] text-center px-1"
                                  placeholder="18"
                                />
                                <span className="text-[8px] text-center text-muted-foreground">ICMS</span>
                              </div>
                            </TableCell>
                            <TableCell className="p-1 border-r bg-emerald-50/10">
                              <div className="flex flex-col gap-0.5">
                                <Input 
                                  type="number"
                                  value={item.perc_ipi || ""}
                                  onChange={(e) => updateItem(item.id, "perc_ipi", parseFloat(e.target.value) || 0)}
                                  className="h-7 text-[10px] text-center px-1"
                                  placeholder="0"
                                />
                                <span className="text-[8px] text-center text-muted-foreground">IPI</span>
                              </div>
                            </TableCell>
                            
                            {/* Compra columns */}
                            <TableCell className="p-1 border-r bg-blue-50/10">
                              <Input 
                                type="number"
                                value={item.preco_compra_un || ""}
                                onChange={(e) => updateItem(item.id, "preco_compra_un", parseFloat(e.target.value) || 0)}
                                className="h-7 text-[10px] text-right px-1"
                                placeholder="0.00"
                              />
                            </TableCell>
                            <TableCell className="p-1 border-r bg-blue-50/10">
                              <div className="flex flex-col gap-0.5">
                                <Input 
                                  type="number"
                                  value={item.perc_icms_compra || ""}
                                  onChange={(e) => updateItem(item.id, "perc_icms_compra", parseFloat(e.target.value) || 0)}
                                  className="h-7 text-[10px] text-center px-1"
                                  placeholder="0"
                                />
                                <span className="text-[8px] text-center text-muted-foreground">ICMS</span>
                              </div>
                            </TableCell>
                            <TableCell className="p-1 bg-blue-50/10">
                              <div className="flex flex-col gap-0.5">
                                <Input 
                                  type="number"
                                  value={item.perc_ipi_compra || ""}
                                  onChange={(e) => updateItem(item.id, "perc_ipi_compra", parseFloat(e.target.value) || 0)}
                                  className="h-7 text-[10px] text-center px-1"
                                  placeholder="0"
                                />
                                <span className="text-[8px] text-center text-muted-foreground">IPI</span>
                              </div>
                            </TableCell>
                            <TableCell className="p-1 bg-blue-100/20 text-center border-l">
                              <div className="flex flex-col text-[8px] font-medium text-blue-700">
                                <span>{formatCurrency((item.qtde * (item.preco_compra_un || 0)) * ((item.perc_icms_compra || 0) / 100))} (ICMS)</span>
                                <span>{formatCurrency((item.qtde * (item.preco_compra_un || 0)) * ((item.perc_ipi_compra || 0) / 100))} (IPI)</span>
                              </div>
                            </TableCell>
                            <TableCell className="p-1 border-l text-center">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => removeItem(item.id)}
                                className="h-6 w-6 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              <Tabs value={regime} className="w-full">
                <TabsContent value="simples" className="space-y-4 mt-0 border-t pt-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="anexo">Anexo do Simples</Label>
                      <Select value={anexo} onValueChange={setAnexo}>
                        <SelectTrigger id="anexo">
                          <SelectValue placeholder="Selecione o anexo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="I">Anexo I (Comércio)</SelectItem>
                          <SelectItem value="II">Anexo II (Indústria)</SelectItem>
                          <SelectItem value="III">Anexo III (Serviços)</SelectItem>
                          <SelectItem value="IV">Anexo IV (Serviços)</SelectItem>
                          <SelectItem value="V">Anexo V (Serviços)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rbt12" className="flex items-center gap-2">
                        RBT12 (Últimos 12 meses)
                        <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                        <Input 
                          id="rbt12" 
                          type="number" 
                          className="pl-9" 
                          value={rbt12 || ""} 
                          onChange={(e) => setRbt12(Number(e.target.value))}
                          placeholder="0,00"
                        />
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="real" className="space-y-6 mt-0 border-t pt-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <h4 className="font-semibold text-sm uppercase tracking-wider text-primary">ICMS</h4>
                      {!useItems && (
                        <>
                          <div className="space-y-2">
                            <Label>ICMS (%)</Label>
                            <Input 
                              type="number" 
                              value={aliquotaIcms} 
                              onChange={(e) => handleAliquotaIcmsChange(Number(e.target.value))}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label>Carga Alvo (%)</Label>
                              <Input 
                                type="number" 
                                value={cargaAlvoIcms} 
                                onChange={(e) => handleCargaAlvoChange(Number(e.target.value))}
                                placeholder="Ex: 12"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Redução de Base (%)</Label>
                              <Input 
                                type="number" 
                                value={reducaoBaseIcms} 
                                onChange={(e) => handleReducaoBaseChange(Number(e.target.value))}
                              />
                            </div>
                          </div>
                        </>
                      )}
                      <div className="space-y-2">
                        <Label>Crédito de ICMS (Entrada)</Label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                          <Input 
                            type="number" 
                            className="pl-9" 
                            value={creditoIcms || ""} 
                            onChange={(e) => setCreditoIcms(Number(e.target.value))}
                            disabled={useItems}
                          />
                        </div>
                        {useItems && (
                          <p className="text-[10px] text-emerald-600 font-medium">
                            Calculado automaticamente a partir dos itens.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h4 className="font-semibold text-sm uppercase tracking-wider text-primary">IPI</h4>
                      {!useItems && (
                        <div className="space-y-2">
                          <Label>IPI (%)</Label>
                          <Input 
                            type="number" 
                            value={aliquotaIpi} 
                            onChange={(e) => setAliquotaIpi(Number(e.target.value))}
                          />
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label>Crédito de IPI</Label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                          <Input 
                            type="number" 
                            className="pl-9" 
                            value={creditoIpi || ""} 
                            onChange={(e) => setCreditoIpi(Number(e.target.value))}
                            disabled={useItems}
                          />
                        </div>
                        {useItems && (
                          <p className="text-[10px] text-orange-600 font-medium">
                            Calculado automaticamente a partir dos itens.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 border-t pt-4">
                    <h4 className="font-semibold text-sm uppercase tracking-wider text-primary">PIS/COFINS (Não Cumulativo)</h4>
                    <div className="flex items-center space-x-2 mb-4">
                      <input 
                        type="checkbox" 
                        id="manual-pis-cofins" 
                        checked={manualPisCofinsCredit} 
                        onChange={(e) => setManualPisCofinsCredit(e.target.checked)}
                        className="rounded border-input text-primary focus:ring-ring"
                      />
                      <Label htmlFor="manual-pis-cofins" className="cursor-pointer">Informar créditos manualmente</Label>
                    </div>

                    {!manualPisCofinsCredit ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Valor da Compra (Insumos/Mercadorias)</Label>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                            <Input 
                              type="number" 
                              className="pl-9" 
                              value={useItems ? itemTotals.totalCompra : (valorCompra || "")} 
                              onChange={(e) => setValorCompra(Number(e.target.value))}
                              placeholder="0,00"
                              disabled={useItems}
                            />
                          </div>
                          {useItems && (
                            <p className="text-[10px] text-muted-foreground">
                              Calculado automaticamente a partir dos itens.
                            </p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label>Outras Despesas Creditáveis</Label>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                            <Input 
                              type="number" 
                              className="pl-9" 
                              value={despesasCreditoPisCofins || ""} 
                              onChange={(e) => setDespesasCreditoPisCofins(Number(e.target.value))}
                              placeholder="0,00"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Crédito de PIS</Label>
                          <Input 
                            type="number" 
                            value={creditoPisManual} 
                            onChange={(e) => setCreditoPisManual(Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Crédito de COFINS</Label>
                          <Input 
                            type="number" 
                            value={creditoCofinsManual} 
                            onChange={(e) => setCreditoCofinsManual(Number(e.target.value))}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="presumido" className="space-y-6 mt-0 border-t pt-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <h4 className="font-semibold text-sm uppercase tracking-wider text-primary">ICMS</h4>
                      {!useItems && (
                        <>
                          <div className="space-y-2">
                            <Label>ICMS (%)</Label>
                            <Input 
                              type="number" 
                              value={aliquotaIcms} 
                              onChange={(e) => handleAliquotaIcmsChange(Number(e.target.value))}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label>Carga Alvo (%)</Label>
                              <Input 
                                type="number" 
                                value={cargaAlvoIcms} 
                                onChange={(e) => handleCargaAlvoChange(Number(e.target.value))}
                                placeholder="Ex: 12"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Redução de Base (%)</Label>
                              <Input 
                                type="number" 
                                value={reducaoBaseIcms} 
                                onChange={(e) => handleReducaoBaseChange(Number(e.target.value))}
                              />
                            </div>
                          </div>
                        </>
                      )}
                      <div className="space-y-2">
                        <Label>Crédito de ICMS (Entrada)</Label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                          <Input 
                            type="number" 
                            className="pl-9" 
                            value={creditoIcms || ""} 
                            onChange={(e) => setCreditoIcms(Number(e.target.value))}
                            disabled={useItems}
                          />
                        </div>
                        {useItems && (
                          <p className="text-[10px] text-emerald-600 font-medium">
                            Calculado automaticamente a partir dos itens.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h4 className="font-semibold text-sm uppercase tracking-wider text-primary">IPI</h4>
                      {!useItems && (
                        <div className="space-y-2">
                          <Label>IPI (%)</Label>
                          <Input 
                            type="number" 
                            value={aliquotaIpi} 
                            onChange={(e) => setAliquotaIpi(Number(e.target.value))}
                          />
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label>Crédito de IPI</Label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-muted-foreground text-sm">R$</span>
                          <Input 
                            type="number" 
                            className="pl-9" 
                            value={creditoIpi || ""} 
                            onChange={(e) => setCreditoIpi(Number(e.target.value))}
                            disabled={useItems}
                          />
                        </div>
                        {useItems && (
                          <p className="text-[10px] text-orange-600 font-medium">
                            Calculado automaticamente a partir dos itens.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="border-primary/20 bg-primary/5">
            <CardHeader>
              <CardTitle className="text-xl flex items-center justify-between">
                Resumo
                <PieChart className="h-5 w-5 text-primary" />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total de Débitos</span>
                  <span className="font-medium text-destructive">{formatCurrency(results.totalDebitos)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total de Créditos</span>
                  <span className="font-medium text-success">{formatCurrency(results.totalCreditos)}</span>
                </div>
                <div className="h-px bg-border my-4" />
                <div className="flex justify-between items-end">
                  <div>
                    <span className="text-xs uppercase font-bold text-muted-foreground">Total a Pagar</span>
                    <p className="text-3xl font-bold text-foreground">{formatCurrency(results.total)}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 mt-6">
                <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Tributos</h4>
                
                {regime === "simples" ? (
                  <div className="flex justify-between items-center p-3 rounded-lg bg-card border">
                    <span className="font-medium">Simples</span>
                    <span className="font-bold">{formatCurrency(results.simples)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between items-center p-3 rounded-lg bg-card border">
                      <div className="flex flex-col">
                        <span className="font-medium text-xs">ICMS</span>
                        <span className="text-[10px] text-muted-foreground">Déb: {formatCurrency(results.icmsDebito)} | Cré: {formatCurrency(results.combinedCreditoIcms)}</span>
                      </div>
                      <span className="font-bold text-sm">{formatCurrency(results.icms)}</span>
                    </div>
                    <div className="flex justify-between items-center p-3 rounded-lg bg-card border">
                      <div className="flex flex-col">
                        <span className="font-medium text-xs">IPI</span>
                        <span className="text-[10px] text-muted-foreground">Déb: {formatCurrency(results.ipiDebito)} | Cré: {formatCurrency(results.combinedCreditoIpi)}</span>
                      </div>
                      <span className="font-bold text-sm">{formatCurrency(results.ipi)}</span>
                    </div>
                    <div className="flex justify-between items-center p-3 rounded-lg bg-card border">
                      <div className="flex flex-col">
                        <span className="font-medium text-xs">PIS</span>
                        <span className="text-[10px] text-muted-foreground">
                          Aliq: {regime === "real" ? "1,65%" : "0,65%"} | Déb: {formatCurrency(results.pisDebito)}
                        </span>
                      </div>
                      <span className="font-bold text-sm">{formatCurrency(results.pis)}</span>
                    </div>
                    <div className="flex justify-between items-center p-3 rounded-lg bg-card border">
                      <div className="flex flex-col">
                        <span className="font-medium text-xs">COFINS</span>
                        <span className="text-[10px] text-muted-foreground">
                          Aliq: {regime === "real" ? "7,60%" : "3,00%"} | Déb: {formatCurrency(results.cofinsDebito)}
                        </span>
                      </div>
                      <span className="font-bold text-sm">{formatCurrency(results.cofins)}</span>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
            <CardFooter>
              <Button className="w-full gap-2" onClick={() => toast.success("Simulação salva!")}>
                <CheckCircle2 className="h-4 w-4" />
                Salvar
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>

      <Card className="mx-4">
        <CardHeader>
          <CardTitle className="text-xl flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Análise Comparativa
          </CardTitle>
          <CardDescription>Resumo em outros regimes</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {["simples", "real", "presumido"].map((r) => {
              let totalTax = 0;
              if (r === "simples") {
                const table = SIMPLES_TABLES[anexo];
                const range = table.find(range => rbt12 <= range.range[1]) || table[table.length - 1];
                const rate = rbt12 === 0 ? range.nominalRate : (rbt12 * range.nominalRate - range.deduction) / rbt12;
                totalTax = faturamento * rate;
              } else if (r === "real") {
                const icmsDeb = useItems ? itemTotals.totalIcmsDebito : (faturamento * (1 - reducaoBaseIcms / 100)) * (aliquotaIcms / 100);
                const ipiDeb = useItems ? itemTotals.totalIpiDebito : faturamento * (aliquotaIpi / 100);
                
                const combinedCredIcms = creditoIcms + (useItems ? itemTotals.totalCreditoIcms : 0);
                const combinedCredIpi = creditoIpi + (useItems ? itemTotals.totalCreditoIpi : 0);
                const currentValCompra = useItems ? itemTotals.totalCompra : valorCompra;
                const baseCreditos = despesasCreditoPisCofins + currentValCompra;
                
                totalTax = Math.max(0, icmsDeb - combinedCredIcms) + Math.max(0, ipiDeb - combinedCredIpi) + 
                          Math.max(0, (faturamento * 0.0165) - (manualPisCofinsCredit ? creditoPisManual : baseCreditos * 0.0165)) +
                          Math.max(0, (faturamento * 0.076) - (manualPisCofinsCredit ? creditoCofinsManual : baseCreditos * 0.076));
              } else if (r === "presumido") {
                const icmsDeb = useItems ? itemTotals.totalIcmsDebito : (faturamento * (1 - reducaoBaseIcms / 100)) * (aliquotaIcms / 100);
                const ipiDeb = useItems ? itemTotals.totalIpiDebito : faturamento * (aliquotaIpi / 100);
                
                const combinedCredIcms = creditoIcms + (useItems ? itemTotals.totalCreditoIcms : 0);
                const combinedCredIpi = creditoIpi + (useItems ? itemTotals.totalCreditoIpi : 0);
                
                totalTax = Math.max(0, icmsDeb - combinedCredIcms) + Math.max(0, ipiDeb - combinedCredIpi) + (faturamento * 0.0365);
              }

              const isCurrent = regime === r;
              return (
                <div key={r} className={cn("p-6 rounded-xl border transition-all", isCurrent ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card")}>
                  <div className="flex justify-between items-start mb-4">
                    <span className="text-xs font-bold uppercase text-muted-foreground">{r}</span>
                    {isCurrent && <CheckCircle2 className="h-4 w-4 text-primary" />}
                  </div>
                  <p className="text-2xl font-bold">{formatCurrency(totalTax)}</p>
                  <Button variant={isCurrent ? "default" : "outline"} size="sm" className="w-full mt-6" onClick={() => setRegime(r as Regime)}>
                    {isCurrent ? "Selecionado" : "Ver Detalhes"}
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default EstudoTributario;