import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Download, Upload, FileSpreadsheet, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  companyId: string;
  warehouses: { id: string; nome: string }[];
  onImported: () => void;
}

const STATUS_MAP: Record<string, string> = {
  "disponivel": "disponivel",
  "disponível": "disponivel",
  "uso_interno": "uso_interno",
  "uso interno": "uso_interno",
  "interno": "uso_interno",
  "avariado": "avariado",
  "avaria": "avariado",
  "defeito": "avariado",
  "indisponivel": "indisponivel",
  "indisponível": "indisponivel",
};

interface ParsedRow {
  serial_number: string;
  product_name: string;
  product_id?: string;
  status: string;
  source_branch_name: string;
  warehouse_name: string;
  motivo: string;
  observacoes: string;
  error?: string;
}

const norm = (v: any) => String(v ?? "").trim();

export default function StandaloneSerialsImportDialog({ open, onOpenChange, companyId, warehouses, onImported }: Props) {
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState(false);

  const downloadTemplate = async (withData = false) => {
    // Buscar modelos reais para colocar nas instruções
    const { data: models } = await supabase.from("product_models" as any).select("id, name").eq("company_id", companyId);
    const modelList = ((models as any[]) || []).map(m => m.name);
    const modelMap = new Map(((models as any[]) || []).map((m: any) => [m.id, m.name]));

    // Buscar filiais
    const { data: branches } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
    const branchMap = new Map((branches || []).map((b: any) => [b.id, b.nome_fantasia || b.razao_social]));
    const branchList = ["Matriz", ...(branches || []).map((b: any) => b.nome_fantasia || b.razao_social)];

    const header = ["numero_serie", "nome_produto", "modelo", "status", "unidade", "armazem", "motivo", "observacoes"];
    
    let dataRows = [];
    if (withData) {
      // Buscar SNs atuais
      const { data: sns } = await (supabase
        .from("standalone_serials" as any)
        .select("*")
        .eq("company_id", companyId) as any);
      
      if (sns && sns.length > 0) {
        dataRows = sns.map((s: any) => [
          s.serial_number,
          s.product_name,
          s.product_id ? modelMap.get(s.product_id) || "" : "",
          s.status,
          s.source_branch_id ? branchMap.get(s.source_branch_id) || "Matriz" : "Matriz",
          warehouses.find(w => w.id === s.warehouse_id)?.nome || "",
          s.motivo || "",
          s.observacoes || ""
        ]);
      }
    }

    if (dataRows.length === 0) {
      dataRows = [
        ["SN-000123", "Módulo controlador X1", modelList[0] || "", "disponivel", "Matriz", warehouses[0]?.nome || "Armazém Principal", "", "Peça nova"],
        ["SN-000124", "Módulo controlador X1", modelList[1] || modelList[0] || "Modelo A", "uso_interno", branchList[1] || "Matriz", warehouses[0]?.nome || "Armazém Principal", "Uso em bancada de testes", ""],
        ["SN-000125", "Fonte 24V", "", "avariado", "Matriz", "", "Queimado no transporte", "Aguardando descarte"],
        ["SN-000126", "Fonte 24V", "", "indisponivel", "Matriz", "", "Aguardando conferência", ""],
      ];
    }

    const ws = XLSX.utils.aoa_to_sheet([header, ...dataRows]);
    ws["!cols"] = [{ wch: 18 }, { wch: 32 }, { wch: 20 }, { wch: 14 }, { wch: 22 }, { wch: 34 }, { wch: 30 }];
    const info = XLSX.utils.aoa_to_sheet([
      ["Instruções de preenchimento"],
      [""],
      ["numero_serie", "Obrigatório. Número de série único por empresa."],
      ["nome_produto", "Obrigatório. Nome/descrição do item."],
      ["modelo", "Opcional. Nome exato de um modelo de produto cadastrado."],
      ["status", "disponivel | uso_interno | avariado | indisponivel (se vazio, será disponivel)."],
      ["unidade", "Opcional. 'Matriz' ou nome exato de uma filial."],
      ["armazem", "Opcional. Deve ser o nome exato de um armazém cadastrado."],
      ["motivo", "Obrigatório quando o status for uso_interno, avariado ou indisponivel."],
      ["observacoes", "Opcional."],
      [""],
      ["Unidades (Filiais) cadastradas:"],
      ...branchList.map(b => [b]),
      [""],
      ["Armazéns cadastrados:"],
      ...warehouses.map((w) => [w.nome]),
      [""],
      ["Modelos cadastrados (Copie exatamente o nome):"],
      ...modelList.map(m => [m]),
    ]);
    info["!cols"] = [{ wch: 24 }, { wch: 70 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SNs");
    XLSX.utils.book_append_sheet(wb, info, "Instruções");

    // Adicionar abas de suporte ANTES de aplicar validações
    const dvSheetsToAppend: { name: string; ws: XLSX.WorkSheet; hidden: boolean }[] = [];
    
    // 1. Validação de Modelos (Coluna C)
    if (modelList.length > 0) {
      const dvSheetName = "ListaModelos";
      const dvWs = XLSX.utils.aoa_to_sheet(modelList.map(m => [m]));
      dvSheetsToAppend.push({ name: dvSheetName, ws: dvWs, hidden: true });
      
      if (!ws["!dataValidation"]) ws["!dataValidation"] = [];
      ws["!dataValidation"].push({
        sqref: "C2:C1000",
        type: "list",
        formula1: `${dvSheetName}!$A$1:$A$${modelList.length}`
      });
    }

    // 2. Validação de Status (Coluna D)
    const statusOptions = ["disponivel", "uso_interno", "avariado", "indisponivel"];
    const dvStatusSheetName = "ListaStatus";
    const dvStatusWs = XLSX.utils.aoa_to_sheet(statusOptions.map(s => [s]));
    dvSheetsToAppend.push({ name: dvStatusSheetName, ws: dvStatusWs, hidden: true });
    
    if (!ws["!dataValidation"]) ws["!dataValidation"] = [];
    ws["!dataValidation"].push({
      sqref: "D2:D1000",
      type: "list",
      formula1: `${dvStatusSheetName}!$A$1:$A$${statusOptions.length}`
    });

    // 3. Validação de Armazéns (Coluna E)
    if (warehouses.length > 0) {
      const dvWarehouseSheetName = "ListaArmazens";
      const dvWarehouseWs = XLSX.utils.aoa_to_sheet(warehouses.map(w => [w.nome]));
      dvSheetsToAppend.push({ name: dvWarehouseSheetName, ws: dvWarehouseWs, hidden: true });
      
      if (!ws["!dataValidation"]) ws["!dataValidation"] = [];
      ws["!dataValidation"].push({
        sqref: "E2:E1000",
        type: "list",
        formula1: `${dvWarehouseSheetName}!$A$1:$A$${warehouses.length}`
      });
    }

    // Adicionar as abas ao workbook
    dvSheetsToAppend.forEach(dv => {
      XLSX.utils.book_append_sheet(wb, dv.ws, dv.name);
    });

    // Configurar visibilidade das abas
    if (!wb.Workbook) wb.Workbook = {};
    if (!wb.Workbook.Sheets) wb.Workbook.Sheets = [];
    
    // As abas são referenciadas pelo índice no array wb.SheetNames ou por nome
    // Para XLSX, 'Hidden: 1' oculta a aba.
    wb.Workbook.Sheets = wb.SheetNames.map(name => {
      const isSupportSheet = dvSheetsToAppend.some(dv => dv.name === name);
      return {
        name,
        Hidden: isSupportSheet ? 1 : 0
      };
    });

    const fileName = withData ? "atualizacao-sn.xlsx" : "modelo-importacao-sn.xlsx";
    XLSX.writeFile(wb, fileName);
  };

  const handleFile = async (file: File) => {
    try {
      const { data: models } = await supabase.from("product_models" as any).select("id, name").eq("company_id", companyId);
      const modelMap = new Map(((models as any[]) || []).map((m: any) => [m.name.toLowerCase().trim(), m.id]));
      const modelList = ((models as any[]) || []).map((m: any) => m.name);

      const { data: branches } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      const branchMap = new Map((branches || []).map((b: any) => [(b.nome_fantasia || b.razao_social || "").toLowerCase().trim(), b.id]));

      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json: any[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });
      const seen = new Set<string>();
      const parsed: ParsedRow[] = json.map((r) => {
        const get = (...keys: string[]) => {
          for (const k of Object.keys(r)) {
            const kn = k.toLowerCase().trim().replace(/\s+/g, "_");
            if (keys.includes(kn)) return norm(r[k]);
          }
          return "";
        };
        // Normalização agressiva do SN para comparação
        const serial = get("numero_serie", "número_de_série", "numero_de_serie", "sn", "serial", "serial_number");
        const product = get("nome_produto", "produto", "nome_do_produto", "product_name");
        const modelName = get("modelo", "model", "product_model").toLowerCase().trim();
        const rawStatus = get("status", "situacao", "situação").toLowerCase();
        const status = rawStatus ? (STATUS_MAP[rawStatus] || "") : "disponivel";
        const source_branch_name = get("unidade", "filial", "empresa", "branch");
        const warehouse_name = get("armazem", "armazém", "warehouse");
        const motivo = get("motivo", "motivo_uso", "motivo_avaria");
        const observacoes = get("observacoes", "observações", "obs");

        const product_id = modelName ? modelMap.get(modelName) : undefined;

        let error: string | undefined;
        if (!serial) error = "Número de série vazio";
        else if (seen.has(serial.trim().toLowerCase())) error = "Número de série duplicado na planilha";
        // If overwriting, product name/id might already exist in DB, so we don't strictly require it here if not provided
        else if (!overwriteDuplicates && !product && !product_id) error = "Nome do produto ou Modelo é obrigatório";
        else if (modelName && !product_id) error = `Modelo não encontrado: ${modelName}`;
        else if (!status) error = `Status inválido: ${rawStatus}`;
        else if (status !== "disponivel" && !motivo) error = "Motivo obrigatório para uso interno, avaria ou indisponibilidade";
        else if (source_branch_name && source_branch_name.toLowerCase() !== "matriz" && !branchMap.has(source_branch_name.toLowerCase()))
          error = `Unidade não encontrada: ${source_branch_name}`;
        else if (warehouse_name && !warehouses.some((w) => w.nome.toLowerCase() === warehouse_name.toLowerCase()))
          error = `Armazém não encontrado: ${warehouse_name}`;

        if (serial) seen.add(serial.trim().toLowerCase());
        return { 
          serial_number: serial.trim(), 
          product_name: product || (modelName ? modelList.find(m => m.toLowerCase().trim() === modelName) : ""), 
          product_id, 
          status, 
          source_branch_name,
          warehouse_name, 
          motivo, 
          observacoes, 
          error 
        };
      }).filter((r) => r.serial_number); // Only require serial number to exist

      setRows(parsed);
      setFileName(file.name);
      if (!parsed.length) toast({ title: "Planilha vazia", description: "Nenhuma linha encontrada.", variant: "destructive" });
    } catch (e: any) {
      toast({ title: "Erro ao ler a planilha", description: e.message, variant: "destructive" });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const validRows = rows.filter((r) => !r.error);
  const invalidCount = rows.length - validRows.length;

  const doImport = async () => {
    if (!validRows.length) return;
    setImporting(true);
    try {
      const { data: branches } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      const branchMap = new Map((branches || []).map((b: any) => [(b.nome_fantasia || b.razao_social || "").toLowerCase().trim(), b.id]));

      // 1. Antes de importar, verificar quais SNs já existem para dar um feedback preciso
      const serialsToImport = validRows.map(r => String(r.serial_number).trim());
      const { data: existingSns } = await (supabase
        .from("standalone_serials" as any)
        .select("serial_number")
        .eq("company_id", companyId)
        .in("serial_number", serialsToImport) as any);
      
      const existingSet = new Set((existingSns || []).map((s: any) => String(s.serial_number).trim()));

      const payload = validRows.map((r) => {
        const item: any = {
          company_id: companyId,
          serial_number: String(r.serial_number).trim(),
          status: r.status,
          source_branch_id: r.source_branch_name && r.source_branch_name.toLowerCase() !== "matriz" 
            ? branchMap.get(r.source_branch_name.toLowerCase().trim()) || null 
            : null,
          warehouse_id: warehouses.find((w) => w.nome.toLowerCase() === r.warehouse_name.toLowerCase())?.id || null,
          motivo: r.status === "disponivel" ? null : r.motivo,
          observacoes: r.observacoes || null,
          anexos: [],
          created_by: user?.id || null,
          updated_at: new Date().toISOString() // Forçar atualização do timestamp para sabermos que foi "importado/atualizado"
        };
        
        if (r.product_name) item.product_name = String(r.product_name).trim();
        if (r.product_id) item.product_id = r.product_id;
        
        return item;
      });

      let insertedCount = 0;
      let updatedCount = 0;
      
      for (let i = 0; i < payload.length; i += 100) {
        const chunk = payload.slice(i, i + 100);
        
        if (overwriteDuplicates) {
          const { data, error } = await (supabase.from("standalone_serials" as any).upsert(chunk, { 
            onConflict: "company_id,serial_number"
          }).select("serial_number") as any);
          
          if (error) throw error;
          
          const returnedSns = (data || []).map((d: any) => String(d.serial_number).trim());
          returnedSns.forEach((sn: string) => {
            if (existingSet.has(sn)) updatedCount++;
            else insertedCount++;
          });
        } else {
          // Filtrar apenas os que NÃO existem se não for para sobrescrever
          const toInsert = chunk.filter(item => !existingSet.has(item.serial_number));
          if (toInsert.length > 0) {
            const { data, error } = await (supabase.from("standalone_serials" as any).insert(toInsert).select("id") as any);
            if (error) throw error;
            insertedCount += (data || []).length;
          }
        }
      }

      if (insertedCount === 0 && updatedCount === 0) {
        toast({ 
          title: "Nenhum SN novo", 
          description: "Todos os números de série já estavam cadastrados e a opção de sobrescrever estava desmarcada.",
          variant: "destructive"
        });
      } else {
        toast({ 
          title: "Importação concluída", 
          description: `${insertedCount} novos SN(s) criados e ${updatedCount} atualizados na listagem.` 
        });
        
        // Aguardar o refetch do componente pai
        await onImported();
        
        // Fechar diálogo após um breve momento
        setTimeout(() => onOpenChange(false), 800);
      }

      setRows([]);
      setFileName("");

    } catch (e: any) {
      toast({ title: "Erro ao importar", description: e.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!importing) { onOpenChange(v); if (!v) { setRows([]); setFileName(""); } } }}>
      <DialogContent className={cn("max-w-3xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#0b1730] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4" /> Importar SNs por planilha
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className={cn("rounded-md border p-3 text-xs space-y-2", isDark ? "border-white/10 bg-white/5" : "border-slate-200 bg-slate-50")}>
            <p className={theme.textSecondary}>
              Baixe a planilha modelo, preencha as colunas <b>numero_serie</b>, <b>nome_produto</b>, <b>status</b> (disponivel, uso_interno, avariado ou indisponivel),
              <b> armazem</b>, <b>motivo</b> e <b>observacoes</b>, e envie o arquivo (.xlsx, .xls ou .csv).
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => downloadTemplate(false)}>
                <Download className="h-3.5 w-3.5 mr-1.5" /> Baixar planilha modelo
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => downloadTemplate(true)}>
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" /> Planilha com produtos atuais
              </Button>
              <Button size="sm" className="h-8 text-xs" onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5 mr-1.5" /> Selecionar planilha
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    // Resetar estados antes de processar novo arquivo
                    setRows([]);
                    setFileName("");
                    handleFile(file);
                  }
                }}
              />
              {fileName && <span className={cn("text-[11px] self-center font-semibold text-blue-500")}>{fileName}</span>}
            </div>
            
            <div className="flex items-center space-x-2 pt-1 border-t border-white/5">
              <Checkbox 
                id="overwrite-duplicates" 
                checked={overwriteDuplicates} 
                onCheckedChange={(checked) => {
                  setOverwriteDuplicates(checked === true);
                  // Se mudar a opção, reprocessar o arquivo se ele existir para re-validar erros de duplicidade
                  // (Mas aqui handleFile depende do objeto File que não temos guardado, 
                  // simplificaremos deixando o usuário clicar no botão de selecionar de novo se precisar)
                }}
                className={isDark ? "border-white/20 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600" : ""}
              />
              <Label 
                htmlFor="overwrite-duplicates" 
                className={cn("text-xs cursor-pointer font-medium", isDark ? "text-slate-300" : "text-slate-600")}
              >
                Subscrever SNs se já estiverem cadastrados (Sobrescrever duplicados)
              </Label>
            </div>
          </div>

          {rows.length > 0 && (
            <>
              {invalidCount > 0 && (
                <div className={cn("flex items-start gap-2 p-3 rounded-md border text-xs", isDark ? "border-orange-500/30 bg-orange-500/10 text-orange-200" : "border-orange-200 bg-orange-50 text-orange-800")}>
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">Existem erros na planilha que impedem a importação total.</p>
                    <p className="opacity-90">Verifique a coluna "Situação" na tabela abaixo. Linhas com erro serão ignoradas durante a importação.</p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs">
                <Badge variant="outline" className="border-emerald-500/40 text-emerald-500">
                  <CheckCircle2 className="h-3 w-3 mr-1" /> {validRows.length} válidos para importação
                </Badge>
                {invalidCount > 0 && (
                  <Badge variant="outline" className="border-orange-500/40 text-orange-500">
                    <AlertTriangle className="h-3 w-3 mr-1" /> {invalidCount} com erro (serão ignorados)
                  </Badge>
                )}
              </div>

              <div className={cn("rounded-md border overflow-auto max-h-[320px]", isDark ? "border-white/10" : "border-slate-200")}>
                <table className="w-full text-xs">
                  <thead className={cn("sticky top-0", isDark ? "bg-[#0b1730]" : "bg-slate-50")}>
                    <tr className={cn("text-left", theme.textSecondary)}>
                      <th className="px-3 py-2 font-medium">SN</th>
                      <th className="px-3 py-2 font-medium">Produto</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Unidade</th>
                      <th className="px-3 py-2 font-medium">Armazém</th>
                      <th className="px-3 py-2 font-medium">Motivo</th>
                      <th className="px-3 py-2 font-medium">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className={cn("border-t", isDark ? "border-white/5" : "border-slate-100", r.error && (isDark ? "bg-orange-500/10" : "bg-orange-50"))}>
                        <td className={cn("px-3 py-1.5 font-mono", theme.textPrimary)}>{r.serial_number || "—"}</td>
                        <td className={cn("px-3 py-1.5", theme.textPrimary)}>{r.product_name || "—"}</td>
                        <td className={cn("px-3 py-1.5", theme.textSecondary)}>{r.status || "—"}</td>
                        <td className={cn("px-3 py-1.5", theme.textSecondary)}>{r.source_branch_name || "—"}</td>
                        <td className={cn("px-3 py-1.5", theme.textSecondary)}>{r.warehouse_name || "—"}</td>
                        <td className={cn("px-3 py-1.5 max-w-[200px] truncate", theme.textSecondary)} title={r.motivo}>{r.motivo || "—"}</td>
                        <td className="px-3 py-1.5">
                          {r.error
                            ? <span className="text-orange-500">{r.error}</span>
                            : <span className="text-emerald-500">OK</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={importing}>Cancelar</Button>
          <Button onClick={doImport} disabled={importing || !validRows.length}>
            {importing ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Importando...</> : <>Importar {validRows.length || ""} SN(s)</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
