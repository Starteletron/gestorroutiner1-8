import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Check, AlertTriangle, Briefcase, Plus, Search, Trash2, Pencil, Loader2,
  Paperclip, X, Warehouse, ScanBarcode, PackageCheck, FileSpreadsheet,
  Puzzle, Package, Filter, ChevronRight, ChevronDown, Layers, FileDown,
  RefreshCw, Link, Ban
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import StandaloneSerialsImportDialog from "./StandaloneSerialsImportDialog";
import { ModelSelector } from "./ModelSelector";
import { BulkEditSerialsDialog } from "./BulkEditSerialsDialog";

type SnStatus = "disponivel" | "uso_interno" | "avariado" | "indisponivel" | "expedido";

const STATUS_OPTIONS: { value: SnStatus; label: string; description: string; icon: any; color: string }[] = [
  { value: "disponivel", label: "Disponível", description: "Pode ser usado na expedição", icon: Check, color: "text-emerald-500" },
  { value: "uso_interno", label: "Para uso interno", description: "Separado – não expedir", icon: Briefcase, color: "text-blue-500" },
  { value: "avariado", label: "Avaria", description: "Com defeito – não expedir", icon: AlertTriangle, color: "text-orange-500" },
  { value: "indisponivel", label: "Indisponível", description: "Bloqueado – não expedir", icon: Ban, color: "text-muted-foreground" },
];

interface Props {
  companyId: string;
}

interface SerialRow {
  id: string;
  serial_number: string;
  product_name: string;
  product_id: string | null;
  status: string;
  motivo: string | null;
  observacoes: string | null;
  anexos: any;
  warehouse_id: string | null;
  source_branch_id: string | null;
  created_at: string;
  updated_at: string;
  is_kit?: boolean;
  product_model_name?: string;
  expedition_nfe?: string | null;
  expedition_id?: string;
}

const emptyForm = {
  id: "",
  serial_number: "",
  product_name: "",
  product_id: "",
  status: "disponivel" as SnStatus,
  warehouse_id: "",
  source_branch_id: "",
  motivo: "",
  observacoes: "",
  anexos: [] as { url: string; name: string }[],
};

export default function StandaloneSerialsTab({ companyId }: Props) {
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = usePersistentFilter("StandaloneSerialsTab:search", "");
  const [statusFilter, setStatusFilter] = usePersistentFilter("StandaloneSerialsTab:statusFilter", "todos");
  const [typeFilter, setTypeFilter] = usePersistentFilter("StandaloneSerialsTab:typeFilter", "todos");
  const [branchFilter, setBranchFilter] = usePersistentFilter("StandaloneSerialsTab:branchFilter", "todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [importOpen, setImportOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SerialRow | null>(null);
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set());
  const [justImported, setJustImported] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmStatusChange, setConfirmStatusChange] = useState<{ ids: string[], status: SnStatus } | null>(null);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);

  // Efeito para limpar o destaque de "novo" após alguns minutos ou ao navegar
  useEffect(() => {
    if (justImported) {
      const timer = setTimeout(() => setJustImported(false), 1000 * 60 * 5);
      return () => clearTimeout(timer);
    }
  }, [justImported]);

  const isMatriz = !(user as any)?.company?.matriz_id;

  const { data: branches = [] } = useQuery({
    queryKey: ["company-branches-sns", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_company_branches", { p_company_id: companyId });
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const allUnits = useMemo(() => {
    return [
      { id: companyId, nome: "Matriz" },
      ...branches.map((b: any) => ({ id: b.id, nome: b.nome_fantasia || b.razao_social || "Filial" }))
    ];
  }, [companyId, branches]);

  const { data: warehouses = [] } = useQuery({
    queryKey: ["standalone-sn-warehouses", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouses").select("id, nome").eq("company_id", companyId).eq("ativo", true).order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const { data: serialsResponse, isLoading } = useQuery({
    queryKey: ["standalone-serials", companyId],
    queryFn: async () => {
      let allSns: any[] = [];
      let from = 0;
      const step = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await (supabase
          .from("standalone_serials" as any)
          .select("*")
          .eq("company_id", companyId)
          .order("updated_at", { ascending: false })
          .order("created_at", { ascending: false })
          .range(from, from + step - 1) as any);
        
        if (error) throw error;
        
        if (data && data.length > 0) {
          allSns = [...allSns, ...data];
          from += step;
          hasMore = data.length === step;
        } else {
          hasMore = false;
        }
      }

      const rows = allSns as SerialRow[];
      if (rows.length === 0) return { serials: [], totalCount: 0 };

      // 2. Buscar Kits, Modelos e Expedições vinculadas
      const [{ data: kits }, { data: models }, { data: expeditionLinks }] = await Promise.all([
        supabase.from("product_kits").select("sku, id").eq("company_id", companyId).eq("active", true),
        supabase.from("product_models" as any).select("id, name").eq("company_id", companyId),
        supabase
          .from("warehouse_expedition_items")
          .select("serial_number_ids, warehouse_expeditions(id, numero_nota)")
          .not("serial_number_ids", "is", null)
          .in("expedition_id", Array.from(new Set(rows.map(r => (r as any).expedition_id).filter(Boolean))))
      ]);
      
      const kitIds = new Set(kits?.map(k => k.id).filter(Boolean));
      const kitSkus = new Set(kits?.map(k => String(k.sku).trim().toUpperCase()).filter(Boolean));
      const modelMap = new Map(((models as any[]) || []).map(m => [m.id, m.name]));

      // Mapear NFs para SNs
      const snToNfe = new Map<string, { id: string, nfe: string }>();
      expeditionLinks?.forEach((link: any) => {
        const exp = link.warehouse_expeditions;
        if (exp && link.serial_number_ids) {
          link.serial_number_ids.forEach((snId: string) => {
            snToNfe.set(snId, { id: exp.id, nfe: exp.numero_nota });
          });
        }
      });

      // 3. Cruzar informações
      const mappedSerials = rows.map(row => {
        let isKit = false;
        if (row.product_id && kitIds.has(row.product_id)) {
          isKit = true;
        } else if (row.product_name) {
          const nameUpper = row.product_name.trim().toUpperCase();
          if (kitSkus.has(nameUpper)) {
            isKit = true;
          }
        }
        
        const updatedAt = row.updated_at || row.created_at;
        const now = new Date();
        const diffMinutes = (now.getTime() - new Date(updatedAt).getTime()) / (1000 * 60);
        const isNew = diffMinutes < 10; // Destaque para o que foi atualizado nos últimos 10 minutos
        
        return { 
          ...row, 
          is_kit: isKit,
          is_new_import: isNew,
          product_model_name: row.product_id ? modelMap.get(row.product_id) : undefined,
          expedition_nfe: snToNfe.get(row.id)?.nfe,
          expedition_id: snToNfe.get(row.id)?.id
        };
      });

      return { serials: mappedSerials, totalCount: mappedSerials.length };
    },
    enabled: !!companyId,
    refetchOnMount: "always",
    staleTime: 0,
  });

  const serials = serialsResponse?.serials || [];
  const totalInDb = serialsResponse?.totalCount || 0;

  const filtered = useMemo(() => {
    // Suporte a pesquisa multi-linha (um SN por linha)
    const searchTerms = search.split(/\n|,|;/)
      .map(t => t.trim().toLowerCase())
      .filter(t => t.length > 0);

    return serials.filter((s) => {
      const okStatus = statusFilter === "todos" || s.status === statusFilter;
      const okType = typeFilter === "todos" 
        || (typeFilter === "kit" && s.is_kit)
        || (typeFilter === "unidade" && !s.is_kit);
      const okBranch = branchFilter === "todos" || (branchFilter === companyId ? (!s.source_branch_id || s.source_branch_id === companyId) : s.source_branch_id === branchFilter);
      
      const statusObj = STATUS_OPTIONS.find(o => o.value === s.status);
      const statusLabel = statusObj?.label.toLowerCase() || "";
      const reason = (s.motivo || "").toLowerCase();
      const obs = (s.observacoes || "").toLowerCase();
      const serial = s.serial_number.toLowerCase();
      const product = (s.product_name || "").toLowerCase();
      const model = (s.product_model_name || "").toLowerCase();
      const nfe = (s.expedition_nfe || "").toLowerCase();

      let okSearch = true;
      if (searchTerms.length > 0) {
        okSearch = searchTerms.some(term => 
          serial.includes(term) ||
          product.includes(term) ||
          model.includes(term) ||
          nfe.includes(term) ||
          statusLabel.includes(term) ||
          reason.includes(term) ||
          obs.includes(term)
        );
      }
      
      return okStatus && okType && okBranch && okSearch;
    });
  }, [serials, search, statusFilter, typeFilter, branchFilter]);

  const counts = useMemo(() => ({
    total: filtered.length,
    disponivel: filtered.filter((s) => s.status === "disponivel").length,
    uso_interno: filtered.filter((s) => s.status === "uso_interno").length,
    avariado: filtered.filter((s) => s.status === "avariado").length,
    indisponivel: filtered.filter((s) => s.status === "indisponivel").length,
    expedido: filtered.filter((s) => s.status === "expedido").length,
    modelosAtivos: new Set(filtered.map(s => s.product_model_name).filter(Boolean)).size,
  }), [filtered]);

  const grouped = useMemo(() => {
    const groups: Record<string, SerialRow[]> = {};
    filtered.forEach(row => {
      const modelName = row.product_model_name || "Sem Modelo";
      if (!groups[modelName]) groups[modelName] = [];
      groups[modelName].push(row);
    });
    return groups;
  }, [filtered]);

  const toggleModel = (model: string) => {
    setExpandedModels(prev => {
      const next = new Set(prev);
      if (next.has(model)) next.delete(model);
      else next.add(model);
      return next;
    });
  };

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteBulkOpen, setDeleteBulkOpen] = useState(false);

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filtered.map(r => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(x => x !== id));
    }
  };


  const openNew = () => { setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (row: SerialRow) => {
    setForm({
      id: row.id,
      serial_number: row.serial_number,
      product_name: row.product_name,
      product_id: row.product_id || "",
      status: (["disponivel", "uso_interno", "avariado", "indisponivel"].includes(row.status) ? row.status : "disponivel") as SnStatus,
      warehouse_id: row.warehouse_id || "",
      source_branch_id: row.source_branch_id || "",
      motivo: row.motivo || "",
      observacoes: row.observacoes || "",
      anexos: Array.isArray(row.anexos) ? row.anexos : [],
    });
    setDialogOpen(true);
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const uploaded: { url: string; name: string }[] = [];
      for (const file of Array.from(files)) {
        const path = `${companyId}/standalone-sn/${Date.now()}-${file.name}`;
        const { error } = await supabase.storage.from("damage-photos").upload(path, file);
        if (error) throw error;
        const { data } = supabase.storage.from("damage-photos").getPublicUrl(path);
        uploaded.push({ url: data.publicUrl, name: file.name });
      }
      setForm((f) => ({ ...f, anexos: [...f.anexos, ...uploaded] }));
    } catch (err: any) {
      toast({ title: "Erro no upload", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!form.serial_number.trim()) throw new Error("Informe o número de série");
      if (!form.product_name.trim()) throw new Error("Informe o nome do produto");
      if (form.status !== "disponivel" && !form.motivo.trim()) throw new Error("Informe o motivo");

      const payload: any = {
        company_id: companyId,
        serial_number: form.serial_number.trim(),
        product_name: form.product_name.trim(),
        product_id: form.product_id || null,
        status: form.status,
        warehouse_id: form.warehouse_id || null,
        source_branch_id: form.source_branch_id || null,
        motivo: form.status === "disponivel" ? null : form.motivo.trim(),
        observacoes: form.observacoes.trim() || null,
        anexos: form.anexos,
      };

      if (form.id) {
        const { error } = await (supabase.from("standalone_serials" as any).update(payload).eq("id", form.id) as any);
        if (error) throw error;
      } else {
        payload.created_by = user?.id || null;
        const { error } = await (supabase.from("standalone_serials" as any).insert(payload) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: form.id ? "SN atualizado" : "SN cadastrado" });
      qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
      setDialogOpen(false);
      setForm(emptyForm);
    },
    onError: (e: any) => toast({
      title: "Erro ao salvar",
      description: String(e.message).includes("standalone_serials_company_sn_uidx")
        ? "Já existe um SN com esse número nesta empresa."
        : e.message,
      variant: "destructive",
    }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("standalone_serials" as any).delete().eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "SN removido" });
      qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
      setDeleteTarget(null);
    },
    onError: (e: any) => toast({ title: "Erro ao remover", description: e.message, variant: "destructive" }),
  });

  const removeBulk = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await (supabase.from("standalone_serials" as any).delete().in("id", ids) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: `${selectedIds.length} SN(s) removidos` });
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
      setDeleteBulkOpen(false);
    },
    onError: (e: any) => toast({ title: "Erro ao remover em massa", description: e.message, variant: "destructive" }),
  });

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      const { data, error } = await (supabase as any).rpc("force_sync_company_sns", { p_company_id: companyId });
      if (error) throw error;
      toast({ 
        title: "Sincronização concluída", 
        description: data > 0 ? `${data} SNs foram corrigidos para 'expedido'.` : "Todos os status já estão sincronizados."
      });
      qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
    } catch (e: any) {
      toast({ title: "Erro na sincronização", description: e.message, variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      disponivel: { label: "Disponível", cls: isDark ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" : "bg-emerald-50 text-emerald-700 border-emerald-200" },
      uso_interno: { label: "Para uso interno", cls: isDark ? "bg-blue-500/15 text-blue-300 border-blue-500/30" : "bg-blue-50 text-blue-700 border-blue-200" },
      avariado: { label: "Avaria", cls: isDark ? "bg-orange-500/15 text-orange-300 border-orange-500/30" : "bg-orange-50 text-orange-700 border-orange-200" },
      indisponivel: { label: "Indisponível", cls: "bg-muted text-muted-foreground border-border" },
      expedido: { label: "Expedido", cls: isDark ? "bg-slate-500/15 text-slate-300 border-slate-500/30" : "bg-slate-100 text-slate-700 border-slate-200" },
    };
    const cfg = map[status] || map.disponivel;
    return <Badge variant="outline" className={cn("text-[10px] font-medium", cfg.cls)}>{cfg.label}</Badge>;
  };

  const warehouseName = (id: string | null) => warehouses.find((w: any) => w.id === id)?.nome || "—";
  const unitName = (id: string | null) => allUnits.find((u: any) => u.id === id)?.nome || (id ? "—" : "Matriz");

    const lastUpdate = useMemo(() => {
    if (!serials.length) return null;
    const sorted = [...serials].sort((a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime());
    return sorted[0].updated_at || sorted[0].created_at;
  }, [serials]);

  const hasActiveFilters = search !== "" || statusFilter !== "todos" || typeFilter !== "todos" || branchFilter !== "todos";

  return (
    <div className="space-y-4">
      {hasActiveFilters && counts.total < totalInDb && (
        <div className={cn(
          "flex items-center justify-between px-3 py-2 rounded-md border text-xs",
          isDark ? "bg-amber-500/10 border-amber-500/20 text-amber-200" : "bg-amber-50 border-amber-200 text-amber-800"
        )}>
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5" />
            <span>Mostrando {counts.total} de {totalInDb} registros (filtros ativos).</span>
          </div>
          <Button 
            variant="ghost" 
            size="sm" 
            className="h-7 text-[10px] px-2 hover:bg-amber-500/20"
            onClick={() => {
              setSearch("");
              setStatusFilter("todos");
              setTypeFilter("todos");
              setBranchFilter("todos");
            }}
          >
            Limpar filtros
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-7 gap-4">
        {[
          { label: "Total no Banco", value: totalInDb, cls: theme.textPrimary },
          { label: "Filtrados", value: counts.total, cls: theme.textPrimary },
          { label: "Disponíveis", value: counts.disponivel, cls: isDark ? "text-emerald-400" : "text-emerald-600" },
          { label: "Para uso interno", value: counts.uso_interno, cls: isDark ? "text-blue-400" : "text-blue-600" },
          { label: "Avarias", value: counts.avariado, cls: isDark ? "text-orange-400" : "text-orange-600" },
          { label: "Indisponíveis", value: counts.indisponivel, cls: theme.textSecondary },
          { 
            label: "Última Carga", 
            value: lastUpdate ? new Date(lastUpdate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : "—", 
            cls: cn("text-sm pt-2", theme.textSecondary) 
          },
        ].map((k) => (
          <div key={k.label} className={cn(
            "p-3 rounded-lg border transition-all duration-200",
            isDark ? "bg-white/5 border-white/10" : "bg-slate-50 border-slate-200"
          )}>
            <p className={cn("text-[10px] uppercase tracking-wider font-medium mb-1", theme.textSecondary)}>{k.label}</p>
            <p className={cn(typeof k.value === 'number' ? "text-2xl font-bold tabular-nums" : "font-medium", k.cls)}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[250px] max-w-sm">
          <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
          <Textarea
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar SNs (um por linha)..."
            className={cn(
              "pl-8 text-xs py-1 min-h-[32px] max-h-[120px] resize-none overflow-y-auto",
              isDark && "bg-white/5 border-white/15 text-white placeholder:text-slate-500"
            )}
            rows={1}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = '32px';
              target.style.height = (target.scrollHeight) + 'px';
            }}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className={cn("h-8 w-[140px] text-xs", isDark && "bg-white/5 border-white/15 text-white")}>
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos status</SelectItem>
            <SelectItem value="disponivel">Disponíveis</SelectItem>
            <SelectItem value="uso_interno">Para uso interno</SelectItem>
            <SelectItem value="avariado">Avarias</SelectItem>
            <SelectItem value="indisponivel">Indisponíveis</SelectItem>
            <SelectItem value="expedido">Expedidos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={branchFilter} onValueChange={setBranchFilter}>
          <SelectTrigger className={cn("h-8 w-[140px] text-xs", isDark && "bg-white/5 border-white/15 text-white")}>
            <div className="flex items-center gap-2">
              <Warehouse className="h-3 w-3 opacity-50" />
              <SelectValue placeholder="Unidade" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas unidades</SelectItem>
            {allUnits.map(u => (
              <SelectItem key={u.id} value={u.id}>{u.nome}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className={cn("h-8 w-[120px] text-xs", isDark && "bg-white/5 border-white/15 text-white")}>
            <div className="flex items-center gap-2">
              <Filter className="h-3 w-3 opacity-50" />
              <SelectValue placeholder="Tipo" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos tipos</SelectItem>
            <SelectItem value="kit">Apenas Kits</SelectItem>
            <SelectItem value="unidade">Apenas Unidades</SelectItem>
          </SelectContent>
        </Select>
        <Button 
          size="sm" 
          variant="outline" 
          onClick={handleForceSync} 
          disabled={syncing}
          className="h-8 text-xs"
        >
          {syncing ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
          Sincronizar status
        </Button>
        <Button size="sm" variant="outline" onClick={() => setImportOpen(true)} className="h-8 text-xs">
          <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" /> Importar planilha
        </Button>
        <Button 
          size="sm" 
          variant="outline" 
          className="h-8 text-xs"
          onClick={() => {
            const rows: string[] = [];
            // Header
            rows.push(["Modelo", "Número de Série", "Produto", "Tipo", "Status", "Unidade", "Armazém", "Nota fiscal", "Motivo/Observações"].join(";"));
            
            // Data
            filtered.forEach(row => {
              const modelName = row.product_model_name || "Sem Modelo";
              const typeLabel = row.is_kit ? "Kit" : "Unidade";
              const statusLabel = STATUS_OPTIONS.find(o => o.value === row.status)?.label || row.status;
              const wName = warehouseName(row.warehouse_id);
              const obs = [row.motivo, row.observacoes].filter(Boolean).join(" — ") || "";
              
              const csvLine = [
                modelName,
                row.serial_number,
                row.product_name,
                typeLabel,
                statusLabel,
                unitName(row.source_branch_id),
                wName,
                row.expedition_nfe || "",
                obs
              ].map(v => {
                const s = String(v || "").replace(/"/g, '""');
                return /[",;\n]/.test(s) ? `"${s}"` : s;
              }).join(";");
              
              rows.push(csvLine);
            });

            const csv = "\uFEFF" + rows.join("\n");
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `relatorio-sn-avulso-${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            toast({ title: "Relatório gerado", description: `${filtered.length} itens exportados.` });
          }}
        >
          <FileDown className="h-3.5 w-3.5 mr-1.5" /> Gerar Relatório
        </Button>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 border-l border-white/10 pl-2 ml-1">
            <Button size="sm" variant="outline" className="h-8 text-xs bg-blue-500/10 text-blue-300 border-blue-500/20 hover:bg-blue-500/20" onClick={() => setBulkEditOpen(true)}>
              <Pencil className="h-3 w-3 mr-1" /> Editar em Lote
            </Button>
            <Select onValueChange={async (status: SnStatus) => {
              if (!status) return;
              
              const hasExpedidos = filtered
                .filter(s => selectedIds.includes(s.id))
                .some(s => s.status === 'expedido');
              
              if (hasExpedidos && status !== 'expedido') {
                setConfirmStatusChange({ ids: selectedIds, status });
                return;
              }

              try {
                const { error } = await (supabase
                  .from("standalone_serials" as any)
                  .update({ status, updated_at: new Date().toISOString() })
                  .in("id", selectedIds) as any);
                if (error) throw error;
                toast({ title: "Status atualizado", description: `${selectedIds.length} SN(s) alterados para ${status}.` });
                qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
                setSelectedIds([]);
              } catch (e: any) {
                toast({ title: "Erro ao atualizar", description: e.message, variant: "destructive" });
              }
            }}>
              <SelectTrigger className={cn("h-8 w-[130px] text-xs", isDark && "bg-blue-500/10 border-blue-500/30 text-blue-300")}>
                <SelectValue placeholder="Alterar Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="disponivel">Disponível</SelectItem>
                <SelectItem value="uso_interno">Para uso interno</SelectItem>
                <SelectItem value="avariado">Avaria</SelectItem>
                <SelectItem value="indisponivel">Indisponível</SelectItem>
              </SelectContent>
            </Select>

            <Button
              size="sm"
              variant="destructive"
              onClick={() => setDeleteBulkOpen(true)}
              className="h-8 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Excluir ({selectedIds.length})
            </Button>
          </div>
        )}
        <Button size="sm" onClick={openNew} className="h-8 text-xs ml-auto">
          <Plus className="h-3.5 w-3.5 mr-1.5" /> Cadastrar SN
        </Button>
      </div>


      <p className={cn("text-[11px]", theme.textSecondary)}>
        SNs cadastrados aqui não pertencem a nenhum produto: ficam disponíveis para serem referenciados e expedidos na hora da expedição
        (por exemplo, na montagem de kits). SNs com avaria, para uso interno ou indisponíveis não ficam disponíveis para expedição.
      </p>

      <div className={cn("rounded-md border overflow-x-auto", isDark ? "border-white/10" : "border-slate-200")}>
        <table className="w-full text-xs">
          <thead className={cn(isDark ? "bg-white/5" : "bg-slate-50")}>
            <tr className={cn("text-left", theme.textSecondary)}>
              <th className="px-3 py-2 font-medium w-10">
                <Checkbox
                  checked={filtered.length > 0 && selectedIds.length === filtered.length}
                  onCheckedChange={(checked) => handleSelectAll(!!checked)}
                />
              </th>
              <th className="px-3 py-2 font-medium">Número de série</th>
              <th className="px-3 py-2 font-medium">Produto</th>
              <th className="px-3 py-2 font-medium text-center">Tipo</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Unidade</th>
              <th className="px-3 py-2 font-medium">Armazém</th>
              <th className="px-3 py-2 font-medium">Nota fiscal</th>
              <th className="px-3 py-2 font-medium">Motivo / Observações</th>
              <th className="px-3 py-2 font-medium text-center">Anexos</th>
              <th className="px-3 py-2 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={11} className={cn("px-3 py-8 text-center", theme.textSecondary)}>
                <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Carregando...
              </td></tr>
            )}
            {!isLoading && filtered.length === 0 && (
              <tr><td colSpan={11} className={cn("px-3 py-10 text-center", theme.textSecondary)}>
                <ScanBarcode className="h-6 w-6 mx-auto mb-2 opacity-50" />
                Nenhum SN avulso cadastrado.
              </td></tr>
            )}
            {Object.entries(grouped).map(([modelName, rows]) => {
              const isExpanded = expandedModels.has(modelName);
              const modelCounts = {
                total: rows.length,
                disponivel: rows.filter(r => r.status === 'disponivel').length
              };

              return (
                <Fragment key={modelName}>
                  <tr 
                    className={cn(
                      "cursor-pointer transition-colors",
                      isDark ? "bg-white/5 hover:bg-white/10" : "bg-slate-50 hover:bg-slate-100"
                    )}
                    onClick={() => toggleModel(modelName)}
                  >
                    <td className="px-3 py-3" onClick={e => e.stopPropagation()}>
                      <Checkbox
                        checked={rows.every(r => selectedIds.includes(r.id))}
                        onCheckedChange={(checked) => {
                          const ids = rows.map(r => r.id);
                          if (checked) {
                            setSelectedIds(prev => Array.from(new Set([...prev, ...ids])));
                          } else {
                            setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
                          }
                        }}
                      />
                    </td>
                    <td colSpan={10} className="px-3 py-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {isExpanded ? <ChevronDown className="h-4 w-4 opacity-50" /> : <ChevronRight className="h-4 w-4 opacity-50" />}
                          <Layers className="h-4 w-4 text-primary opacity-70" />
                          <span className={cn("font-semibold", theme.textPrimary)}>
                            {modelName} 
                            <span className={cn("ml-2 font-normal text-[10px]", theme.textSecondary)}>
                              ({modelCounts.total} SNs)
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center gap-3 mr-4">
                          <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
                            {modelCounts.disponivel} Disponíveis
                          </Badge>
                          {modelCounts.total - modelCounts.disponivel > 0 && (
                            <Badge variant="outline" className="text-[10px] bg-orange-500/10 text-orange-500 border-orange-500/20">
                              {modelCounts.total - modelCounts.disponivel} Indisponíveis
                            </Badge>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                  {isExpanded && rows.map((row) => (
                    <tr key={row.id} className={cn("border-t", isDark ? "border-white/5 hover:bg-white/5" : "border-slate-100 hover:bg-slate-50")}>
                      <td className="px-3 py-2 pl-6">
                        <Checkbox
                          checked={selectedIds.includes(row.id)}
                          onCheckedChange={(checked) => handleSelectRow(row.id, !!checked)}
                        />
                      </td>
                      <td className={cn("px-3 py-2 font-mono pl-8", theme.textPrimary)}>
                        {row.serial_number}
                        {(row as any).is_new_import && (
                          <Badge variant="outline" className="ml-2 text-[8px] bg-blue-500/10 text-blue-400 border-blue-500/20 py-0 px-1">Novo</Badge>
                        )}
                      </td>
                      <td className={cn("px-3 py-2", theme.textPrimary)}>{row.product_name}</td>
                      <td className="px-3 py-2 text-center">
                        {row.is_kit ? (
                          <Badge variant="outline" className={cn("text-[9px] gap-1", isDark ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/20" : "bg-indigo-50 text-indigo-700 border-indigo-100")}>
                            <Puzzle className="h-2.5 w-2.5" /> Kit
                          </Badge>
                        ) : (
                          <Badge variant="outline" className={cn("text-[9px] gap-1", isDark ? "bg-slate-500/10 text-slate-300 border-white/10" : "bg-slate-50 text-slate-600 border-slate-200")}>
                            <Package className="h-2.5 w-2.5" /> Unidade
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2">{statusBadge(row.status)}</td>
                      <td className={cn("px-3 py-2", theme.textSecondary)}>{unitName(row.source_branch_id)}</td>
                      <td className={cn("px-3 py-2", theme.textSecondary)}>{warehouseName(row.warehouse_id)}</td>
                      <td className={cn("px-3 py-2", theme.textSecondary)}>
                        {row.expedition_nfe ? (
                          <div className="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-blue-400 font-medium">
                            <Link className="h-3 w-3" />
                            NF {row.expedition_nfe}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={cn("px-3 py-2 max-w-[280px] truncate", theme.textSecondary)} title={[row.motivo, row.observacoes].filter(Boolean).join(" — ")}>
                        {[row.motivo, row.observacoes].filter(Boolean).join(" — ") || "—"}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {Array.isArray(row.anexos) && row.anexos.length > 0 ? (
                          <span className={cn("inline-flex items-center gap-1", theme.textSecondary)}>
                            <Paperclip className="h-3 w-3" /> {row.anexos.length}
                          </span>
                        ) : <span className={theme.textSecondary}>—</span>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" className={cn("h-7 w-7 p-0", isDark && "text-slate-300 hover:text-white hover:bg-white/10")} onClick={() => openEdit(row)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10" onClick={() => setDeleteTarget(row)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
            </div>


      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={cn("max-w-5xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#0b1730] border-white/10 text-white")}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4" />
              {form.id ? "Editar SN avulso" : "Cadastrar SN avulso"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {form.status !== 'expedido' && serials.find(s => s.id === form.id)?.status === 'expedido' && (
              <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-amber-200 text-[10px] flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                <span>Este SN está marcado como **expedido**. Alterar para disponível pode causar divergência com a expedição vinculada.</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Número de série *</Label>
                <Input
                  value={form.serial_number}
                  onChange={(e) => setForm((f) => ({ ...f, serial_number: e.target.value }))}
                  placeholder="Ex: SN-000123"
                  className={cn("font-mono", isDark && "bg-[#111111] border-white/10 text-white")}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Vincular a um Modelo (Opcional)</Label>
                <ModelSelector
                  companyId={companyId}
                  value={form.product_id}
                  onChange={(id, name) => setForm(f => ({ ...f, product_id: id, product_name: name || f.product_name }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Nome do produto (Identificação) *</Label>
                <Input
                  value={form.product_name}
                  onChange={(e) => setForm((f) => ({ ...f, product_name: e.target.value }))}
                  placeholder="Ex: Módulo controlador X1"
                  className={cn(isDark && "bg-[#111111] border-white/10 text-white")}
                />
              </div>
            </div>

            <div>
              <Label className="text-xs uppercase tracking-wide opacity-70">Situação</Label>
              <RadioGroup
                value={form.status}
                onValueChange={(v) => setForm((f) => ({ ...f, status: v as SnStatus }))}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-2"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    htmlFor={`ss-${opt.value}`}
                    className={cn(
                      "flex items-start gap-2 p-3 border rounded-md cursor-pointer transition",
                      form.status === opt.value
                        ? (isDark ? "border-white/40 bg-white/5" : "border-primary bg-primary/5")
                        : (isDark ? "border-white/10 hover:border-white/20" : "border-border hover:border-foreground/30")
                    )}
                  >
                    <RadioGroupItem id={`ss-${opt.value}`} value={opt.value} className="mt-1" />
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5">
                        <opt.icon className={cn("h-4 w-4", opt.color)} />
                        <span className="text-sm font-medium">{opt.label}</span>
                      </div>
                      <p className="text-[11px] opacity-60 mt-0.5">{opt.description}</p>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wide opacity-70 flex items-center gap-1.5">
                  <Warehouse className="h-3.5 w-3.5" /> Unidade (Matriz/Filial)
                </Label>
                <Select
                  value={form.source_branch_id || "__matriz__"}
                  onValueChange={(v) => setForm((f) => ({ ...f, source_branch_id: v === "__matriz__" ? "" : v }))}
                >
                  <SelectTrigger className={cn(isDark && "bg-[#111111] border-white/10 text-white")}>
                    <SelectValue placeholder="Selecione a unidade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__matriz__">Matriz</SelectItem>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>{b.nome_fantasia || b.razao_social}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wide opacity-70 flex items-center gap-1.5">
                  <Warehouse className="h-3.5 w-3.5" /> Armazém
                </Label>
                <Select
                  value={form.warehouse_id || "__none__"}
                  onValueChange={(v) => setForm((f) => ({ ...f, warehouse_id: v === "__none__" ? "" : v }))}
                >
                  <SelectTrigger className={cn(isDark && "bg-[#111111] border-white/10 text-white")}>
                    <SelectValue placeholder="Selecione um armazém" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Não vinculado</SelectItem>
                    {warehouses.map((w: any) => (
                      <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {form.status !== "disponivel" && (
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {form.status === "avariado" ? "Motivo da avaria *" : form.status === "indisponivel" ? "Motivo da indisponibilidade *" : "Motivo do uso interno *"}
                </Label>
                <Input
                  value={form.motivo}
                  onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))}
                  placeholder={form.status === "avariado" ? "Ex: placa queimada" : form.status === "indisponivel" ? "Ex: aguardando conferência" : "Ex: equipamento de demonstração"}
                  className={cn(isDark && "bg-[#111111] border-white/10 text-white")}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">Observações</Label>
              <Textarea
                value={form.observacoes}
                onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))}
                rows={3}
                placeholder="Detalhes adicionais sobre este SN"
                className={cn(isDark && "bg-[#111111] border-white/10 text-white")}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Documentos / fotos</Label>
                <span className="text-[10px] opacity-60">{form.anexos.length} anexo(s)</span>
              </div>
              <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
              <Button
                type="button" variant="outline" size="sm"
                onClick={() => fileRef.current?.click()} disabled={uploading}
                className={cn("w-full", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}
              >
                {uploading ? <Loader2 className="h-3 w-3 mr-2 animate-spin" /> : <Paperclip className="h-3 w-3 mr-2" />}
                {uploading ? "Enviando..." : "Anexar arquivos"}
              </Button>
              {form.anexos.length > 0 && (
                <div className="space-y-1 pt-1">
                  {form.anexos.map((a, i) => (
                    <div key={i} className={cn("flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded border", isDark ? "border-white/10" : "border-slate-200")}>
                      <a href={a.url} target="_blank" rel="noreferrer" className="truncate hover:underline">{a.name}</a>
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, anexos: f.anexos.filter((_, idx) => idx !== i) }))}
                        className="text-red-500 hover:text-red-600 shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
              Cancelar
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || uploading}>
              {save.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#0b1730] border-white/10 text-white")}>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover SN avulso?</AlertDialogTitle>
            <AlertDialogDescription className={cn(isDark && "text-slate-400")}>
              O SN <span className="font-mono">{deleteTarget?.serial_number}</span> será excluído definitivamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deleteBulkOpen} onOpenChange={setDeleteBulkOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#0b1730] border-white/10 text-white")}>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover em massa?</AlertDialogTitle>
            <AlertDialogDescription className={cn(isDark && "text-slate-400")}>
              Você está prestes a remover <strong>{selectedIds.length}</strong> números de série definitivamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => removeBulk.mutate(selectedIds)}
              disabled={removeBulk.isPending}
            >
              {removeBulk.isPending ? "Removendo..." : "Confirmar Remoção"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!confirmStatusChange} onOpenChange={(o) => !o && setConfirmStatusChange(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#0b1730] border-white/10 text-white")}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Confirmar alteração de status
            </AlertDialogTitle>
            <AlertDialogDescription className={cn(isDark && "text-slate-400")}>
              Alguns dos SNs selecionados já possuem o status <strong>expedido</strong>. 
              Alterá-los para <strong>{confirmStatusChange?.status}</strong> pode causar divergências entre o estoque físico e os registros de expedição.
              <br /><br />
              Deseja continuar mesmo assim?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={async () => {
                if (!confirmStatusChange) return;
                try {
                  const { error } = await (supabase
                    .from("standalone_serials" as any)
                    .update({ status: confirmStatusChange.status, updated_at: new Date().toISOString() })
                    .in("id", confirmStatusChange.ids) as any);
                  if (error) throw error;
                  toast({ title: "Status atualizado", description: `${confirmStatusChange.ids.length} SN(s) alterados.` });
                  qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
                  setSelectedIds([]);
                } catch (e: any) {
                  toast({ title: "Erro ao atualizar", description: e.message, variant: "destructive" });
                } finally {
                  setConfirmStatusChange(null);
                }
              }}
            >
              Confirmar Alteração
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <StandaloneSerialsImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        companyId={companyId}
        warehouses={warehouses}
        onImported={async () => {
          await qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
          setJustImported(true);
        }}
      />
    </div>
  );
}
