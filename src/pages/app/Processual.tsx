import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AreaRoutinesOverview } from "@/components/routines/AreaRoutinesOverview";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Briefcase,
  Plus,
  Search,
  LayoutGrid,
  List,
  FileText,
  Clock,
  AlertTriangle,
  Filter,
  Upload,
  Download,
  Calendar,
  Loader2,
} from "lucide-react";
import { ProcessFormDialog } from "@/components/app/processual/ProcessFormDialog";
import { ProcessCard } from "@/components/app/processual/ProcessCard";
import { ProcessDetailSheet } from "@/components/app/processual/ProcessDetailSheet";
import { PendingDocumentsList } from "@/components/app/processual/PendingDocumentsList";
import { ProcessImportDialog } from "@/components/app/processual/ProcessImportDialog";
import { PROCESS_TYPES, PROCESS_STATUS } from "@/lib/process-constants";
import { generateProcessCSVTemplate } from "@/lib/process-import-template";
import { useProcessToAgenda } from "@/hooks/useProcessToAgenda";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const MANDATORY_DOCUMENTS = [
  { key: "cartao_cnpj", label: "Cartão CNPJ" },
  { key: "contrato_social", label: "Contrato Social" },
];

const Processual = () => {
  const [activeTab, setActiveTab] = useState("kanban");
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [searchTerm, setSearchTerm] = usePersistentFilter("Processual:searchTerm", "");
  const [filterType, setFilterType] = useState<string>("all");
  const [showFormDialog, setShowFormDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [selectedProcess, setSelectedProcess] = useState<any>(null);
  const [detailProcessId, setDetailProcessId] = useState<string | null>(null);
  const { syncAllProcessesToAgenda, isSyncing } = useProcessToAgenda();

  const handleDownloadTemplate = () => {
    const csv = generateProcessCSVTemplate();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "modelo_importacao_processos.csv";
    link.click();
  };

  const { data: processes = [] } = useQuery({
    queryKey: ["company-processes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_processes")
        .select(`*, companies!company_processes_company_id_fkey(id, razao_social, nome_fantasia, cnpj), process_steps(id, titulo, concluido), process_documents(id, nome, status)`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: companiesWithDocs = [], isLoading: loadingCompanies } = useQuery({
    queryKey: ["companies-documents-pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select(`id, razao_social, nome_fantasia, cnpj, company_documents(id, nome, tipo_documento)`)
        .eq("status", "ativo");
      if (error) throw error;
      return data;
    },
  });

  const pendingDocuments = companiesWithDocs
    .map((company) => {
      const docs = company.company_documents || [];
      const missingDocs: string[] = [];
      MANDATORY_DOCUMENTS.forEach((mandatory) => {
        const hasDoc = docs.some((d: any) => d.tipo_documento === mandatory.key || d.nome?.toLowerCase().includes(mandatory.label.toLowerCase()));
        if (!hasDoc) missingDocs.push(mandatory.label);
      });
      return { companyId: company.id, companyName: company.razao_social, cnpj: company.cnpj, missingDocs };
    })
    .filter((c) => c.missingDocs.length > 0);

  const filteredProcesses = processes.filter((p) => {
    const matchesSearch = p.titulo?.toLowerCase().includes(searchTerm.toLowerCase()) || p.companies?.razao_social?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === "all" || p.tipo === filterType;
    return matchesSearch && matchesType;
  });

  const groupedByStatus = PROCESS_STATUS.filter((s) => s.value !== "cancelado").reduce((acc, status) => {
    acc[status.value] = filteredProcesses.filter((p) => p.status === status.value);
    return acc;
  }, {} as Record<string, any[]>);

  const stats = {
    total: processes.length,
    emAndamento: processes.filter((p) => p.status === "em_andamento").length,
    aguardando: processes.filter((p) => ["aguardando_cliente", "aguardando_orgao"].includes(p.status)).length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Briefcase className="h-8 w-8 text-accent" />
          <div>
            <h1 className="text-2xl font-bold">Departamento Processual</h1>
            <p className="text-muted-foreground text-sm">Gestão de processos societários e documentação</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => syncAllProcessesToAgenda.mutate()}
            disabled={isSyncing}
          >
            {isSyncing ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Calendar className="h-4 w-4 mr-2" />
            )}
            Sincronizar Agenda
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="border-border text-foreground hover:bg-accent">
                <Download className="h-4 w-4 mr-2" />
                Importar/Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setShowImportDialog(true)}>
                <Upload className="h-4 w-4 mr-2" />
                Importar Processos
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownloadTemplate}>
                <Download className="h-4 w-4 mr-2" />
                Baixar Modelo de Planilha
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button className="btn-gold" onClick={() => setShowFormDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />Novo Processo
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="cursor-pointer hover:bg-muted/50" onClick={() => setActiveTab("kanban")}>
          <CardContent className="pt-4"><div className="flex items-center gap-3"><Briefcase className="h-8 w-8 text-blue-500" /><div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total</p></div></div></CardContent>
        </Card>
        <Card className="cursor-pointer hover:bg-muted/50"><CardContent className="pt-4"><div className="flex items-center gap-3"><Clock className="h-8 w-8 text-orange-500" /><div><p className="text-2xl font-bold">{stats.emAndamento}</p><p className="text-sm text-muted-foreground">Em Andamento</p></div></div></CardContent></Card>
        <Card className="cursor-pointer hover:bg-muted/50"><CardContent className="pt-4"><div className="flex items-center gap-3"><AlertTriangle className="h-8 w-8 text-yellow-500" /><div><p className="text-2xl font-bold">{stats.aguardando}</p><p className="text-sm text-muted-foreground">Aguardando</p></div></div></CardContent></Card>
        <Card className="cursor-pointer hover:bg-muted/50" onClick={() => setActiveTab("documentos")}><CardContent className="pt-4"><div className="flex items-center gap-3"><FileText className="h-8 w-8 text-red-500" /><div><p className="text-2xl font-bold">{pendingDocuments.length}</p><p className="text-sm text-muted-foreground">Docs Pendentes</p></div></div></CardContent></Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <ReorderableTabsList groupKey="Processual"><TabsTrigger value="kanban">Processos</TabsTrigger><TabsTrigger value="documentos">Documentos Pendentes</TabsTrigger><TabsTrigger value="rotinas">Rotinas</TabsTrigger></ReorderableTabsList>
          {activeTab === "kanban" && (
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-[200px]"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Buscar..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" /></div>
              <Select value={filterType} onValueChange={setFilterType}><SelectTrigger className="w-40"><Filter className="h-4 w-4 mr-2" /><SelectValue placeholder="Tipo" /></SelectTrigger><SelectContent>{[{ value: "all", label: "Todos" }, ...PROCESS_TYPES].map((t) => (<SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>))}</SelectContent></Select>
              <div className="flex border rounded-md"><Button variant={viewMode === "kanban" ? "secondary" : "ghost"} size="sm" onClick={() => setViewMode("kanban")}><LayoutGrid className="h-4 w-4" /></Button><Button variant={viewMode === "list" ? "secondary" : "ghost"} size="sm" onClick={() => setViewMode("list")}><List className="h-4 w-4" /></Button></div>
            </div>
          )}
        </div>

        <TabsContent value="kanban" className="mt-0">
          {viewMode === "kanban" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {PROCESS_STATUS.filter((s) => s.value !== "cancelado").map((status) => (
                <div key={status.value} className="flex flex-col min-h-0 bg-muted/20 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${status.color}`} />
                      <h3 className="font-medium text-sm">{status.label}</h3>
                    </div>
                    <Badge variant="secondary" className="text-xs">{groupedByStatus[status.value]?.length || 0}</Badge>
                  </div>
                  <ScrollArea className="flex-1 h-[calc(100vh-400px)] min-h-[280px]">
                    <div className="space-y-3 pr-2">
                      {groupedByStatus[status.value]?.map((process) => (
                        <ProcessCard 
                          key={process.id} 
                          process={process} 
                          onClick={() => setDetailProcessId(process.id)} 
                          onEdit={() => { 
                            setSelectedProcess(process); 
                            setShowFormDialog(true); 
                          }} 
                        />
                      ))}
                      {(groupedByStatus[status.value]?.length || 0) === 0 && (
                        <div className="text-center py-8 text-muted-foreground text-sm border border-dashed rounded-lg bg-background/50">
                          Nenhum processo
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                </div>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-0">
                <ScrollArea className="h-[calc(100vh-400px)]">
                  <div className="divide-y">
                    {filteredProcesses.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">Nenhum processo encontrado</div>
                    ) : (
                      filteredProcesses.map((process) => (
                        <div 
                          key={process.id} 
                          className="p-4 hover:bg-muted/50 cursor-pointer flex items-center gap-4" 
                          onClick={() => setDetailProcessId(process.id)}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <Badge className={`${PROCESS_TYPES.find((t) => t.value === process.tipo)?.color} text-white text-xs`}>
                                {PROCESS_TYPES.find((t) => t.value === process.tipo)?.label}
                              </Badge>
                              <Badge variant="outline">
                                {PROCESS_STATUS.find((s) => s.value === process.status)?.label}
                              </Badge>
                            </div>
                            <p className="font-medium truncate">{process.titulo}</p>
                            <p className="text-sm text-muted-foreground">{process.companies?.razao_social}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="documentos" className="mt-0"><PendingDocumentsList pendingDocuments={pendingDocuments} isLoading={loadingCompanies} /></TabsContent>

        <TabsContent value="rotinas" className="mt-0"><AreaRoutinesOverview area="processual" /></TabsContent>
      </Tabs>

      <ProcessFormDialog open={showFormDialog} onOpenChange={(open) => { setShowFormDialog(open); if (!open) setSelectedProcess(null); }} process={selectedProcess} onSuccess={() => setSelectedProcess(null)} />
      <ProcessDetailSheet processId={detailProcessId} open={!!detailProcessId} onOpenChange={(open) => { if (!open) setDetailProcessId(null); }} />
      <ProcessImportDialog open={showImportDialog} onOpenChange={setShowImportDialog} onSuccess={() => {}} />
    </div>
  );
};

export default Processual;
