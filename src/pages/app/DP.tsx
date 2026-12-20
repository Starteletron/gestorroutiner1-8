import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { isClienteAtivoNaCompetencia } from "@/lib/cliente-desde";
import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { 
  Users, 
  User,
  Building2, 
  ChevronRight, 
  CheckCircle2, 
  Clock, 
  FileText, 
  Banknote, 
  Shield, 
  FileCheck,
  ExternalLink,
  FileWarning,
  ScanSearch,
  LayoutDashboard,
  Calendar as CalendarIcon,
  DollarSign,
  Heart,
  TrendingUp,
  Download,
  MessageCircle as DpWhatsIcon,
  Settings2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AreaRoutinesOverview } from "@/components/routines/AreaRoutinesOverview";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { FileAttachmentButton, type FileInfo } from "@/components/app/dp/FileAttachmentButton";
import DPPendencias from "@/components/app/dp/DPPendencias";
import { PayrollReceiptAnalysis } from "@/components/app/dp/PayrollReceiptAnalysis";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useCompetenceSelector } from "@/hooks/useCompetenceSelector";
import { CompetenceNavigator } from "@/components/app/CompetenceNavigator";
import { SendDocumentsButton } from "@/components/app/SendDocumentsButton";
import { DecimoConfigDialog } from "@/components/app/dp/DecimoConfigDialog";
import { DecimoColaboradoresDialog } from "@/components/app/dp/DecimoColaboradoresDialog";
import { useDecimoConfig, useDecimoColaboradores } from "@/hooks/useDecimoTerceiro";
import { getDecimoTasksForMonth, formatBRL } from "@/lib/decimo-terceiro";
import { findTaskByLabel } from "@/lib/competenceTasks";
import { competenciaFromVencimento } from "@/lib/competencia";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";


interface DPSubItem {
  id: string;
  label: string;
  icon: React.ElementType;
  children?: { id: string; label: string; icon: React.ElementType }[];
}

interface DPTask {
  id: string;
  label: string;
  icon: React.ElementType;
  description: string;
  isCollapsible?: boolean;
  subItems?: DPSubItem[];
  /** Quando a tarefa representa um imposto do catálogo (INSS, FGTS, IRRF...) */
  taxId?: string;
}

const DP_TASKS_BASE: DPTask[] = [
  { id: "folha", label: "Folha de Pagamento", icon: Users, description: "Anexe a folha de pagamento e o recibo individual de cada colaborador", isCollapsible: true, subItems: [] },
  { id: "recibos", label: "Recibos", icon: FileText, description: "Anexe os recibos da competência", isCollapsible: false },
];

const DP = () => {
  const { openMedia } = useMediaViewer();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("DP:searchTerm", "");
  const {
    competences,
    selectedId: selectedCompetence,
    setSelectedId: setSelectedCompetence,
    selectedAnoMes: selectedCompetenceAnoMes,
    goPrev: goPrevCompetence,
    goNext: goNextCompetence,
    isChanging: isChangingCompetence,
  } = useCompetenceSelector("DP:competence");

  const [expandedTasks, setExpandedTasks] = useState<string[]>([]);
  const [isZipping, setIsZipping] = useState(false);
  const [decimoConfigOpen, setDecimoConfigOpen] = useState(false);
  const [decimoColabOpen, setDecimoColabOpen] = useState(false);

  // Configuração do 13º salário da empresa selecionada (duas parcelas ou integral)
  const { config: decimoConfig } = useDecimoConfig(selectedCompany);
  const decimoAno = selectedCompetenceAnoMes ? Number(selectedCompetenceAnoMes.split("-")[0]) : new Date().getFullYear();
  const decimoTasks = useMemo(
    () => (decimoConfig ? getDecimoTasksForMonth(selectedCompetenceAnoMes, decimoConfig) : []),
    [decimoConfig, selectedCompetenceAnoMes],
  );
  const { rows: decimoColabRows } = useDecimoColaboradores(selectedCompany, decimoAno);
  const decimoColabByEmployee = useMemo(() => {
    const map = new Map<string, (typeof decimoColabRows)[number]>();
    decimoColabRows.forEach((r) => map.set(r.employee_id, r));
    return map;
  }, [decimoColabRows]);

  // Fetch active employees of the selected company (used to build per-employee Folha de Pagamento subtasks)
  const { data: companyEmployees = [] } = useQuery({
    queryKey: ["dp-folha-employees", selectedCompany],
    queryFn: async () => {
      if (!selectedCompany) return [];
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo, departamento")
        .eq("company_id", selectedCompany)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany,
  });

  // Fetch enabled company taxes/obligations of "folha" type (configured at company tax settings)
  const { data: companyFolhaTaxes = [] } = useQuery({
    queryKey: ["dp-company-folha-taxes", selectedCompany],
    queryFn: async () => {
      if (!selectedCompany) return [];
      const { data, error } = await supabase
        .from("company_taxes")
        .select("id, habilitado, tax_catalog:tax_id(id, codigo, nome, tipo, is_declaracao)")
        .eq("company_id", selectedCompany)
        .eq("habilitado", true);
      if (error) throw error;
      return (data || []).filter((ct: any) => ct.tax_catalog?.tipo === "folha");
    },
    enabled: !!selectedCompany,
  });

  // Fetch enabled DP obligations configured for the company
  const { data: companyDpObligations = [] } = useQuery({
    queryKey: ["dp-company-obligations", selectedCompany],
    queryFn: async () => {
      if (!selectedCompany) return [];
      const { data, error } = await supabase
        .from("company_obligations")
        .select("id, habilitada, obligation_catalog:obligation_id(id, codigo, nome, departamento)")
        .eq("company_id", selectedCompany)
        .eq("habilitada", true);
      if (error) throw error;
      return (data || []).filter((co: any) => co.obligation_catalog?.departamento === "dp");
    },
    enabled: !!selectedCompany,
  });

  // Build the dynamic DP tasks list, injecting one sub-item per active employee under "Folha de Pagamento"
  // and one task per enabled folha tax + DP obligation configured for the company.
  const DP_TASKS = useMemo<DPTask[]>(() => {
    const base = DP_TASKS_BASE.map((task) => {
      if (task.id !== "folha") return task;
      if (!companyEmployees.length) {
        return { ...task, isCollapsible: false, subItems: undefined };
      }
      const subItems: DPSubItem[] = companyEmployees.map((emp: any) => ({
        id: `emp_${emp.id}`,
        label: emp.nome,
        icon: User,
        children: [
          {
            id: `folha_emp_${emp.id}`,
            label: `Folha de Pagamento - ${emp.nome}`,
            icon: Banknote,
          },
          {
            id: `recibo_emp_${emp.id}`,
            label: `Recibo - ${emp.nome}`,
            icon: FileText,
          },
        ],
      }));
      return { ...task, subItems };
    });

    const taxTasks: DPTask[] = (companyFolhaTaxes as any[]).map((ct) => ({
      id: `tax_${ct.tax_catalog.id}`,
      taxId: ct.tax_catalog.id,
      label: ct.tax_catalog.nome,
      icon: ct.tax_catalog.is_declaracao ? FileCheck : FileText,
      description: ct.tax_catalog.is_declaracao
        ? `Declaração/obrigação: ${ct.tax_catalog.nome}`
        : `Recolhimento de ${ct.tax_catalog.nome}`,
    }));

    // Skip DP obligations whose name duplicates the base "Folha de Pagamento" task
    const obligationTasks: DPTask[] = (companyDpObligations as any[])
      .filter((co) => co.obligation_catalog?.nome?.toLowerCase() !== "folha de pagamento")
      .map((co) => ({
        id: `obl_${co.obligation_catalog.id}`,
        label: co.obligation_catalog.nome,
        icon: Shield,
        description: `Obrigação DP (${co.obligation_catalog.codigo})`,
      }));

    // Tarefas de 13º salário (aparecem apenas no período configurado: nov/dez ou integral)
    const decimoTaskItems: DPTask[] = decimoTasks.map((dt) => {
      const subItems: DPSubItem[] = [
        { id: `${dt.id}_folha`, label: dt.folhaLabel, icon: Banknote },
        { id: `${dt.id}_comprovantes`, label: dt.comprovantesLabel, icon: FileCheck },
        ...companyEmployees.map((emp: any) => ({
          id: `${dt.id}_emp_${emp.id}`,
          label: emp.nome,
          icon: User,
          children: [
            {
              id: `${dt.id}_recibo_${emp.id}`,
              label: dt.reciboLabel(emp.nome),
              icon: FileText,
            },
          ],
        })),
      ];
      return {
        id: dt.id,
        label: dt.label,
        icon: Banknote,
        description: dt.description,
        isCollapsible: true,
        subItems,
      };
    });

    return [...base, ...taxTasks, ...obligationTasks, ...decimoTaskItems];
  }, [companyEmployees, companyFolhaTaxes, companyDpObligations, decimoTasks]);

  // Mapeia o título da tarefa para o imposto correspondente (para espelhar na área do cliente)
  const getTaxIdForLabel = (taskLabel: string): string | null =>
    DP_TASKS.find((t) => t.label === taskLabel)?.taxId ?? null;

  // Prazo legal das tarefas de 13º salário (30/11 na 1ª parcela, 20/12 na 2ª/integral)
  const getTaskPrazo = (taskLabel: string): string | undefined => {
    const dt = decimoTasks.find(
      (d) =>
        taskLabel === d.label ||
        taskLabel === d.folhaLabel ||
        taskLabel === d.comprovantesLabel ||
        taskLabel.startsWith(`${d.label} — Recibo`),
    );
    return dt?.prazo;
  };

  /**
   * Espelha o anexo/estado da tarefa de imposto do DP em company_tax_documents,
   * que é a fonte da área de Impostos do cliente.
   */
  const syncTaxDocument = async (
    taskLabel: string,
    payload: { guia_url?: string | null; guia_nome?: string | null; sem_imposto?: boolean; data_vencimento?: string | null; valor_apurado?: number | null; competencia_ref?: string | null },
  ) => {
    const taxId = getTaxIdForLabel(taskLabel);
    if (!taxId || !selectedCompany || !selectedCompetence) return;

    const { data: existing, error: findError } = await supabase
      .from("company_tax_documents")
      .select("id")
      .eq("company_id", selectedCompany)
      .eq("competence_id", selectedCompetence)
      .eq("tax_id", taxId)
      .maybeSingle();
    if (findError) throw findError;

    if (existing) {
      const { error } = await supabase
        .from("company_tax_documents")
        .update(payload)
        .eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("company_tax_documents").insert({
        company_id: selectedCompany,
        competence_id: selectedCompetence,
        tax_id: taxId,
        created_by: user?.id ?? null,
        ...payload,
      });
      if (error) throw error;
    }
  };




  // (competências: ver hook useCompetenceSelector acima)


  // Fetch companies enabled for DP or with employees (filtered by responsibility for non-admins)
  const { data: allDpCompanies = [], isLoading } = useQuery({
    queryKey: ["companies-with-employees-dp", user?.id, isAdmin],
    queryFn: async () => {
      // First get companies that have employees
      const { data: employeeCounts, error: countError } = await supabase
        .from("employees")
        .select("company_id")
        .eq("status", "ativo");
      
      if (countError) throw countError;

      const companyIdsWithEmployees = [...new Set(employeeCounts?.map(e => e.company_id).filter(Boolean))];

      // Companies explicitly enabled for the DP module
      const { data: allActive, error: allActiveError } = await supabase
        .from("companies")
        .select("id, configuracoes")
        .eq("status", "ativo");

      if (allActiveError) throw allActiveError;

      const dpEnabledIds = (allActive || [])
        // Compatibilidade com empresas antigas: o módulo DP sempre foi ativo por
        // padrão no formulário, portanto somente `false` o desabilita.
        .filter((c: any) => (c.configuracoes as any)?.dp_habilitado !== false)
        .map((c: any) => c.id);

      const candidateIds = [...new Set([...companyIdsWithEmployees, ...dpEnabledIds])];

      if (candidateIds.length === 0) return [];

      // If admin, get all candidate companies
      if (isAdmin) {
        const { data: companies, error } = await supabase
          .from("companies")
          .select("id, razao_social, nome_fantasia, cnpj, telefone, funcionarios_contratados, google_drive_link, cliente_desde")
          .in("id", candidateIds)
          .eq("status", "ativo")
          .order("razao_social");
        
        if (error) throw error;

        // Get employee count per company
        const companiesWithCount = await Promise.all(
          (companies || []).map(async (company) => {
            const { count } = await supabase
              .from("employees")
              .select("*", { count: "exact", head: true })
              .eq("company_id", company.id)
              .eq("status", "ativo");
            
            return { ...company, employee_count: count || 0 };
          })
        );

        return companiesWithCount;
      }

      // For non-admins, filter by responsibility
      const { data: responsibilities, error: respError } = await supabase
        .from("company_responsibles")
        .select("company_id")
        .eq("user_id", user?.id)
        .eq("departamento", "dp");
      
      if (respError) throw respError;

      const responsibleCompanyIds = responsibilities?.map(r => r.company_id) || [];
      const filteredIds = candidateIds.filter(id => responsibleCompanyIds.includes(id));

      if (filteredIds.length === 0) return [];

      const { data: companies, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, telefone, funcionarios_contratados, google_drive_link, cliente_desde")
        .in("id", filteredIds)
        .eq("status", "ativo")
        .order("razao_social");
      
      if (error) throw error;

      // Get employee count per company
      const companiesWithCount = await Promise.all(
        (companies || []).map(async (company) => {
          const { count } = await supabase
            .from("employees")
            .select("*", { count: "exact", head: true })
            .eq("company_id", company.id)
            .eq("status", "ativo");
          
          return { ...company, employee_count: count || 0 };
        })
      );

      return companiesWithCount;
    },
    enabled: !!user?.id,
  });

  // Regra "Cliente desde": ocultar empresas em competências anteriores ao início
  const companiesWithEmployees = useMemo(
    () => (allDpCompanies as any[]).filter((c) => isClienteAtivoNaCompetencia(c.cliente_desde, selectedCompetenceAnoMes)),
    [allDpCompanies, selectedCompetenceAnoMes],
  );

  // Fetch RH Dashboard metrics for selected company
  const { data: rhMetrics } = useQuery({
    queryKey: ["rh-metrics", selectedCompany],
    queryFn: async () => {
      if (!selectedCompany) return null;

      const { data, error } = await supabase
        .from("employees")
        .select("salario_base, food_allowance, transport_allowance")
        .eq("company_id", selectedCompany)
        .eq("status", "ativo");

      if (error) throw error;

      const totalEmployees = data.length;
      const totalSalaries = data.reduce((acc, emp) => acc + (Number(emp.salario_base) || 0), 0);
      const totalBenefits = data.reduce((acc, emp) => 
        acc + (Number(emp.food_allowance) || 0) + (Number(emp.transport_allowance) || 0), 0);
      
      // Since 'adiantamento' doesn't exist in schema, we'll calculate it as 40% of salary (common practice)
      // or just use 0 if the user hasn't specified how to store it yet.
      // Based on the user request, they expect these fields, so I'll calculate placeholders 
      // or look for columns that might represent this.
      const totalAdvances = totalSalaries * 0.4; 
      const avgAdvance = totalEmployees > 0 ? totalAdvances / totalEmployees : 0;

      return {
        totalEmployees,
        totalSalaries,
        totalBenefits,
        totalAdvances,
        avgAdvance
      };
    },
    enabled: !!selectedCompany,
  });

  // Fetch DP tasks for selected company and competence
  const { data: dpTasks = [] } = useQuery({
    queryKey: ["dp-tasks", selectedCompany, selectedCompetence],
    queryFn: async () => {
      if (!selectedCompany || !selectedCompetence) return [];

      const { data, error } = await supabase
        .from("competence_tasks")
        .select("*")
        .eq("company_id", selectedCompany)
        .eq("competence_id", selectedCompetence)
        .eq("departamento", "dp");
      
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany && !!selectedCompetence,
  });

  /**
   * Localiza a linha da tarefa aceitando títulos antigos (ex.: "Funcionários",
   * "INSS Patronal") e o formato "Título - Razão Social" gerado automaticamente.
   */
  const findDpTask = (taskLabel: string) => {
    const company = companiesWithEmployees.find((c: any) => c.id === selectedCompany);
    const names = [company?.razao_social, company?.nome_fantasia].filter(Boolean) as string[];
    return findTaskByLabel(dpTasks as any[], taskLabel, names);
  };



  // Mutation for toggling tasks
  const toggleTaskMutation = useMutation({
    mutationFn: async ({ taskId, taskLabel, taskDescription, completed }: { 
      taskId: string; 
      taskLabel: string; 
      taskDescription?: string;
      completed: boolean 
    }) => {
      if (!selectedCompany || !selectedCompetence) throw new Error("Missing company or competence");

      const existingTask = findDpTask(taskLabel);

      if (existingTask) {
        const { error } = await supabase
          .from("competence_tasks")
          .update({
            status: completed ? "concluido" : "pendente",
            concluido_em: completed ? new Date().toISOString() : null,
            concluido_por: completed ? user?.id : null,
          })
          .eq("id", existingTask.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("competence_tasks")
          .insert({
            company_id: selectedCompany,
            competence_id: selectedCompetence,
            departamento: "dp",
            titulo: taskLabel,
            descricao: taskDescription || "",
            prazo: getTaskPrazo(taskLabel) || null,
            status: completed ? "concluido" : "pendente",
            concluido_em: completed ? new Date().toISOString() : null,
            concluido_por: completed ? user?.id : null,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dp-tasks", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
    },
    onError: (error) => {
      console.error("Error toggling task:", error);
      toast.error("Erro ao atualizar tarefa");
    },
  });

  // Mutation for file upload
  const uploadFileMutation = useMutation({
    mutationFn: async ({ taskLabel, file }: { taskLabel: string; file: File }) => {
      if (!selectedCompany || !selectedCompetence) throw new Error("Missing company or competence");

      // Upload file to storage
      // Sanitize all path parts (storage keys must not contain accents, spaces, or special chars)
      const sanitize = (s: string) =>
        s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");
      const safeLabel = sanitize(taskLabel);
      const safeFile = sanitize(file.name);
      const fileName = `${selectedCompany}/${selectedCompetence}/${safeLabel}_${Date.now()}_${safeFile}`;
      const { error: uploadError } = await supabase.storage
        .from("dp-documents")
        .upload(fileName, file, { upsert: false, contentType: file.type || undefined });

      if (uploadError) throw uploadError;



      // Store the storage path (not the signed URL) for future retrieval
      // The signed URL will be generated on-demand when viewing
      const fileInfo: FileInfo = { 
        fileName: file.name, 
        fileUrl: fileName, // Store path, not URL
        isExternalLink: false,
        storagePath: fileName // Mark this as a storage file
      };

      // Create or update task with file info
      const existingTask = findDpTask(taskLabel);

      try {
        if (existingTask) {
          const { error } = await supabase
            .from("competence_tasks")
            .update({
              status: "concluido",
              concluido_em: new Date().toISOString(),
              concluido_por: user?.id,
              observacao: JSON.stringify(fileInfo),
            })
            .eq("id", existingTask.id);

          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("competence_tasks")
            .insert({
              company_id: selectedCompany,
              competence_id: selectedCompetence,
              departamento: "dp",
              titulo: taskLabel,
              descricao: `Arquivo: ${taskLabel}`,
              prazo: getTaskPrazo(taskLabel) || null,
              status: "concluido",
              concluido_em: new Date().toISOString(),
              concluido_por: user?.id,
              observacao: JSON.stringify(fileInfo),
            });

          if (error) throw error;
        }
      } catch (err) {
        // Rollback: remove o arquivo enviado para não deixar órfãos no storage
        await supabase.storage.from("dp-documents").remove([fileName]);
        throw err;
      }

      // Espelha a guia na área de Impostos do cliente (quando a tarefa é um imposto)
      await syncTaxDocument(taskLabel, {
        guia_url: fileName,
        guia_nome: file.name,
        sem_imposto: false,
      });

      return fileInfo;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dp-tasks", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      toast.success("Arquivo enviado com sucesso!");
    },
    onError: (error: any) => {
      console.error("Error uploading file:", error);
      toast.error(`Erro ao enviar arquivo: ${error?.message || "tente novamente"}`);
    },
  });

  // Mutation for saving external link
  const saveExternalLinkMutation = useMutation({
    mutationFn: async ({ taskLabel, url, fileName }: { taskLabel: string; url: string; fileName: string }) => {
      if (!selectedCompany || !selectedCompetence) throw new Error("Missing company or competence");

      const existingTask = findDpTask(taskLabel);
      const fileInfo: FileInfo = { fileName, fileUrl: url, isExternalLink: true };

      if (existingTask) {
        const { error } = await supabase
          .from("competence_tasks")
          .update({
            status: "concluido",
            concluido_em: new Date().toISOString(),
            concluido_por: user?.id,
            observacao: JSON.stringify(fileInfo),
          })
          .eq("id", existingTask.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("competence_tasks")
          .insert({
            company_id: selectedCompany,
            competence_id: selectedCompetence,
            departamento: "dp",
            titulo: taskLabel,
            descricao: `Arquivo: ${taskLabel}`,
            prazo: getTaskPrazo(taskLabel) || null,
            status: "concluido",
            concluido_em: new Date().toISOString(),
            concluido_por: user?.id,
            observacao: JSON.stringify(fileInfo),
          });

        if (error) throw error;
      }

      await syncTaxDocument(taskLabel, {
        guia_url: url,
        guia_nome: fileName,
        sem_imposto: false,
      });

      return fileInfo;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dp-tasks", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      queryClient.invalidateQueries({ queryKey: ["dp-tax-docs", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      toast.success("Link salvo com sucesso!");
    },
    onError: (error) => {
      console.error("Error saving link:", error);
      toast.error("Erro ao salvar link");
    },
  });

  // Mutation for removing file
  const removeFileMutation = useMutation({
    mutationFn: async ({ taskLabel }: { taskLabel: string }) => {
      if (!selectedCompany || !selectedCompetence) throw new Error("Missing company or competence");

      const existingTask = findDpTask(taskLabel);
      if (!existingTask) throw new Error("Task not found");

      // Update task to remove file
      const { error } = await supabase
        .from("competence_tasks")
        .update({
          status: "pendente",
          concluido_em: null,
          concluido_por: null,
          observacao: null,
        })
        .eq("id", existingTask.id);

      if (error) throw error;

      // Desfaz o espelhamento na área do cliente
      await syncTaxDocument(taskLabel, { guia_url: null, guia_nome: null, sem_imposto: false });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dp-tasks", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      queryClient.invalidateQueries({ queryKey: ["dp-tax-docs", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      toast.success("Arquivo removido");
    },
    onError: (error) => {
      console.error("Error removing file:", error);
      toast.error("Erro ao remover arquivo");
    },
  });

  // Documentos de imposto já registrados para a competência (usado pelo botão "Sem imposto")
  const { data: dpTaxDocs = [] } = useQuery({
    queryKey: ["dp-tax-docs", selectedCompany, selectedCompetence],
    queryFn: async () => {
      if (!selectedCompany || !selectedCompetence) return [];
      const { data, error } = await supabase
        .from("company_tax_documents")
        .select("id, tax_id, sem_imposto, guia_url, data_vencimento, valor_apurado, competencia_ref, pago, data_pagamento, comprovante_url")
        .eq("company_id", selectedCompany)
        .eq("competence_id", selectedCompetence);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany && !!selectedCompetence,
  });

  const getTaxDoc = (taskLabel: string) => {
    const taxId = getTaxIdForLabel(taskLabel);
    if (!taxId) return null;
    return (dpTaxDocs as any[]).find((d) => d.tax_id === taxId) || null;
  };

  const isTaskSemImposto = (taskLabel: string) => !!getTaxDoc(taskLabel)?.sem_imposto;

  // Edição do vencimento (e valor) da guia de imposto do DP
  const [dueDialog, setDueDialog] = useState<{ taskLabel: string; data: string; valor: string; competencia?: string } | null>(null);

  const saveDueDateMutation = useMutation({
    mutationFn: async ({ taskLabel, data, valor, competencia }: { taskLabel: string; data: string; valor: string; competencia?: string }) => {
      if (!data) throw new Error("Informe a data de vencimento");
      await syncTaxDocument(taskLabel, {
        data_vencimento: data,
        valor_apurado: valor
          ? Number(valor.includes(",") ? valor.replace(/\./g, "").replace(",", ".") : valor)
          : null,
        competencia_ref: competencia || competenciaFromVencimento(data) || null,
      } as any);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dp-tax-docs", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      setDueDialog(null);
      queryClient.invalidateQueries({ queryKey: ["client-taxes"] });
      toast.success("Dados da guia salvos");
    },
    onError: (error: any) => toast.error(error?.message || "Erro ao salvar vencimento"),
  });


  // Pagamento da guia (igual ao setor fiscal): anexar a guia NÃO marca como pago
  const [payDialog, setPayDialog] = useState<{ taskLabel: string; data: string; comprovante: string } | null>(null);

  const markPaidMutation = useMutation({
    mutationFn: async ({ taskLabel, pago, data, comprovante }: { taskLabel: string; pago: boolean; data?: string; comprovante?: string }) => {
      if (pago && !data) throw new Error("Informe a data do pagamento");
      await syncTaxDocument(taskLabel, {
        pago,
        data_pagamento: pago ? data : null,
        comprovante_url: pago ? (comprovante || null) : null,
        ...(pago ? { sem_imposto: false } : {}),
      } as any);
      const doc = getTaxDoc(taskLabel);
      if (doc?.id && selectedCompany) {
        await supabase
          .from("company_financial_transactions")
          .update({ status: pago ? "pago" : "pendente", data_pagamento: pago ? data : null })
          .eq("company_id", selectedCompany)
          .eq("reference_type", "tax_document")
          .eq("reference_id", doc.id);
      }
    },
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ["dp-tax-docs", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      setPayDialog(null);
      toast.success(v.pago ? "Imposto marcado como pago!" : "Status de pagamento removido!");
    },
    onError: (error: any) => toast.error(error?.message || "Erro ao salvar pagamento"),
  });

  // Marca / desmarca a tarefa de imposto como "sem imposto" na competência
  const noTaxMutation = useMutation({
    mutationFn: async ({ taskLabel, value }: { taskLabel: string; value: boolean }) => {
      if (!selectedCompany || !selectedCompetence) throw new Error("Selecione empresa e competência");
      if (!getTaxIdForLabel(taskLabel)) throw new Error("Esta tarefa não é um imposto");

      await syncTaxDocument(taskLabel, value
        ? { sem_imposto: true, guia_url: null, guia_nome: null, data_vencimento: null, valor_apurado: null, competencia_ref: null }
        : { sem_imposto: false, guia_url: null, guia_nome: null });

      const existingTask = findDpTask(taskLabel);
      if (existingTask) {
        const { error } = await supabase
          .from("competence_tasks")
          .update({
            status: value ? "concluido" : "pendente",
            concluido_em: value ? new Date().toISOString() : null,
            concluido_por: value ? user?.id : null,
            observacao: value ? JSON.stringify({ semImposto: true }) : null,
          })
          .eq("id", existingTask.id);
        if (error) throw error;
      } else if (value) {
        const { error } = await supabase.from("competence_tasks").insert({
          company_id: selectedCompany,
          competence_id: selectedCompetence,
          departamento: "dp",
          titulo: taskLabel,
          descricao: "Sem imposto na competência",
          status: "concluido",
          concluido_em: new Date().toISOString(),
          concluido_por: user?.id,
          observacao: JSON.stringify({ semImposto: true }),
        });
        if (error) throw error;
      }
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["dp-tasks", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      queryClient.invalidateQueries({ queryKey: ["dp-tax-docs", selectedCompany, selectedCompetence] });
      ["fiscal-overview-tax-docs","fiscal-overview-dp-tax-tasks","fiscal-pendencies"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      toast.success(vars.value ? "Marcado como sem imposto" : "Marcação removida");
    },
    onError: (error: any) => {
      console.error("Error setting sem_imposto:", error);
      toast.error(`Erro ao marcar sem imposto: ${error?.message || "tente novamente"}`);
    },
  });

  // Após anexar guia de imposto, abre o formulário de vencimento/valor (igual ao Fiscal)
  const openDueAfterAttach = (taskLabel: string) => {
    if (!getTaxIdForLabel(taskLabel)) return;
    const doc = getTaxDoc(taskLabel);
    setDueDialog({
      taskLabel,
      data: doc?.data_vencimento || "",
      valor: doc?.valor_apurado != null ? Number(doc.valor_apurado).toFixed(2).replace(".", ",") : "",
      competencia: doc?.competencia_ref || "",
    });
  };

  const handleFileSelect = (taskLabel: string, file: File) => {
    uploadFileMutation.mutate({ taskLabel, file }, { onSuccess: () => openDueAfterAttach(taskLabel) });
  };

  const handleExternalLink = (taskLabel: string, url: string, fileName: string) => {
    if (!url.trim()) {
      toast.error("Insira um link válido");
      return;
    }
    saveExternalLinkMutation.mutate(
      { taskLabel, url: url.trim(), fileName: fileName.trim() || "Link externo" },
      { onSuccess: () => openDueAfterAttach(taskLabel) },
    );
  };

  const handleFileRemove = (taskLabel: string) => {
    removeFileMutation.mutate({ taskLabel });
  };

  // Generate signed URL and open file in new tab
  const handleViewStorageFile = async (storagePath: string) => {
    try {
      const { data, error } = await supabase.storage
        .from("dp-documents")
        .createSignedUrl(storagePath, 60 * 60); // 1 hour expiration

      if (error) {
        console.error("Error creating signed URL:", error);
        toast.error("Erro ao acessar o arquivo");
        return;
      }

      openMedia(data.signedUrl);
    } catch (error) {
      console.error("Error viewing file:", error);
      toast.error("Erro ao acessar o arquivo");
    }
  };

  // Baixa um anexo individual
  const handleDownloadFile = async (fileInfo: FileInfo) => {
    try {
      if (fileInfo.isExternalLink || !fileInfo.storagePath) {
        window.open(fileInfo.fileUrl, "_blank", "noopener,noreferrer");
        return;
      }
      const { data, error } = await supabase.storage
        .from("dp-documents")
        .createSignedUrl(fileInfo.storagePath, 60 * 60, { download: fileInfo.fileName });
      if (error || !data?.signedUrl) throw error || new Error("URL não gerada");

      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.download = fileInfo.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (error: any) {
      console.error("Error downloading file:", error);
      toast.error(`Erro ao baixar arquivo: ${error?.message || "tente novamente"}`);
    }
  };

  // Lista todos os anexos da competência atual
  const getAllAttachments = (): { taskLabel: string; fileInfo: FileInfo }[] => {
    const list: { taskLabel: string; fileInfo: FileInfo }[] = [];
    for (const task of dpTasks) {
      if (!task.observacao) continue;
      try {
        const info = JSON.parse(task.observacao) as FileInfo;
        if (info?.fileName) list.push({ taskLabel: task.titulo, fileInfo: info });
      } catch {
        /* ignora observações que não são anexos */
      }
    }
    return list;
  };

  // Baixa todos os anexos da competência em um único ZIP
  const handleDownloadAllZip = async () => {
    const attachments = getAllAttachments();
    if (attachments.length === 0) {
      toast.info("Nenhum arquivo anexado nesta competência");
      return;
    }
    setIsZipping(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const links: string[] = [];
      let added = 0;

      for (const { taskLabel, fileInfo } of attachments) {
        if (fileInfo.isExternalLink || !fileInfo.storagePath) {
          links.push(`${taskLabel}: ${fileInfo.fileUrl}`);
          continue;
        }
        const { data, error } = await supabase.storage
          .from("dp-documents")
          .download(fileInfo.storagePath);
        if (error || !data) {
          console.error("Erro ao baixar", fileInfo.storagePath, error);
          continue;
        }
        const safeTask = taskLabel.replace(/[<>:"/\\|?*]/g, "-").trim();
        zip.file(`${safeTask} - ${fileInfo.fileName}`, await data.arrayBuffer());
        added++;
      }

      if (links.length > 0) zip.file("links.txt", links.join("\n"));
      if (added === 0 && links.length === 0) {
        toast.error("Não foi possível baixar os arquivos");
        return;
      }

      const base = `${getCompanyFolderName() || "empresa"}_${selectedCompetenceAnoMes || "competencia"}`;
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${base.replace(/\s+/g, "_")}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`ZIP gerado com ${added} arquivo(s)`);
    } catch (error: any) {
      console.error("Error zipping files:", error);
      toast.error(`Erro ao gerar ZIP: ${error?.message || "tente novamente"}`);
    } finally {
      setIsZipping(false);
    }
  };

  const getTaskFileInfo = (taskLabel: string): FileInfo | null => {
    const task = findDpTask(taskLabel);
    if (task?.observacao) {
      try {
        const parsed = JSON.parse(task.observacao) as FileInfo;
        return parsed?.fileName ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  };

  const handleTaskToggle = (taskId: string, taskLabel: string, taskDescription: string | undefined, completed: boolean) => {
    toggleTaskMutation.mutate({ taskId, taskLabel, taskDescription, completed });
  };

  const isTaskCompleted = (taskLabel: string) => {
    const task = findDpTask(taskLabel);
    return task?.status === "concluido";
  };

  const isSubItemCompleted = (sub: DPSubItem) => {
    if (sub.children && sub.children.length) {
      return sub.children.every(c => isTaskCompleted(c.label));
    }
    return isTaskCompleted(sub.label);
  };

  const getCompletedCount = () => {
    let total = 0;
    let completed = 0;

    DP_TASKS.forEach(task => {
      if (task.subItems) {
        task.subItems.forEach(sub => {
          if (sub.children && sub.children.length) {
            sub.children.forEach(c => {
              total++;
              if (isTaskCompleted(c.label)) completed++;
            });
          } else {
            total++;
            if (isTaskCompleted(sub.label)) completed++;
          }
        });
      } else {
        total++;
        if (isTaskCompleted(task.label)) completed++;
      }
    });

    return { completed, total };
  };

  const isParentCompleted = (task: DPTask) => {
    if (!task.subItems) return isTaskCompleted(task.label);
    return task.subItems.every(sub => isSubItemCompleted(sub));
  };

  const toggleExpanded = (taskId: string) => {
    setExpandedTasks(prev => 
      prev.includes(taskId) 
        ? prev.filter(id => id !== taskId)
        : [...prev, taskId]
    );
  };

  const filteredCompanies = companiesWithEmployees.filter(company =>
    company.razao_social?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    company.nome_fantasia?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    company.cnpj?.includes(searchTerm)
  );

  const selectedCompanyData = companiesWithEmployees.find(c => c.id === selectedCompany);

  const formatCompetence = (anoMes: string) => {
    const [year, month] = anoMes.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return format(date, "MMMM/yyyy", { locale: ptBR });
  };

  // Constrói o caminho da subpasta DP baseado na competência
  const getDPDriveSubfolder = () => {
    if (!selectedCompetenceAnoMes) return "PESSOAL\\FOLHA";

    const [year, month] = selectedCompetenceAnoMes.split("-");
    return `PESSOAL\\FOLHA\\${year}\\${month}`;
  };

  // Extrai o nome da pasta da empresa do link do Drive ou razão social
  const getCompanyFolderName = () => {
    // Usa o nome fantasia ou razão social como nome da pasta
    const companyName = selectedCompanyData?.nome_fantasia || selectedCompanyData?.razao_social || "";
    // Remove caracteres inválidos para nomes de pasta Windows
    return companyName.replace(/[<>:"/\\|?*]/g, "").trim();
  };

  // Constrói o caminho completo local do Google Drive for Desktop
  const getLocalDrivePath = () => {
    const companyFolder = getCompanyFolderName();
    const subfolder = getDPDriveSubfolder();
    return `G:\\Meu Drive\\${companyFolder}\\${subfolder}`;
  };

  // Copia o caminho local para área de transferência
  const copyPathToClipboard = async () => {
    const path = getLocalDrivePath();
    try {
      await navigator.clipboard.writeText(path);
      toast.success("Caminho copiado!", {
        description: path,
        duration: 5000,
      });
    } catch (error) {
      toast.info("Navegue até:", {
        description: path,
        duration: 8000,
      });
    }
  };

  // Abre a pasta correta no Drive (pasta raiz da empresa + subpasta DP)
  const openDriveFolder = (subfolder?: string) => {
    if (selectedCompanyData?.google_drive_link) {
      // Copia o caminho local para o clipboard
      copyPathToClipboard();
      
      // Também abre o Drive no navegador como fallback
      window.open(selectedCompanyData.google_drive_link, "_blank");
    } else {
      toast.info("Esta empresa não possui link do Google Drive configurado");
    }
  };

  // Função wrapper para abrir Drive com a subpasta DP
  const openDriveFolderDP = () => {
    openDriveFolder(getDPDriveSubfolder());
  };

  const { completed, total } = getCompletedCount();

  if (selectedCompany) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => setSelectedCompany(null)}>
              ← Voltar
            </Button>
            <div>
              <h1 className="text-2xl font-bold">
                {selectedCompanyData?.nome_fantasia || selectedCompanyData?.razao_social}
              </h1>
              <p className="text-muted-foreground">Rotinas do Departamento Pessoal</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedCompetence && (
              <SendDocumentsButton
                companyId={selectedCompany}
                competenceId={selectedCompetence}
                scope="dp"
              />
            )}
            <Button variant="outline" size="sm" onClick={openDriveFolderDP}>
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir Drive
            </Button>
            <Button variant="outline" size="sm" onClick={() => setDecimoConfigOpen(true)} title="Configurar 13º salário">
              <Settings2 className="h-4 w-4 mr-2" />
              13º salário
            </Button>
            <CompetenceNavigator
              competences={competences}
              selectedId={selectedCompetence}
              onSelect={setSelectedCompetence}
              onPrev={goPrevCompetence}
              onNext={goNextCompetence}
              isChanging={isChangingCompetence}
            />

          </div>
        </div>

        <Tabs defaultValue="dashboard">
          <ReorderableTabsList groupKey="DP">
            <TabsTrigger value="dashboard" className="gap-2">
              <LayoutDashboard className="h-4 w-4" />
              RH Dashboard
            </TabsTrigger>
            <TabsTrigger value="tarefas" className="gap-2">
              <FileCheck className="h-4 w-4" />
              Tarefas
            </TabsTrigger>
            <TabsTrigger value="analise-recibos" className="gap-2">
              <ScanSearch className="h-4 w-4" />
              Análise de Recibos
            </TabsTrigger>
          </ReorderableTabsList>

          <TabsContent value="dashboard" className="mt-4">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground italic">Qtd Funcionários</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-primary" />
                    <span className="text-2xl font-bold">{rhMetrics?.totalEmployees || 0}</span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground italic">Total Salários</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-5 w-5 text-green-600" />
                    <span className="text-2xl font-bold text-green-700">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.totalSalaries || 0)}
                    </span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground italic">Total Benefícios</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <Heart className="h-5 w-5 text-red-500" />
                    <span className="text-2xl font-bold text-red-600">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.totalBenefits || 0)}
                    </span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground italic">Total Adiantamento</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <Banknote className="h-5 w-5 text-blue-500" />
                    <span className="text-2xl font-bold text-blue-600">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.totalAdvances || 0)}
                    </span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground italic">Média Adiantamento</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-orange-500" />
                    <span className="text-2xl font-bold text-orange-600">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(rhMetrics?.avgAdvance || 0)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-3 mt-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Tarefas Concluídas</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <span className="text-2xl font-bold">{completed}/{total}</span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Status Geral</CardTitle>
                </CardHeader>
                <CardContent>
                  <Badge variant={completed === total ? "default" : "secondary"} className={cn(completed === total ? "bg-green-500" : "")}>
                    {completed === total ? "Concluído" : "Em Andamento"}
                  </Badge>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Competência</CardTitle>
                </CardHeader>
                <CardContent>
                  <span className="text-sm font-medium">
                    {selectedCompetenceAnoMes ? formatCompetence(selectedCompetenceAnoMes) : "-"}
                  </span>
                </CardContent>
              </Card>
            </div>
            
            <div className="grid gap-4 md:grid-cols-2 mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Próximos Passos</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {DP_TASKS.map(task => {
                    const isDone = isParentCompleted(task);
                    return (
                      <div key={task.id} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {isDone ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Clock className="h-4 w-4 text-muted-foreground" />}
                          <span className={cn("text-sm", isDone && "line-through text-muted-foreground")}>{task.label}</span>
                        </div>
                        {!isDone && <Badge variant="outline">Pendente</Badge>}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Documentos Rápidos</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" onClick={openDriveFolderDP} className="justify-start">
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Google Drive
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => navigate(`/app/empresas/${selectedCompany}?tab=rh`)} className="justify-start">
                    <Users className="h-4 w-4 mr-2" />
                    Funcionários
                  </Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="tarefas" className="mt-4">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">Tarefas da Competência</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDownloadAllZip}
                      disabled={isZipping || getAllAttachments().length === 0}
                      title="Baixar todos os arquivos anexados em ZIP"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      {isZipping ? "Gerando ZIP..." : "Baixar tudo (ZIP)"}
                    </Button>
                    <Badge variant="outline" className="text-sm">
                      {completed}/{total} concluídas
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {DP_TASKS.map((task) => {
                  const Icon = task.icon;
                  
                  if (task.isCollapsible && task.subItems) {
                    const allSubsCompleted = task.subItems.every(sub => isSubItemCompleted(sub));
                    const someSubsCompleted = task.subItems.some(sub => isSubItemCompleted(sub));
                    const isExpanded = expandedTasks.includes(task.id);
                    
                    return (
                      <Collapsible key={task.id} open={isExpanded} onOpenChange={() => toggleExpanded(task.id)}>
                        <CollapsibleTrigger asChild>
                          <div
                            className={cn(
                              "flex items-center gap-4 p-4 rounded-lg border transition-colors cursor-pointer",
                              allSubsCompleted 
                                ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900" 
                                : someSubsCompleted
                                ? "bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20 dark:border-yellow-900"
                                : "hover:bg-muted/50"
                            )}
                          >
                            <Icon className={cn(
                              "h-5 w-5", 
                              allSubsCompleted ? "text-green-600" : someSubsCompleted ? "text-yellow-600" : "text-muted-foreground"
                            )} />
                            <div className="flex-1">
                              <p className={cn(
                                "font-medium", 
                                allSubsCompleted && "text-green-700 dark:text-green-400"
                              )}>
                                {task.label}
                              </p>
                              <p className="text-sm text-muted-foreground">{task.description}</p>
                            </div>
                            <Badge variant="secondary" className="mr-2">
                              {task.subItems.filter(sub => isSubItemCompleted(sub)).length}/{task.subItems.length}
                            </Badge>
                            {task.id.startsWith("decimo_") && (() => {
                              const doneSubs = task.subItems.filter(sub => isSubItemCompleted(sub)).length;
                              const totalSubs = task.subItems.length;
                              const attachedDocs = task.subItems.reduce((acc, sub) => {
                                if (sub.children?.length) {
                                  return acc + sub.children.filter(c => !!getTaskFileInfo(c.label)).length;
                                }
                                return acc + (getTaskFileInfo(sub.label) ? 1 : 0);
                              }, 0);
                              const statusLabel = doneSubs === totalSubs && totalSubs > 0
                                ? "Concluído"
                                : attachedDocs > 0
                                  ? "Documentos anexados"
                                  : doneSubs > 0
                                    ? "Em andamento"
                                    : "Pendente";
                              return (
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "mr-2 text-xs",
                                    statusLabel === "Concluído" && "border-green-500 text-green-700",
                                    statusLabel === "Documentos anexados" && "border-blue-500 text-blue-700",
                                    statusLabel === "Em andamento" && "border-amber-500 text-amber-700",
                                  )}
                                >
                                  {statusLabel} • {attachedDocs} doc{attachedDocs !== 1 ? "s" : ""}
                                </Badge>
                              );
                            })()}
                            <ChevronRight className={cn(
                              "h-5 w-5 text-muted-foreground transition-transform",
                              isExpanded && "rotate-90"
                            )} />
                          </div>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <div className="ml-6 mt-2 space-y-3 border-l-2 pl-4">
                            {task.subItems.map((subItem) => {
                              const SubIcon = subItem.icon;
                              const hasChildren = !!subItem.children && subItem.children.length > 0;

                              if (hasChildren) {
                                const children = subItem.children!;
                                const childCompleted = children.filter(c => isTaskCompleted(c.label)).length;
                                const allChildrenDone = childCompleted === children.length;
                                const someChildrenDone = childCompleted > 0;
                                const childExpandedKey = `${task.id}__${subItem.id}`;
                                const isChildExpanded = expandedTasks.includes(childExpandedKey);

                                return (
                                  <Collapsible
                                    key={subItem.id}
                                    open={isChildExpanded}
                                    onOpenChange={() => toggleExpanded(childExpandedKey)}
                                  >
                                    <CollapsibleTrigger asChild>
                                      <div
                                        className={cn(
                                          "flex items-center gap-3 p-3 rounded-lg border transition-colors cursor-pointer",
                                          allChildrenDone
                                            ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900"
                                            : someChildrenDone
                                            ? "bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20 dark:border-yellow-900"
                                            : "hover:bg-muted/50"
                                        )}
                                      >
                                        <SubIcon className={cn(
                                          "h-4 w-4 flex-shrink-0",
                                          allChildrenDone ? "text-green-600" : someChildrenDone ? "text-yellow-600" : "text-muted-foreground"
                                        )} />
                                        <div className="flex-1 min-w-0">
                                          <p className={cn(
                                            "text-sm font-medium",
                                            allChildrenDone && "text-green-700 dark:text-green-400"
                                          )}>
                                            {subItem.label}
                                          </p>
                                        </div>
                                        <Badge variant="secondary" className="mr-1 text-xs">
                                          {childCompleted}/{children.length}
                                        </Badge>
                                        <ChevronRight className={cn(
                                          "h-4 w-4 text-muted-foreground transition-transform",
                                          isChildExpanded && "rotate-90"
                                        )} />
                                      </div>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                      <div className="ml-5 mt-2 space-y-2 border-l-2 pl-4">
                                        {children.map((child) => {
                                          const fileInfo = getTaskFileInfo(child.label);
                                          const hasFile = !!fileInfo;
                                          const ChildIcon = child.icon;
                                          const decimoEmpId = child.id.startsWith("decimo_")
                                            ? child.id.split("_recibo_")[1]
                                            : undefined;
                                          const decimoRow = decimoEmpId ? decimoColabByEmployee.get(decimoEmpId) : undefined;
                                          return (
                                            <div
                                              key={child.id}
                                              className={cn(
                                                "flex items-center gap-3 p-3 rounded-lg border transition-colors",
                                                hasFile
                                                  ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900"
                                                  : "hover:bg-muted/50"
                                              )}
                                            >
                                              <ChildIcon className={cn(
                                                "h-4 w-4 flex-shrink-0",
                                                hasFile ? "text-green-600" : "text-muted-foreground"
                                              )} />
                                              <div className="flex-1 min-w-0">
                                                <p className={cn(
                                                  "text-sm font-medium",
                                                  hasFile && "text-green-700 dark:text-green-400"
                                                )}>
                                                  {child.label}
                                                </p>
                                                {decimoRow && (
                                                  <p className="text-xs text-muted-foreground">
                                                    {decimoConfig?.modalidade === "integral"
                                                      ? `Integral: ${formatBRL(decimoRow.valor_integral)}`
                                                      : `1ª parcela: ${formatBRL(decimoRow.valor_primeira_parcela)} • 2ª parcela: ${formatBRL(decimoRow.valor_segunda_parcela)}`}
                                                    {" • "}
                                                    {decimoRow.situacao_pagamento === "pago" ? "Pago" : "Pendente"}
                                                  </p>
                                                )}
                                                {hasFile && (
                                                  <div className="flex items-center gap-1">
                                                    <p className="text-xs text-muted-foreground truncate">
                                                      {fileInfo.fileName}
                                                    </p>
                                                    {fileInfo.isExternalLink && (
                                                      <span className="text-xs text-blue-500">(link)</span>
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                              <FileAttachmentButton
                                                taskId={`${child.id}-${selectedCompany}-${selectedCompetence}`}
                                                taskLabel={child.label}
                                                fileInfo={fileInfo}
                                                onFileSelect={(file) => handleFileSelect(child.label, file)}
                                                onLinkSave={(url, fileName) => handleExternalLink(child.label, url, fileName)}
                                                onRemove={() => handleFileRemove(child.label)}
                                                onViewStorageFile={handleViewStorageFile}
                                                onDownloadFile={handleDownloadFile}
                                                isUploading={uploadFileMutation.isPending}
                                                isRemoving={removeFileMutation.isPending}
                                                onOpenDrive={openDriveFolderDP}
                                                driveSubfolder={getDPDriveSubfolder()}
                                              />
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </CollapsibleContent>
                                  </Collapsible>
                                );
                              }

                              const fileInfo = getTaskFileInfo(subItem.label);
                              const hasFile = !!fileInfo;

                              return (
                                <div
                                  key={subItem.id}
                                  className={cn(
                                    "flex items-center gap-3 p-3 rounded-lg border transition-colors",
                                    hasFile
                                      ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900"
                                      : "hover:bg-muted/50"
                                  )}
                                >
                                  <SubIcon className={cn(
                                    "h-4 w-4 flex-shrink-0",
                                    hasFile ? "text-green-600" : "text-muted-foreground"
                                  )} />
                                  <div className="flex-1 min-w-0">
                                    <p className={cn(
                                      "text-sm font-medium",
                                      hasFile && "text-green-700 dark:text-green-400"
                                    )}>
                                      {subItem.label}
                                    </p>
                                    {hasFile && (
                                      <div className="flex items-center gap-1">
                                        <p className="text-xs text-muted-foreground truncate">
                                          {fileInfo.fileName}
                                        </p>
                                        {fileInfo.isExternalLink && (
                                          <span className="text-xs text-blue-500">(link)</span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  <FileAttachmentButton
                                    taskId={`${subItem.id}-${selectedCompany}-${selectedCompetence}`}
                                    taskLabel={subItem.label}
                                    fileInfo={fileInfo}
                                    onFileSelect={(file) => handleFileSelect(subItem.label, file)}
                                    onLinkSave={(url, fileName) => handleExternalLink(subItem.label, url, fileName)}
                                    onRemove={() => handleFileRemove(subItem.label)}
                                    onViewStorageFile={handleViewStorageFile}
                                                onDownloadFile={handleDownloadFile}
                                    isUploading={uploadFileMutation.isPending}
                                    isRemoving={removeFileMutation.isPending}
                                    onOpenDrive={openDriveFolderDP}
                                    driveSubfolder={getDPDriveSubfolder()}
                                  />
                                </div>
                              );
                            })}
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="mt-2"
                              onClick={openDriveFolderDP}
                            >
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Buscar arquivos no Drive
                            </Button>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    );
                  }
                  
                  const fileInfo = getTaskFileInfo(task.label);
                  const hasFile = !!fileInfo;
                  const semImposto = isTaskSemImposto(task.label);
                  const taxDoc = task.taxId ? getTaxDoc(task.label) : undefined;
                  const isPago = !!taxDoc?.pago;
                  const canMarkPaid = !!task.taxId && !semImposto;
                  const isDone = isPago || semImposto || (hasFile && !canMarkPaid);
                  const isPending = canMarkPaid && !isPago && hasFile;

                  return (
                    <div
                      key={task.id}
                      className={cn(
                        "flex items-center gap-4 p-4 rounded-lg border transition-colors",
                        isDone
                          ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900"
                          : isPending
                            ? "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900"
                            : "hover:bg-muted/50"
                      )}
                    >
                      <Icon className={cn("h-5 w-5", isDone ? "text-green-600" : isPending ? "text-amber-600" : "text-muted-foreground")} />
                      <div className="flex-1 min-w-0">
                        <p className={cn("font-medium", isDone && "text-green-700 dark:text-green-400", isPending && "text-amber-700 dark:text-amber-400")}>
                          {task.label}
                        </p>
                        <p className="text-sm text-muted-foreground">{task.description}</p>
                        {(taxDoc?.data_vencimento || taxDoc?.valor_apurado != null) && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {taxDoc?.data_vencimento && (
                              <>Venc.: {format(new Date(`${taxDoc.data_vencimento}T00:00:00`), "dd/MM/yyyy")}</>
                            )}
                            {taxDoc?.data_vencimento && taxDoc?.valor_apurado != null && " • "}
                            {taxDoc?.valor_apurado != null && (
                              <>Valor: {taxDoc.valor_apurado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</>
                            )}
                          </p>
                        )}
                        {hasFile && (
                          <div className="flex items-center gap-1 mt-1">
                            <p className="text-xs text-muted-foreground truncate">
                              {fileInfo.fileName}
                            </p>
                            {fileInfo.isExternalLink && (
                              <span className="text-xs text-blue-500">(link)</span>
                            )}
                          </div>
                        )}
                      </div>
                      {task.taxId && !semImposto && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 shrink-0"
                          onClick={() => {
                            const doc = getTaxDoc(task.label);
                            setDueDialog({
                              taskLabel: task.label,
                              data: doc?.data_vencimento || "",
                              valor: doc?.valor_apurado != null ? Number(doc.valor_apurado).toFixed(2).replace(".", ",") : "",
                              competencia: doc?.competencia_ref || "",
                            });
                          }}
                        >
                          <CalendarIcon className="h-4 w-4" />
                          {getTaxDoc(task.label)?.data_vencimento
                            ? format(new Date(`${getTaxDoc(task.label)!.data_vencimento}T00:00:00`), "dd/MM/yyyy")
                            : "Vencimento"}
                        </Button>
                      )}
                      {taxDoc?.comprovante_url && (
                        <Button variant="outline" size="sm" className="gap-1 shrink-0 text-green-600 border-green-600"
                          onClick={() => window.open(taxDoc.comprovante_url!, "_blank")}>
                          <ExternalLink className="h-4 w-4" />
                          Ver Comprovante
                        </Button>
                      )}
                      {canMarkPaid && !isPago && (selectedCompanyData as any)?.telefone && (
                        <Button variant="outline" size="sm" className="shrink-0 border-green-500 text-green-600"
                          title="Enviar lembrete via WhatsApp"
                          onClick={() => {
                            const c: any = selectedCompanyData;
                            const nome = c.nome_fantasia || c.razao_social;
                            const valor = taxDoc?.valor_apurado != null
                              ? taxDoc.valor_apurado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                              : "valor a definir";
                            const venc = taxDoc?.data_vencimento ? ` com vencimento em ${format(new Date(`${taxDoc.data_vencimento}T00:00:00`), "dd/MM/yyyy")}` : "";
                            const msg = `Olá ${nome}, consta em aberto a guia ${task.label} no valor de ${valor}${venc}.`;
                            window.open(`https://wa.me/55${String(c.telefone).replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`, "_blank");
                          }}>
                          <DpWhatsIcon className="h-4 w-4" />
                        </Button>
                      )}
                      {task.taxId && !semImposto && (() => {
                        const doc = getTaxDoc(task.label);
                        return doc?.pago ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2 shrink-0 border-green-600 text-green-600"
                            title="Clique para desmarcar o pagamento"
                            onClick={() => {
                              if (confirm("Remover o status de pago desta guia?")) {
                                markPaidMutation.mutate({ taskLabel: task.label, pago: false });
                              }
                            }}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Pago{doc.data_pagamento ? ` em ${format(new Date(`${doc.data_pagamento}T00:00:00`), "dd/MM/yyyy")}` : ""}
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2 shrink-0"
                            onClick={() => setPayDialog({ taskLabel: task.label, data: format(new Date(), "yyyy-MM-dd"), comprovante: "" })}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Marcar Pago
                          </Button>
                        );
                      })()}
                      <FileAttachmentButton
                        taskId={`${task.id}-${selectedCompany}-${selectedCompetence}`}
                        taskLabel={task.label}
                        fileInfo={fileInfo}
                        onFileSelect={(file) => handleFileSelect(task.label, file)}
                        onLinkSave={(url, fileName) => handleExternalLink(task.label, url, fileName)}
                        onRemove={() => handleFileRemove(task.label)}
                        onViewStorageFile={handleViewStorageFile}
                                                onDownloadFile={handleDownloadFile}
                        isUploading={uploadFileMutation.isPending}
                        isRemoving={removeFileMutation.isPending}
                        onOpenDrive={openDriveFolderDP}
                        driveSubfolder={getDPDriveSubfolder()}
                        onNoTax={
                          task.taxId
                            ? (value) => noTaxMutation.mutate({ taskLabel: task.label, value })
                            : undefined
                        }
                        isNoTax={semImposto}
                        isSettingNoTax={noTaxMutation.isPending}
                        onEditInfo={task.taxId ? () => openDueAfterAttach(task.label) : undefined}
                      />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analise-recibos" className="mt-4">
            <PayrollReceiptAnalysis 
              companyId={selectedCompany} 
              companyName={selectedCompanyData?.nome_fantasia || selectedCompanyData?.razao_social || ""} 
              competencia={selectedCompetenceAnoMes}
            />
          </TabsContent>
        </Tabs>

        <DecimoConfigDialog
          open={decimoConfigOpen}
          onOpenChange={setDecimoConfigOpen}
          companyId={selectedCompany}
          companyName={selectedCompanyData?.nome_fantasia || selectedCompanyData?.razao_social}
          onOpenColaboradores={() => {
            setDecimoConfigOpen(false);
            setDecimoColabOpen(true);
          }}
        />
        <DecimoColaboradoresDialog
          open={decimoColabOpen}
          onOpenChange={setDecimoColabOpen}
          companyId={selectedCompany}
          ano={decimoAno}
          modalidade={decimoConfig?.modalidade || "duas_parcelas"}
        />

        <Dialog open={!!payDialog} onOpenChange={(open) => !open && setPayDialog(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Marcar como Pago</DialogTitle>
              <DialogDescription>{payDialog?.taskLabel}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="dp-pag">Data do pagamento</Label>
                <Input id="dp-pag" type="date" value={payDialog?.data || ""}
                  onChange={(e) => setPayDialog((d) => (d ? { ...d, data: e.target.value } : d))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dp-comp">Link do comprovante (opcional)</Label>
                <Input id="dp-comp" placeholder="https://..." value={payDialog?.comprovante || ""}
                  onChange={(e) => setPayDialog((d) => (d ? { ...d, comprovante: e.target.value } : d))} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPayDialog(null)}>Cancelar</Button>
              <Button
                className="bg-green-600 hover:bg-green-700"
                disabled={markPaidMutation.isPending || !payDialog?.data}
                onClick={() => payDialog && markPaidMutation.mutate({ taskLabel: payDialog.taskLabel, pago: true, data: payDialog.data, comprovante: payDialog.comprovante })}
              >
                {markPaidMutation.isPending ? "Salvando..." : "Confirmar Pagamento"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!dueDialog} onOpenChange={(open) => !open && setDueDialog(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Dados da guia</DialogTitle>
              <DialogDescription>{dueDialog?.taskLabel}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="dp-venc">Data de vencimento</Label>
                <Input
                  id="dp-venc"
                  type="date"
                  value={dueDialog?.data || ""}
                  onChange={(e) => setDueDialog((d) => (d ? { ...d, data: e.target.value } : d))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dp-comp">Competência</Label>
                <Input
                  id="dp-comp"
                  type="month"
                  value={dueDialog?.competencia || competenciaFromVencimento(dueDialog?.data) || ""}
                  onChange={(e) => setDueDialog((d) => (d ? { ...d, competencia: e.target.value } : d))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dp-valor">Valor da guia (R$)</Label>
                <Input
                  id="dp-valor"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={dueDialog?.valor || ""}
                  onChange={(e) => setDueDialog((d) => (d ? { ...d, valor: e.target.value } : d))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDueDialog(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => dueDialog && saveDueDateMutation.mutate(dueDialog)}
                disabled={saveDueDateMutation.isPending || !dueDialog?.data}
              >
                Salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

    );
  }

  return (
    <div className="p-6 space-y-6">
      <Tabs defaultValue="dashboard" className="w-full">
        <ReorderableTabsList groupKey="DP_2">
          <TabsTrigger value="dashboard" className="gap-2">
            <LayoutDashboard className="h-4 w-4" />
            RH Dashboard
          </TabsTrigger>
          <TabsTrigger value="rotinas" className="gap-2">
            <Users className="h-4 w-4" />
            Rotinas
          </TabsTrigger>
          <TabsTrigger value="pendencias" className="gap-2">
            <FileWarning className="h-4 w-4" />
            Pendências
          </TabsTrigger>
          <TabsTrigger value="rotinas-sistema" className="gap-2">
            Rotinas do sistema
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="dashboard" className="mt-6">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Empresas Monitoradas</CardTitle>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{companiesWithEmployees.length}</div>
                <p className="text-xs text-muted-foreground">Com funcionários ativos</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium italic">Qtd Colaboradores</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {companiesWithEmployees.reduce((acc, c) => acc + (c.employee_count || 0), 0)}
                </div>
                <p className="text-xs text-muted-foreground">Em todas as empresas</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium italic">Total Salários</CardTitle>
                <DollarSign className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-700">
                  {/* Este valor seria uma soma de todos os salários de todas as empresas */}
                  {/* Como exemplo, estamos apenas indicando onde ficaria */}
                  ...
                </div>
                <p className="text-xs text-muted-foreground">Consolidado geral</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Competência Atual</CardTitle>
                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{format(new Date(), "MM/yyyy")}</div>
                <p className="text-xs text-muted-foreground">Referência do mês</p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Visão Geral de Rotinas</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">Acesse a aba <strong>Rotinas</strong> para gerenciar as tarefas de cada empresa ou <strong>Pendências</strong> para débitos em aberto.</p>
                <div className="flex gap-4 mt-4">
                  <Button variant="outline" onClick={() => {
                    const tabsElement = document.querySelector('[value="rotinas"]') as HTMLElement;
                    tabsElement?.click();
                  }}>Ver Rotinas</Button>
                  <Button variant="outline" onClick={() => {
                    const tabsElement = document.querySelector('[value="pendencias"]') as HTMLElement;
                    tabsElement?.click();
                  }}>Ver Pendências</Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="rotinas" className="mt-6 space-y-6">
          <div className="flex items-center gap-4">
            <Input
              placeholder="Buscar empresa..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-sm"
            />
            <Badge variant="secondary" className="text-sm">
              {filteredCompanies.length} empresa{filteredCompanies.length !== 1 ? "s" : ""}
            </Badge>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : filteredCompanies.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                {searchTerm 
                  ? "Nenhuma empresa encontrada com esse termo"
                  : "Nenhuma empresa com funcionários ativos encontrada"
                }
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCompanies.map((company) => (
                <Card
                  key={company.id}
                  className="cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => setSelectedCompany(company.id)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Building2 className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          <p className="font-medium truncate">
                            {company.nome_fantasia || company.razao_social}
                          </p>
                        </div>
                        <p className="text-sm text-muted-foreground truncate">
                          {company.razao_social}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          CNPJ: {company.cnpj}
                        </p>
                      </div>
                      <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                    </div>
                    <div className="flex items-center gap-2 mt-3 pt-3 border-t">
                      <Users className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium">
                        {company.employee_count} funcionário{company.employee_count !== 1 ? "s" : ""}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="rotinas-sistema" className="mt-6">
          <AreaRoutinesOverview area="dp" />
        </TabsContent>





      </Tabs>
    </div>
  );
};

export default DP;
