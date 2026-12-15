import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AlertTriangle, Plus, Trash2, Upload, X, Image as ImageIcon, Search, Eye,
  FileText, MessageSquare, History, Send, ExternalLink, Pencil, Save,
  ChevronDown, ChevronRight, Package, Clock, CheckCircle, XCircle, Wrench, Users, Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface DamageDoc { url: string; name: string; size?: number; uploaded_at?: string }

interface DamageForm {
  id?: string;
  product_id: string;
  serial_number_id: string;
  motivo: string;
  descricao: string;
  observacoes: string;
  status: string;
  responsaveis: string[];
  quantidade: number;
  fotos: string[];
  documentos: DamageDoc[];
}

const emptyForm: DamageForm = {
  product_id: "",
  serial_number_id: "",
  motivo: "",
  descricao: "",
  observacoes: "",
  status: "pendente",
  responsaveis: [],
  quantidade: 1,
  fotos: [],
  documentos: [],
};

const STATUS_OPTIONS = [
  { value: "pendente", label: "Pendente", color: "text-yellow-400" },
  { value: "em_analise", label: "Em Análise", color: "text-blue-400" },
  { value: "descartado", label: "Descartado", color: "text-red-400" },
  { value: "reparado", label: "Reparado", color: "text-emerald-400" },
  { value: "devolvido", label: "Devolvido ao Fornecedor", color: "text-purple-400" },
];

const HISTORY_LABELS: Record<string, string> = {
  status: "Status",
  motivo: "Motivo",
  descricao: "Descrição",
  observacoes: "Observações",
  quantidade: "Quantidade",
  fotos: "Fotos",
  documentos: "Documentos",
};

const ProductDamagesTab = () => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState("detalhes");
  const [form, setForm] = useState<DamageForm>(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [newResponsavel, setNewResponsavel] = useState("");
  const [newComment, setNewComment] = useState("");
  const [editingComment, setEditingComment] = useState<{ id: string; text: string } | null>(null);
  const [search, setSearch] = usePersistentFilter("ProductDamagesTab:search", "");
  const [filterStatus, setFilterStatus] = usePersistentFilter("ProductDamagesTab:filterStatus", "todos");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: damages, isLoading } = useQuery({
    queryKey: ["product-damages", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("product_damages" as any)
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: products } = useQuery({
    queryKey: ["pdv-products-list", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku")
        .eq("company_id", selectedCompany.id)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: serialNumbers } = useQuery({
    queryKey: ["product-serial-numbers-damage", selectedCompany?.id, form.product_id],
    queryFn: async () => {
      if (!selectedCompany?.id || !form.product_id) return [];
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number, status")
        .eq("company_id", selectedCompany.id)
        .eq("product_id", form.product_id)
        .order("serial_number");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id && !!form.product_id,
  });

  // Comments
  const { data: comments } = useQuery({
    queryKey: ["product-damage-comments", form.id],
    queryFn: async () => {
      if (!form.id) return [];
      const { data, error } = await supabase
        .from("product_damage_comments" as any)
        .select("*")
        .eq("damage_id", form.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!form.id,
  });

  // History
  const { data: history } = useQuery({
    queryKey: ["product-damage-history", form.id],
    queryFn: async () => {
      if (!form.id) return [];
      const { data, error } = await supabase
        .from("product_damage_history" as any)
        .select("*")
        .eq("damage_id", form.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!form.id,
  });

  // Profiles for history/comments (display author names)
  const userIds = Array.from(new Set([
    ...(comments || []).map((c: any) => c.user_id).filter(Boolean),
    ...(history || []).map((h: any) => h.user_id).filter(Boolean),
  ]));
  const { data: profiles } = useQuery({
    queryKey: ["damage-profiles", userIds.sort().join(",")],
    queryFn: async () => {
      if (userIds.length === 0) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds);
      if (error) throw error;
      return data;
    },
    enabled: userIds.length > 0,
  });
  const profileMap = new Map((profiles || []).map((p: any) => [p.id, p]));
  const getUserName = (uid: string | null, fallback?: string) => {
    if (!uid) return fallback || "Sistema";
    const p = profileMap.get(uid);
    return p?.full_name || p?.email || fallback || "Usuário";
  };

  const saveMutation = useMutation({
    mutationFn: async (data: DamageForm) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");
      const payload: any = {
        company_id: selectedCompany.id,
        product_id: data.product_id || null,
        serial_number_id: data.serial_number_id || null,
        motivo: data.motivo,
        descricao: data.descricao || null,
        observacoes: data.observacoes || null,
        status: data.status,
        responsaveis: data.responsaveis,
        quantidade: data.quantidade,
        fotos: data.fotos,
        documentos: data.documentos,
        created_by: user?.id,
      };
      if (data.id) {
        const { error } = await (supabase.from("product_damages" as any).update(payload).eq("id", data.id) as any);
        if (error) throw error;
        return data.id;
      } else {
        const { data: inserted, error } = await (supabase.from("product_damages" as any).insert(payload).select("id").single() as any);
        if (error) throw error;
        return inserted?.id as string;
      }
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["product-damages"] });
      queryClient.invalidateQueries({ queryKey: ["product-damage-history"] });
      if (id) setForm((prev) => ({ ...prev, id }));
      toast({ title: form.id ? "Avaria atualizada" : "Avaria registrada" });
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("product_damages" as any).delete().eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["product-damages"] });
      setDeleteId(null);
      if (form.id === deleteId) { setDialogOpen(false); setForm(emptyForm); }
      toast({ title: "Avaria removida" });
    },
  });

  const addCommentMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!form.id || !selectedCompany?.id) throw new Error("Salve a avaria primeiro");
      const { error } = await (supabase.from("product_damage_comments" as any).insert({
        damage_id: form.id,
        company_id: selectedCompany.id,
        user_id: user?.id,
        user_name: user?.email || null,
        comment: text,
      }) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      setNewComment("");
      queryClient.invalidateQueries({ queryKey: ["product-damage-comments", form.id] });
    },
    onError: (e: any) => toast({ title: "Erro ao comentar", description: e.message, variant: "destructive" }),
  });

  const updateCommentMutation = useMutation({
    mutationFn: async ({ id, comment }: { id: string; comment: string }) => {
      const { error } = await (supabase.from("product_damage_comments" as any).update({ comment }).eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => {
      setEditingComment(null);
      queryClient.invalidateQueries({ queryKey: ["product-damage-comments", form.id] });
    },
    onError: (e: any) => toast({ title: "Erro ao editar", description: e.message, variant: "destructive" }),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("product_damage_comments" as any).delete().eq("id", id) as any);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["product-damage-comments", form.id] }),
    onError: (e: any) => toast({ title: "Erro ao remover", description: e.message, variant: "destructive" }),
  });

  const handleUploadPhotos = async (files: FileList) => {
    if (!selectedCompany?.id) return;
    setUploading(true);
    const newUrls: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop();
        const path = `${selectedCompany.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from("damage-photos").upload(path, file);
        if (error) throw error;
        const { data: urlData } = supabase.storage.from("damage-photos").getPublicUrl(path);
        newUrls.push(urlData.publicUrl);
      }
      setForm((prev) => ({ ...prev, fotos: [...prev.fotos, ...newUrls] }));
    } catch (err: any) {
      toast({ title: "Erro no upload", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleUploadDocs = async (files: FileList) => {
    if (!selectedCompany?.id) return;
    setUploadingDoc(true);
    const newDocs: DamageDoc[] = [];
    try {
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop();
        const path = `${selectedCompany.id}/docs/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from("damage-photos").upload(path, file);
        if (error) throw error;
        const { data: urlData } = supabase.storage.from("damage-photos").getPublicUrl(path);
        newDocs.push({
          url: urlData.publicUrl,
          name: file.name,
          size: file.size,
          uploaded_at: new Date().toISOString(),
        });
      }
      setForm((prev) => ({ ...prev, documentos: [...prev.documentos, ...newDocs] }));
    } catch (err: any) {
      toast({ title: "Erro no upload", description: err.message, variant: "destructive" });
    } finally {
      setUploadingDoc(false);
    }
  };

  const removePhoto = (i: number) =>
    setForm((prev) => ({ ...prev, fotos: prev.fotos.filter((_, idx) => idx !== i) }));
  const removeDoc = (i: number) =>
    setForm((prev) => ({ ...prev, documentos: prev.documentos.filter((_, idx) => idx !== i) }));

  const addResponsavel = () => {
    const val = newResponsavel.trim();
    if (!val || form.responsaveis.includes(val)) return;
    setForm((prev) => ({ ...prev, responsaveis: [...prev.responsaveis, val] }));
    setNewResponsavel("");
  };
  const removeResponsavel = (i: number) =>
    setForm((prev) => ({ ...prev, responsaveis: prev.responsaveis.filter((_, idx) => idx !== i) }));

  const openEdit = (damage: any) => {
    setForm({
      id: damage.id,
      product_id: damage.product_id || "",
      serial_number_id: damage.serial_number_id || "",
      motivo: damage.motivo || "",
      descricao: damage.descricao || "",
      observacoes: damage.observacoes || "",
      status: damage.status || "pendente",
      responsaveis: damage.responsaveis || [],
      quantidade: damage.quantidade || 1,
      fotos: damage.fotos || [],
      documentos: Array.isArray(damage.documentos) ? damage.documentos : [],
    });
    setDialogTab("detalhes");
    setDialogOpen(true);
  };

  const openNew = () => {
    setForm(emptyForm);
    setDialogTab("detalhes");
    setDialogOpen(true);
  };

  const quickStatusChange = (damageId: string, status: string) => {
    (supabase.from("product_damages" as any).update({ status }).eq("id", damageId) as any).then(({ error }: any) => {
      if (error) toast({ title: "Erro", description: error.message, variant: "destructive" });
      else {
        toast({ title: "Status atualizado" });
        queryClient.invalidateQueries({ queryKey: ["product-damages"] });
      }
    });
  };

  const getProductName = (productId: string | null) => {
    if (!productId || !products) return "Produto removido";
    const p = products.find((pr) => pr.id === productId);
    return p ? p.name : "Produto removido";
  };

  const getStatusInfo = (status: string) =>
    STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];

  const filtered = (damages || []).filter((d: any) => {
    if (filterStatus !== "todos" && d.status !== filterStatus) return false;
    if (search) {
      const term = search.toLowerCase();
      const productName = getProductName(d.product_id).toLowerCase();
      return (
        productName.includes(term) ||
        d.motivo?.toLowerCase().includes(term) ||
        d.observacoes?.toLowerCase().includes(term) ||
        d.responsaveis?.some((r: string) => r.toLowerCase().includes(term))
      );
    }
    return true;
  });

  const kpis = useMemo(() => {
    const list = damages || [];
    const byStatus: Record<string, number> = {};
    let totalQty = 0;
    list.forEach((d: any) => {
      byStatus[d.status] = (byStatus[d.status] || 0) + 1;
      totalQty += Number(d.quantidade || 0);
    });
    return {
      total: list.length,
      totalQty,
      pendente: byStatus.pendente || 0,
      em_analise: byStatus.em_analise || 0,
      reparado: byStatus.reparado || 0,
      descartado: byStatus.descartado || 0,
      devolvido: byStatus.devolvido || 0,
    };
  }, [damages]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <AlertTriangle className={cn("h-5 w-5", isDark ? "text-yellow-400" : "text-yellow-600")} />
          <div>
            <p className={cn("text-sm font-semibold", theme.textPrimary)}>Avarias</p>
            <p className={cn("text-xs", theme.textSecondary)}>Controle completo: edição, anexos, comentários e histórico</p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={openNew}
          className="gap-1.5 bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white hover:from-[#1a3355] hover:to-[#254570]"
        >
          <Plus className="h-3.5 w-3.5" />
          Registrar Avaria
        </Button>
      </div>

      {/* Dashboard de KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {[
          { label: "Total", value: kpis.total, icon: Package, color: "text-foreground" },
          { label: "Qtd Unid.", value: kpis.totalQty, icon: AlertTriangle, color: "text-yellow-400" },
          { label: "Pendentes", value: kpis.pendente, icon: Clock, color: "text-yellow-400" },
          { label: "Em análise", value: kpis.em_analise, icon: Wrench, color: "text-blue-400" },
          { label: "Reparadas", value: kpis.reparado, icon: CheckCircle, color: "text-emerald-400" },
          { label: "Descartadas", value: kpis.descartado, icon: XCircle, color: "text-red-400" },
        ].map((k) => (
          <div key={k.label} className={cn("rounded-lg border p-3", theme.cardBg, theme.border)}>
            <div className={cn("flex items-center gap-1.5 text-[10px] uppercase tracking-wider", theme.textSecondary)}>
              <k.icon className={cn("h-3 w-3", k.color)} /> {k.label}
            </div>
            <div className={cn("text-xl font-bold mt-1", theme.textPrimary)}>{k.value}</div>
          </div>
        ))}
      </div>


      <div className="flex gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
          <Input
            placeholder="Buscar por produto, motivo, observação ou responsável..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn("pl-9 h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
          />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className={cn("w-[160px] h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex gap-2 flex-wrap">
        {STATUS_OPTIONS.map((s) => {
          const count = (damages || []).filter((d: any) => d.status === s.value).length;
          if (count === 0) return null;
          return (
            <Badge
              key={s.value}
              variant="outline"
              className={cn("text-xs cursor-pointer", isDark ? "border-white/15" : "border-slate-200", filterStatus === s.value && (isDark ? "bg-white/10" : "bg-slate-100"))}
              onClick={() => setFilterStatus(filterStatus === s.value ? "todos" : s.value)}
            >
              <span className={cn("mr-1", s.color)}>●</span>
              {s.label}: {count}
            </Badge>
          );
        })}
      </div>

      {isLoading ? (
        <div className={cn("text-center py-12 text-sm", theme.textSecondary)}>Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className={cn("text-center py-12", theme.textSecondary)}>
          <AlertTriangle className="h-8 w-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Nenhuma avaria registrada</p>
        </div>
      ) : (
        <div className="divide-y" style={{ borderColor: "hsl(var(--border))" }}>
          {filtered.map((damage: any) => {
            const statusInfo = getStatusInfo(damage.status);
            const fotos = damage.fotos || [];
            const docs = Array.isArray(damage.documentos) ? damage.documentos : [];
            const isExpanded = expandedId === damage.id;
            return (
              <div key={damage.id} style={{ borderColor: "hsl(var(--border))" }}>
                <div
                  className="flex items-center justify-between gap-3 py-2.5 px-2 cursor-pointer hover:bg-muted/50 rounded-lg transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : damage.id)}
                >
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <div className="mb-1 flex items-center gap-2 flex-wrap text-xs">
                      <span className={cn("font-semibold text-sm", theme.textPrimary)}>{getProductName(damage.product_id)}</span>
                      {damage.quantidade > 1 && (
                        <span className={cn("font-mono text-[11px]", theme.textSecondary)}>×{damage.quantidade}</span>
                      )}
                      <span className={cn("text-[11px]", statusInfo.color)}>• {statusInfo.label}</span>
                    </div>
                    <p className={cn("text-xs line-clamp-1", isDark ? "text-yellow-300/80" : "text-yellow-700")}>
                      {damage.motivo || "—"}
                    </p>
                    <div className={cn("flex items-center gap-3 flex-wrap text-[11px] mt-0.5", theme.textSecondary)}>
                      <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" />{format(new Date(damage.created_at), "dd/MM/yyyy HH:mm")}</span>
                      {(damage.responsaveis || []).length > 0 && (
                        <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" />{damage.responsaveis.length}</span>
                      )}
                      {fotos.length > 0 && (
                        <span className="inline-flex items-center gap-1"><ImageIcon className="h-3 w-3" />{fotos.length}</span>
                      )}
                      {docs.length > 0 && (
                        <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" />{docs.length}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <Select value={damage.status} onValueChange={(v) => quickStatusChange(damage.id, v)}>
                      <SelectTrigger className={cn("h-8 px-2 text-[11px] w-[120px]", theme.inputBg, theme.border, theme.textPrimary)}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((s) => (
                          <SelectItem key={s.value} value={s.value} className="text-xs">{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm" variant="outline"
                      className={cn("shrink-0 h-8 w-8 p-0",
                        isDark ? "bg-blue-500/10 border-white/15 text-blue-300 hover:bg-blue-500/20" : "bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100"
                      )}
                      onClick={() => openEdit(damage)}
                      title="Editar"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm" variant="outline"
                      className={cn("shrink-0 h-8 w-8 p-0",
                        isDark ? "bg-red-500/10 border-white/15 text-red-300 hover:bg-red-500/20" : "bg-red-50 border-red-300 text-red-700 hover:bg-red-100"
                      )}
                      onClick={() => setDeleteId(damage.id)}
                      title="Excluir"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8 w-8 p-0 shrink-0" onClick={() => setExpandedId(isExpanded ? null : damage.id)}>
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-3 pb-4 pt-1 space-y-3">
                    {damage.descricao && (
                      <div>
                        <p className={cn("text-[10px] uppercase tracking-wider mb-0.5", theme.textSecondary)}>Descrição</p>
                        <p className={cn("text-xs whitespace-pre-wrap", theme.textPrimary)}>{damage.descricao}</p>
                      </div>
                    )}
                    {damage.observacoes && (
                      <div>
                        <p className={cn("text-[10px] uppercase tracking-wider mb-0.5", theme.textSecondary)}>Observações</p>
                        <p className={cn("text-xs whitespace-pre-wrap", theme.textPrimary)}>{damage.observacoes}</p>
                      </div>
                    )}
                    {(damage.responsaveis || []).length > 0 && (
                      <div>
                        <p className={cn("text-[10px] uppercase tracking-wider mb-1", theme.textSecondary)}>Responsáveis</p>
                        <div className="flex flex-wrap gap-1">
                          {damage.responsaveis.map((r: string, i: number) => (
                            <Badge key={i} variant="outline" className="text-[10px]">{r}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {fotos.length > 0 && (
                      <div>
                        <p className={cn("text-[10px] uppercase tracking-wider mb-1", theme.textSecondary)}>Fotos ({fotos.length})</p>
                        <div className="flex flex-wrap gap-1.5">
                          {fotos.map((url: string, i: number) => (
                            <img
                              key={i}
                              src={url}
                              alt={`Foto ${i + 1}`}
                              className="h-16 w-16 rounded-md object-cover border cursor-pointer hover:opacity-80"
                              onClick={() => setPreviewImage(url)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                    {docs.length > 0 && (
                      <div>
                        <p className={cn("text-[10px] uppercase tracking-wider mb-1", theme.textSecondary)}>Documentos ({docs.length})</p>
                        <div className="space-y-1">
                          {docs.map((d: DamageDoc, i: number) => (
                            <a
                              key={i}
                              href={d.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={cn("flex items-center gap-2 text-xs hover:underline", theme.textPrimary)}
                            >
                              <FileText className="h-3 w-3" /> {d.name}
                              <ExternalLink className="h-3 w-3 opacity-50" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => openEdit(damage)}>
                        <Pencil className="h-3 w-3" /> Editar / Comentários / Histórico
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}


      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={cn("max-w-2xl max-h-[92vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
          <DialogHeader>
            <DialogTitle className={theme.textPrimary}>{form.id ? "Editar Avaria" : "Registrar Avaria"}</DialogTitle>
            <DialogDescription className={theme.textSecondary}>
              Detalhes, observações, anexos, comentários e histórico de alterações.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={dialogTab} onValueChange={setDialogTab} className="w-full">
            <TabsList className={cn("grid w-full grid-cols-4", isDark && "bg-[#111111]")}>
              <TabsTrigger value="detalhes" className="text-xs">Detalhes</TabsTrigger>
              <TabsTrigger value="anexos" className="text-xs">
                <FileText className="h-3 w-3 mr-1" />Anexos
              </TabsTrigger>
              <TabsTrigger value="comentarios" className="text-xs" disabled={!form.id}>
                <MessageSquare className="h-3 w-3 mr-1" />Comentários
              </TabsTrigger>
              <TabsTrigger value="historico" className="text-xs" disabled={!form.id}>
                <History className="h-3 w-3 mr-1" />Histórico
              </TabsTrigger>
            </TabsList>

            <TabsContent value="detalhes" className="space-y-4 pt-3">
              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Produto <span className="text-red-400">*</span></Label>
                <Select value={form.product_id} onValueChange={(v) => setForm({ ...form, product_id: v, serial_number_id: "" })}>
                  <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue placeholder="Selecione o produto" />
                  </SelectTrigger>
                  <SelectContent className={cn("max-h-[200px]", isDark && "bg-[#111111] border-white/10")}>
                    {(products || []).map((p) => (
                      <SelectItem key={p.id} value={p.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f]")}>
                        {p.name} {p.sku ? `(${p.sku})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {form.product_id && (serialNumbers || []).length > 0 && (
                <div className="space-y-1.5">
                  <Label className={cn("text-xs", theme.textSecondary)}>Número de Série (SN)</Label>
                  <Select value={form.serial_number_id} onValueChange={(v) => setForm({ ...form, serial_number_id: v === "none" ? "" : v })}>
                    <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue placeholder="Selecione o SN com problema" />
                    </SelectTrigger>
                    <SelectContent className={cn("max-h-[200px]", isDark && "bg-[#111111] border-white/10")}>
                      <SelectItem value="none">Nenhum (não informar)</SelectItem>
                      {(serialNumbers || []).map((sn) => (
                        <SelectItem key={sn.id} value={sn.id}>
                          {sn.serial_number} ({sn.status})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className={cn("text-xs", theme.textSecondary)}>Quantidade</Label>
                  <Input
                    type="number" min={1}
                    value={form.quantidade}
                    onChange={(e) => setForm({ ...form, quantidade: Math.max(1, Number(e.target.value) || 1) })}
                    className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className={cn("text-xs", theme.textSecondary)}>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                    <SelectTrigger className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Motivo da Avaria <span className="text-red-400">*</span></Label>
                <Input
                  value={form.motivo}
                  onChange={(e) => setForm({ ...form, motivo: e.target.value })}
                  placeholder="Ex: Queda durante transporte, defeito de fábrica..."
                  className={cn("h-9 text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Descrição detalhada</Label>
                <Textarea
                  value={form.descricao}
                  onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                  placeholder="Descreva os danos observados..."
                  rows={3}
                  className={cn("text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Observações</Label>
                <Textarea
                  value={form.observacoes}
                  onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                  placeholder="Anotações internas, próximos passos, contato com fornecedor..."
                  rows={3}
                  className={cn("text-sm", theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className={cn("text-xs", theme.textSecondary)}>Responsáveis</Label>
                <div className="flex gap-2">
                  <Input
                    value={newResponsavel}
                    onChange={(e) => setNewResponsavel(e.target.value)}
                    placeholder="Nome do responsável"
                    className={cn("h-8 text-xs flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addResponsavel(); } }}
                  />
                  <Button size="sm" variant="outline" className={cn("h-8 px-2", theme.border)} onClick={addResponsavel} disabled={!newResponsavel.trim()}>
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {form.responsaveis.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {form.responsaveis.map((r, i) => (
                      <span key={i} className={cn("inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-sm", isDark ? "bg-white/5 text-white/80" : "bg-slate-100 text-slate-700")}>
                        {r}
                        <button onClick={() => removeResponsavel(i)} className="opacity-50 hover:opacity-100"><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="anexos" className="space-y-5 pt-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className={cn("text-xs font-semibold", theme.textPrimary)}>Fotos</Label>
                  <span className={cn("text-[10px]", theme.textSecondary)}>{form.fotos.length} foto(s)</span>
                </div>
                <input
                  ref={photoInputRef} type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => { if (e.target.files?.length) handleUploadPhotos(e.target.files); e.target.value = ""; }}
                />
                <Button
                  type="button" variant="outline" size="sm"
                  className={cn("gap-1.5 text-xs w-full border-dashed", isDark ? "border-white/20 text-slate-400 bg-transparent hover:bg-white/5" : "border-slate-300 text-slate-500 bg-transparent hover:bg-slate-100")}
                  onClick={() => photoInputRef.current?.click()}
                  disabled={uploading}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "Enviando..." : "Adicionar Fotos"}
                </Button>
                {form.fotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {form.fotos.map((url, i) => (
                      <div key={i} className="relative group">
                        <img src={url} alt={`Foto ${i + 1}`} className="h-16 w-16 rounded-lg object-cover border" />
                        <button
                          type="button"
                          onClick={() => removePhoto(i)}
                          className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full h-4 w-4 flex items-center justify-center opacity-0 group-hover:opacity-100"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewImage(url)}
                          className="absolute bottom-0.5 right-0.5 bg-black/50 text-white rounded-full h-5 w-5 flex items-center justify-center opacity-0 group-hover:opacity-100"
                        >
                          <Eye className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className={cn("text-xs font-semibold", theme.textPrimary)}>Documentos</Label>
                  <span className={cn("text-[10px]", theme.textSecondary)}>{form.documentos.length} arquivo(s)</span>
                </div>
                <input
                  ref={docInputRef} type="file" multiple className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.png,.jpg,.jpeg"
                  onChange={(e) => { if (e.target.files?.length) handleUploadDocs(e.target.files); e.target.value = ""; }}
                />
                <Button
                  type="button" variant="outline" size="sm"
                  className={cn("gap-1.5 text-xs w-full border-dashed", isDark ? "border-white/20 text-slate-400 bg-transparent hover:bg-white/5" : "border-slate-300 text-slate-500 bg-transparent hover:bg-slate-100")}
                  onClick={() => docInputRef.current?.click()}
                  disabled={uploadingDoc}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingDoc ? "Enviando..." : "Adicionar Documentos (PDF, Excel, Word...)"}
                </Button>
                {form.documentos.length > 0 && (
                  <div className="space-y-1.5">
                    {form.documentos.map((doc, i) => (
                      <div key={i} className={cn(
                        "flex items-center gap-2 px-3 py-2 rounded-md border text-xs",
                        isDark ? "bg-[#0d1a2d] border-white/10" : "bg-slate-50 border-slate-200"
                      )}>
                        <FileText className={cn("h-4 w-4 shrink-0", theme.textSecondary)} />
                        <a
                          href={doc.url} target="_blank" rel="noopener noreferrer"
                          className={cn("flex-1 min-w-0 truncate hover:underline", theme.textPrimary)}
                        >
                          {doc.name}
                        </a>
                        {typeof doc.size === "number" && (
                          <span className={cn("text-[10px] shrink-0", theme.textSecondary)}>
                            {(doc.size / 1024).toFixed(0)} KB
                          </span>
                        )}
                        <a href={doc.url} target="_blank" rel="noopener noreferrer" className={cn("shrink-0", theme.textSecondary)} title="Abrir">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button onClick={() => removeDoc(i)} className="shrink-0 text-red-500 hover:opacity-80" title="Remover">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="comentarios" className="space-y-3 pt-3">
              <div className={cn("max-h-72 overflow-y-auto space-y-2 pr-1")}>
                {(comments || []).length === 0 ? (
                  <p className={cn("text-center text-xs py-6", theme.textSecondary)}>
                    Nenhum comentário ainda. Seja o primeiro a comentar.
                  </p>
                ) : (
                  (comments || []).map((c: any) => {
                    const isAuthor = c.user_id === user?.id;
                    const isEditing = editingComment?.id === c.id;
                    return (
                      <div key={c.id} className={cn(
                        "p-3 rounded-md border",
                        isDark ? "bg-[#0d1a2d] border-white/10" : "bg-slate-50 border-slate-200"
                      )}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className={cn("text-xs font-semibold", theme.textPrimary)}>
                            {getUserName(c.user_id, c.user_name)}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className={cn("text-[10px]", theme.textSecondary)}>
                              {format(new Date(c.created_at), "dd/MM/yyyy HH:mm")}
                            </span>
                            {isAuthor && !isEditing && (
                              <>
                                <button
                                  onClick={() => setEditingComment({ id: c.id, text: c.comment })}
                                  className={cn(theme.textSecondary, "hover:opacity-80")}
                                  title="Editar"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => deleteCommentMutation.mutate(c.id)}
                                  className="text-red-500 hover:opacity-80"
                                  title="Excluir"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {isEditing ? (
                          <div className="space-y-2">
                            <Textarea
                              value={editingComment!.text}
                              onChange={(e) => setEditingComment({ ...editingComment!, text: e.target.value })}
                              rows={2}
                              className={cn("text-xs", theme.inputBg, theme.border, theme.textPrimary)}
                            />
                            <div className="flex gap-1.5">
                              <Button
                                size="sm" className="h-7 text-[11px] gap-1"
                                onClick={() => updateCommentMutation.mutate({ id: c.id, comment: editingComment!.text.trim() })}
                                disabled={!editingComment!.text.trim() || updateCommentMutation.isPending}
                              >
                                <Save className="h-3 w-3" /> Salvar
                              </Button>
                              <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setEditingComment(null)}>Cancelar</Button>
                            </div>
                          </div>
                        ) : (
                          <p className={cn("text-xs whitespace-pre-wrap", theme.textPrimary)}>{c.comment}</p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              <div className="flex gap-2">
                <Textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Escreva um comentário..."
                  rows={2}
                  className={cn("text-xs flex-1", theme.inputBg, theme.border, theme.textPrimary)}
                />
                <Button
                  size="sm" className="self-end gap-1"
                  onClick={() => addCommentMutation.mutate(newComment.trim())}
                  disabled={!newComment.trim() || addCommentMutation.isPending}
                >
                  <Send className="h-3 w-3" /> Enviar
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="historico" className="pt-3">
              <div className="max-h-[400px] overflow-y-auto space-y-1.5">
                {(history || []).length === 0 ? (
                  <p className={cn("text-center text-xs py-6", theme.textSecondary)}>
                    Nenhuma alteração registrada ainda.
                  </p>
                ) : (
                  (history || []).map((h: any) => (
                    <div key={h.id} className={cn(
                      "p-2.5 rounded-md border text-xs",
                      isDark ? "bg-[#0d1a2d] border-white/10" : "bg-slate-50 border-slate-200"
                    )}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={cn("font-semibold text-[11px]", theme.textPrimary)}>
                          {getUserName(h.user_id)}
                        </span>
                        <span className={cn("text-[10px]", theme.textSecondary)}>
                          {format(new Date(h.created_at), "dd/MM/yyyy HH:mm:ss")}
                        </span>
                      </div>
                      {h.action === "created" ? (
                        <p className={theme.textSecondary}>
                          Criou a avaria com status <span className="font-medium">{h.new_value || "—"}</span>
                        </p>
                      ) : (
                        <p className={theme.textSecondary}>
                          Alterou <span className={cn("font-medium", theme.textPrimary)}>{HISTORY_LABELS[h.field || ""] || h.field}</span>
                          {h.old_value !== null && h.old_value !== undefined && (
                            <> de <span className="line-through opacity-70">{h.old_value || "—"}</span></>
                          )}
                          {h.new_value !== null && h.new_value !== undefined && (
                            <> para <span className={cn("font-medium", theme.textPrimary)}>{h.new_value || "—"}</span></>
                          )}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
            {form.id ? (
              <Button
                variant="outline" size="sm"
                className={cn("gap-1.5", isDark ? "border-red-500/30 text-red-400 hover:bg-red-500/10" : "border-red-200 text-red-600 hover:bg-red-50")}
                onClick={() => setDeleteId(form.id!)}
              >
                <Trash2 className="h-3.5 w-3.5" /> Excluir Avaria
              </Button>
            ) : <span />}
            <Button
              className="gap-2 bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white hover:from-[#1a3355] hover:to-[#254570]"
              disabled={!form.product_id || !form.motivo.trim() || saveMutation.isPending}
              onClick={() => saveMutation.mutate(form)}
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? "Salvando..." : form.id ? "Atualizar Avaria" : "Registrar Avaria"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Excluir Avaria</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja excluir este registro de avaria? Esta ação não pode ser desfeita e removerá comentários, histórico e anexos vinculados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!previewImage} onOpenChange={() => setPreviewImage(null)}>
        <DialogContent className={cn("max-w-2xl p-2", isDark && "bg-[#161b22] border-white/10")}>
          <DialogHeader>
            <DialogTitle className="sr-only">Preview da foto</DialogTitle>
            <DialogDescription className="sr-only">Visualização ampliada da foto de avaria</DialogDescription>
          </DialogHeader>
          {previewImage && (
            <img src={previewImage} alt="Preview" className="w-full h-auto rounded-lg" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProductDamagesTab;
