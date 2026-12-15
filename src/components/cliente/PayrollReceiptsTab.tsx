import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Search,
  User,
  Banknote,
  FileText,
  Loader2,
  ChevronDown,
  Download,
  FileX,
  Receipt,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface PayrollReceiptsTabProps {
  companyId: string;
}

interface FileInfo {
  fileName: string;
  fileUrl: string;
  isExternalLink?: boolean;
  storagePath?: string;
}

interface DocItem {
  type: "folha" | "recibo";
  competence: string;
  competenceLabel: string;
  fileInfo: FileInfo | null;
  taskId: string;
  title: string;
}

function parseFileInfo(observacao: string | null): FileInfo | null {
  if (!observacao) return null;
  try {
    const parsed = JSON.parse(observacao);
    if (parsed?.fileName && parsed?.fileUrl) return parsed as FileInfo;
  } catch {
    return null;
  }
  return null;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const isReportTitle = (titleNorm: string) =>
  titleNorm.includes("relatorio") ||
  titleNorm.includes("demonstrativo") ||
  titleNorm.includes("demostrativo");

const getDocType = (title: string): "folha" | "recibo" | null => {
  const titleNorm = normalize(title);
  if (isReportTitle(titleNorm)) return null;
  if (titleNorm.startsWith("folha")) return "folha";
  if (titleNorm.startsWith("recibo")) return "recibo";
  return null;
};

const getDemonstrativoType = (title: string): "fgts" | "inss" | null => {
  const t = normalize(title);
  // Relatórios/demonstrativos anexados no DP (aceita grafias antigas)
  if (!isReportTitle(t)) return null;
  if (t.includes("fgts")) return "fgts";
  if (t.includes("inss")) return "inss";
  return null;
};

const handleDownloadFile = async (fileInfo: FileInfo) => {
  try {
    if (fileInfo.isExternalLink) {
      window.open(fileInfo.fileUrl, "_blank");
      return;
    }
    const path = fileInfo.storagePath || fileInfo.fileUrl;
    const { data, error } = await supabase.storage
      .from("dp-documents")
      .createSignedUrl(path, 60 * 60);
    if (error) throw error;
    window.open(data.signedUrl, "_blank");
  } catch (e: any) {
    console.error(e);
    toast.error(e.message || "Erro ao abrir arquivo");
  }
};

export const PayrollReceiptsTab = ({ companyId }: PayrollReceiptsTabProps) => {
  const { isDark } = useClientThemeClasses();

  return (
    <Tabs defaultValue="folha-recibos" className="w-full">
      <TabsList className={cn("bg-transparent border-b rounded-none p-0 h-auto gap-1", isDark ? "border-white/10" : "border-slate-200")}>
        <TabsTrigger
          value="folha-recibos"
          className={cn(
            "rounded-md data-[state=active]:bg-primary/10 data-[state=active]:text-primary",
            isDark && "text-white/70 data-[state=active]:text-primary"
          )}
        >
          <FileText className="h-4 w-4 mr-2" />
          Folha e Recibos
        </TabsTrigger>
        <TabsTrigger
          value="demonstrativos"
          className={cn(
            "rounded-md data-[state=active]:bg-primary/10 data-[state=active]:text-primary",
            isDark && "text-white/70 data-[state=active]:text-primary"
          )}
        >
          <Receipt className="h-4 w-4 mr-2" />
          Relatórios (FGTS e INSS)
        </TabsTrigger>
      </TabsList>

      <TabsContent value="folha-recibos" className="mt-4">
        <FolhaRecibosSection companyId={companyId} />
      </TabsContent>

      <TabsContent value="demonstrativos" className="mt-4">
        <DemonstrativosSection companyId={companyId} />
      </TabsContent>
    </Tabs>
  );
};

// ============================================
// Folha e Recibos Section (original content)
// ============================================
const FolhaRecibosSection = ({ companyId }: { companyId: string }) => {
  const { isDark, theme } = useClientThemeClasses();
  const [search, setSearch] = usePersistentFilter("PayrollReceiptsTab:search", "");
  const [openCompetences, setOpenCompetences] = useState<Record<string, boolean>>({});

  const { data: employees = [], isLoading: loadingEmps } = useQuery({
    queryKey: ["client-folha-recibos-emps", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo, status")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const { data: tasks = [], isLoading: loadingTasks } = useQuery({
    queryKey: ["client-folha-recibos-tasks", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competence_tasks")
        .select("id, titulo, observacao, status, concluido_em, competence_id, competences(ano_mes)")
        .eq("company_id", companyId)
        .eq("departamento", "dp")
        .order("concluido_em", { ascending: false });
      if (error) throw error;
      return (data || []).filter((t: any) => {
        return !!getDocType(t.titulo || "") && !!parseFileInfo(t.observacao);
      });
    },
    enabled: !!companyId,
  });

  const isLoading = loadingEmps || loadingTasks;

  const tasksByCompetence = new Map<string, any[]>();
  for (const t of tasks as any[]) {
    const comp = t.competences;
    let competenceKey = "";
    if (comp?.ano_mes) {
      const [anoStr, mesStr] = String(comp.ano_mes).split("-");
      const ano = parseInt(anoStr, 10);
      const mes = parseInt(mesStr, 10);
      if (ano && mes) {
        competenceKey = `${ano}-${String(mes).padStart(2, "0")}`;
      }
    }
    if (!competenceKey) continue;
    if (!tasksByCompetence.has(competenceKey)) tasksByCompetence.set(competenceKey, []);
    tasksByCompetence.get(competenceKey)!.push(t);
  }

  interface EmpDocForMonth {
    empId: string;
    nome: string;
    cargo: string | null;
    folha: DocItem | null;
    recibo: DocItem | null;
  }

  interface MonthGroup {
    competence: string;
    competenceLabel: string;
    employees: EmpDocForMonth[];
    generic: DocItem[];
  }

  const monthGroups: MonthGroup[] = [];
  const competenceKeys = Array.from(tasksByCompetence.keys()).sort().reverse();

  for (const compKey of competenceKeys) {
    const compTasks = tasksByCompetence.get(compKey)!;
    const [anoStr, mesStr] = compKey.split("-");
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    const competenceLabel = format(new Date(ano, mes - 1, 1), "MMM/yyyy", { locale: ptBR });

    const monthEmployees: EmpDocForMonth[] = [];
    const genericDocs: Record<"folha" | "recibo", DocItem | null> = { folha: null, recibo: null };

    for (const t of compTasks) {
      const type = getDocType(t.titulo || "");
      if (!type) continue;
      const fileInfo = parseFileInfo(t.observacao);
      if (!fileInfo) continue;
      const doc: DocItem = {
        type,
        competence: compKey,
        competenceLabel,
        fileInfo,
        taskId: t.id,
        title: t.titulo || "",
      };
      const titleNorm = normalize(t.titulo || "");
      const matchesEmployee = (employees as any[]).some((emp) => {
        const empNorm = normalize(emp.nome || "");
        return !!empNorm && titleNorm.includes(empNorm);
      });
      // Sem vínculo a funcionário cadastrado (ex.: "Folha de Pagamento - NOME DA EMPRESA")
      // → documento geral da competência.
      if (!matchesEmployee && (!genericDocs[type] || !t.titulo?.includes(" - "))) {
        genericDocs[type] = doc;
      }
    }

    for (const emp of employees as any[]) {
      const empNorm = normalize(emp.nome || "");
      const direct: Record<"folha" | "recibo", DocItem | null> = { folha: null, recibo: null };
      for (const t of compTasks) {
        const title: string = t.titulo || "";
        const titleNorm = normalize(title);
        const type = getDocType(title);
        if (!type) continue;
        if (!empNorm || !titleNorm.includes(empNorm)) continue;
        const fileInfo = parseFileInfo(t.observacao);
        if (!fileInfo) continue;
        direct[type] = {
          type,
          competence: compKey,
          competenceLabel,
          fileInfo,
          taskId: t.id,
          title,
        };
      }

      const folha = direct.folha || genericDocs.folha;
      const recibo = direct.recibo || genericDocs.recibo;
      if (folha || recibo) {
        monthEmployees.push({
          empId: emp.id,
          nome: emp.nome,
          cargo: emp.cargo,
          folha,
          recibo,
        });
      }
    }

    const filteredEmps = monthEmployees.filter((e) =>
      !search || e.nome.toLowerCase().includes(search.toLowerCase())
    );

    // Documentos gerais da competência (anexados pela contabilidade sem vínculo
    // a um funcionário específico) — exibidos mesmo sem funcionários cadastrados.
    const genericList = [genericDocs.folha, genericDocs.recibo].filter(Boolean) as DocItem[];

    if (filteredEmps.length > 0 || genericList.length > 0) {
      monthGroups.push({
        competence: compKey,
        competenceLabel,
        employees: filteredEmps,
        generic: genericList,
      });
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar funcionário..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={cn("pl-10", isDark && "bg-white/5 border-white/15 text-white")}
        />
      </div>

      {monthGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <FileX className="h-10 w-10 mb-3 opacity-40" />
          <p className="text-sm">Nenhuma folha ou recibo anexado pela contabilidade ainda</p>
        </div>
      ) : (
        <div className="space-y-3">
          {monthGroups.map((group) => {
            const isOpen = !!openCompetences[group.competence];
            const folhaCount =
              group.employees.filter((e) => !!e.folha).length ||
              group.generic.filter((d) => d.type === "folha").length;
            const reciboCount =
              group.employees.filter((e) => !!e.recibo).length ||
              group.generic.filter((d) => d.type === "recibo").length;
            return (
              <Card
                key={group.competence}
                className={cn(isDark ? "bg-white/[0.04] border-white/10" : "")}
              >
                <Collapsible
                  open={isOpen}
                  onOpenChange={(v) =>
                    setOpenCompetences((p) => ({ ...p, [group.competence]: v }))
                  }
                >
                  <CollapsibleTrigger className="w-full">
                    <CardContent className="p-4 flex items-center gap-3">
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 transition-transform shrink-0 text-muted-foreground",
                          isOpen && "rotate-180"
                        )}
                      />
                      <div className="flex-1 min-w-0 text-left">
                        <p className={cn("font-semibold text-sm", isDark ? "text-white" : "")}>
                          {group.competenceLabel}
                        </p>
                        <p className={cn("text-xs", isDark ? "text-white" : theme.textSecondary)}>
                          {group.employees.length > 0
                            ? `${group.employees.length} funcionário${group.employees.length !== 1 ? "s" : ""}`
                            : `${group.generic.length} documento${group.generic.length !== 1 ? "s" : ""} da competência`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className={cn("gap-1 text-[10px]", isDark && "text-white border-white/30")}>
                          <Banknote className="h-3 w-3" />
                          {folhaCount} folha{folhaCount !== 1 ? "s" : ""}
                        </Badge>
                        <Badge variant="outline" className={cn("gap-1 text-[10px]", isDark && "text-white border-white/30")}>
                          <FileText className="h-3 w-3" />
                          {reciboCount} recibo{reciboCount !== 1 ? "s" : ""}
                        </Badge>
                      </div>
                    </CardContent>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className={cn("px-4 pb-4 pt-0 border-t", isDark ? "border-white/10" : "border-slate-200")}>
                      <div className="mt-3 space-y-2">
                        {group.generic.length > 0 && (
                          <div
                            className={cn(
                              "flex flex-col gap-2 p-3 rounded-lg border",
                              isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50"
                            )}
                          >
                            <p className={cn("text-sm font-medium", isDark ? "text-white" : "")}>
                              Documentos da competência
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {group.generic.map((doc) => {
                                const Icon = doc.type === "folha" ? Banknote : FileText;
                                const label = doc.type === "folha" ? "Folha de Pagamento" : "Recibos";
                                return (
                                  <Button
                                    key={doc.taskId}
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleDownloadFile(doc.fileInfo!)}
                                    className="gap-1.5"
                                  >
                                    <Icon
                                      className={cn(
                                        "h-3.5 w-3.5",
                                        doc.type === "folha" ? "text-blue-500" : "text-emerald-500"
                                      )}
                                    />
                                    <span className="text-xs">{label}</span>
                                    <Download className="h-3 w-3 ml-1" />
                                  </Button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {group.employees.map((e) => (
                          <div
                            key={e.empId}
                            className={cn(
                              "flex flex-col gap-2 p-3 rounded-lg border",
                              isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50"
                            )}
                          >
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-primary shrink-0" />
                              <p className={cn("text-sm font-medium", isDark ? "text-white" : "")}>
                                {e.nome}
                              </p>
                              {e.cargo && (
                                <span className={cn("text-xs", theme.textSecondary)}>
                                  · {e.cargo}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {[e.folha, e.recibo].filter(Boolean).map((doc, idx) => {
                                if (!doc) return null;
                                const Icon = doc.type === "folha" ? Banknote : FileText;
                                const label = doc.type === "folha" ? "Folha" : "Recibo";
                                return (
                                  <Button
                                    key={idx}
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleDownloadFile(doc.fileInfo!)}
                                    className="gap-1.5"
                                  >
                                    <Icon className={cn(
                                      "h-3.5 w-3.5",
                                      doc.type === "folha" ? "text-blue-500" : "text-emerald-500"
                                    )} />
                                    <span className="text-xs">{label}</span>
                                    <Download className="h-3 w-3 ml-1" />
                                  </Button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ============================================
// Demonstrativos Section (FGTS / INSS)
// ============================================
interface DemonstrativoItem {
  type: "fgts" | "inss";
  fileInfo: FileInfo;
  taskId: string;
  title: string;
}

interface DemonstrativoMonth {
  competence: string;
  competenceLabel: string;
  fgts: DemonstrativoItem[];
  inss: DemonstrativoItem[];
}

const DemonstrativosSection = ({ companyId }: { companyId: string }) => {
  const { isDark, theme } = useClientThemeClasses();
  const [openCompetences, setOpenCompetences] = useState<Record<string, boolean>>({});

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["client-demonstrativos-tasks", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("competence_tasks")
        .select("id, titulo, observacao, concluido_em, competence_id, competences(ano_mes)")
        .eq("company_id", companyId)
        .eq("departamento", "dp")
        .order("concluido_em", { ascending: false });
      if (error) throw error;
      return (data || []).filter((t: any) => {
        return !!getDemonstrativoType(t.titulo || "") && !!parseFileInfo(t.observacao);
      });
    },
    enabled: !!companyId,
  });

  const monthsMap = new Map<string, DemonstrativoMonth>();
  const latestDemonstrativos = new Map<string, any>();
  for (const t of tasks as any[]) {
    const comp = t.competences;
    if (!comp?.ano_mes) continue;
    const [anoStr, mesStr] = String(comp.ano_mes).split("-");
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    if (!ano || !mes) continue;
    const compKey = `${ano}-${String(mes).padStart(2, "0")}`;
    const type = getDemonstrativoType(t.titulo || "");
    const fileInfo = parseFileInfo(t.observacao);
    if (!type || !fileInfo) continue;

    const uniqueKey = `${compKey}:${type}`;
    const current = latestDemonstrativos.get(uniqueKey);
    if (current && new Date(current.concluido_em || 0).getTime() >= new Date(t.concluido_em || 0).getTime()) continue;
    latestDemonstrativos.set(uniqueKey, t);
  }

  for (const t of latestDemonstrativos.values()) {
    const comp = t.competences;
    const [anoStr, mesStr] = String(comp.ano_mes).split("-");
    const ano = parseInt(anoStr, 10);
    const mes = parseInt(mesStr, 10);
    const compKey = `${ano}-${String(mes).padStart(2, "0")}`;
    const type = getDemonstrativoType(t.titulo || "");
    const fileInfo = parseFileInfo(t.observacao);
    if (!type || !fileInfo) continue;

    if (!monthsMap.has(compKey)) {
      monthsMap.set(compKey, {
        competence: compKey,
        competenceLabel: format(new Date(ano, mes - 1, 1), "MMM/yyyy", { locale: ptBR }),
        fgts: [],
        inss: [],
      });
    }
    const group = monthsMap.get(compKey)!;
    const item: DemonstrativoItem = { type, fileInfo, taskId: t.id, title: t.titulo || "" };
    if (type === "fgts") group.fgts.push(item);
    else group.inss.push(item);
  }

  const monthGroups = Array.from(monthsMap.values()).sort((a, b) =>
    b.competence.localeCompare(a.competence)
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (monthGroups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <FileX className="h-10 w-10 mb-3 opacity-40" />
        <p className="text-sm">Nenhum relatório de FGTS/INSS anexado ainda</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {monthGroups.map((group) => {
        const isOpen = !!openCompetences[group.competence];
        return (
          <Card
            key={group.competence}
            className={cn(isDark ? "bg-white/[0.04] border-white/10" : "")}
          >
            <Collapsible
              open={isOpen}
              onOpenChange={(v) =>
                setOpenCompetences((p) => ({ ...p, [group.competence]: v }))
              }
            >
              <CollapsibleTrigger className="w-full">
                <CardContent className="p-4 flex items-center gap-3">
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform shrink-0 text-muted-foreground",
                      isOpen && "rotate-180"
                    )}
                  />
                  <div className="flex-1 min-w-0 text-left">
                    <p className={cn("font-semibold text-sm", isDark ? "text-white" : "")}>
                      {group.competenceLabel}
                    </p>
                    <p className={cn("text-xs", isDark ? "text-white" : theme.textSecondary)}>
                      {group.fgts.length + group.inss.length} relatório{group.fgts.length + group.inss.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className={cn("gap-1 text-[10px]", isDark && "text-white border-white/30")}>
                      FGTS {group.fgts.length}
                    </Badge>
                    <Badge variant="outline" className={cn("gap-1 text-[10px]", isDark && "text-white border-white/30")}>
                      INSS {group.inss.length}
                    </Badge>
                  </div>
                </CardContent>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className={cn("px-4 pb-4 pt-0 border-t", isDark ? "border-white/10" : "border-slate-200")}>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <DemonstrativoCategory label="FGTS" items={group.fgts} isDark={isDark} color="text-orange-500" />
                    <DemonstrativoCategory label="INSS" items={group.inss} isDark={isDark} color="text-violet-500" />
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </Card>
        );
      })}
    </div>
  );
};

const DemonstrativoCategory = ({
  label,
  items,
  isDark,
  color,
}: {
  label: string;
  items: DemonstrativoItem[];
  isDark: boolean;
  color: string;
}) => {
  return (
    <div
      className={cn(
        "rounded-lg border p-3 space-y-2",
        isDark ? "border-white/10 bg-white/[0.02]" : "border-slate-200 bg-slate-50"
      )}
    >
      <div className="flex items-center gap-2">
        <Receipt className={cn("h-4 w-4", color)} />
        <p className={cn("text-sm font-semibold", isDark ? "text-white" : "")}>{label}</p>
        <Badge variant="outline" className={cn("ml-auto text-[10px]", isDark && "text-white border-white/30")}>
          {items.length}
        </Badge>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum relatório</p>
      ) : (
        <div className="space-y-1.5">
          {items.map((item) => (
            <Button
              key={item.taskId}
              variant="outline"
              size="sm"
              onClick={() => handleDownloadFile(item.fileInfo)}
              className="w-full justify-start gap-2 h-auto py-2"
            >
              <FileText className={cn("h-3.5 w-3.5 shrink-0", color)} />
              <span className="text-xs truncate flex-1 text-left">{item.title}</span>
              <Download className="h-3 w-3 shrink-0" />
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};

export default PayrollReceiptsTab;
