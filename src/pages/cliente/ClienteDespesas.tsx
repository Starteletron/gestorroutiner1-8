import { ClientMobileMonth, ClientMobileMetric } from "@/components/cliente/ClientMobileOverview";
import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";
import {
  Wallet,
  Plus,
  Receipt,
  TrendingDown,
  Loader2,
  Trash2,
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  Menu,
  Camera,
  Paperclip,
  X,
  Image as ImageIcon,
  FileText,
  Download,
  Pencil,
  MoreVertical,
  CircleDollarSign,
  CheckCircle2,
  ArrowLeft,
  CalendarDays,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import JSZip from "jszip";
import { getIconComponent, getColorClass } from "@/lib/category-icons";
import { createFinanceiroFromEmployeeExpense } from "@/lib/employee-expense-to-financeiro";
import { PAYMENT_METHOD_CATALOG, paymentMethodLabel } from "@/lib/payment-methods";

const ClienteDespesas = () => {
  const { selectedCompany } = useClient();
  const { isDark } = useClientTheme();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { openMedia } = useMediaViewer();
  const [showNewExpense, setShowNewExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const locationRouter = useLocation();
  const navigateRouter = useNavigate();

  // Listen for event from bottom nav "+" button
  useEffect(() => {
    const handler = () => {
      setEditingExpense(null);
      resetForm();
      setShowNewExpense(true);
    };
    window.addEventListener("open-new-expense", handler);
    return () => window.removeEventListener("open-new-expense", handler);
  }, []);

  // Deep-links vindos da tela de Início: /cliente/despesas?nova=1 ou ?edit=<id>
  useEffect(() => {
    const params = new URLSearchParams(locationRouter.search);
    const nova = params.get("nova");
    const editId = params.get("edit");
    if (!nova && !editId) return;

    if (nova === "1") {
      setEditingExpense(null);
      resetForm();
      setShowNewExpense(true);
    } else if (editId) {
      supabase
        .from("employee_expenses")
        .select("*")
        .eq("id", editId)
        .maybeSingle()
        .then(({ data }) => {
          if (!data) return;
          setEditingExpense(data);
          setDescricao(data.descricao || "");
          setValor(String(data.valor ?? ""));
          setCategoriaId(data.categoria_id || "");
          setDataDespesa(data.data_despesa || format(new Date(), "yyyy-MM-dd"));
          setFormaPagamento(data.forma_pagamento || "");
          setObservacao(data.observacao || "");
          setExistingFotoUrl(data.foto_url || null);
          setExistingComprovanteUrl(data.comprovante_url || null);
          setFotoPreview(data.foto_url || null);
          setShowNewExpense(true);
        });
    }
    navigateRouter("/cliente/despesas", { replace: true });
  }, [locationRouter.search, navigateRouter]);

  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"));
  const [showBalance, setShowBalance] = useState(true);


  // Form state
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [dataDespesa, setDataDespesa] = useState(format(new Date(), "yyyy-MM-dd"));
  const [formaPagamento, setFormaPagamento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [arquivoFile, setArquivoFile] = useState<File | null>(null);
  const [existingFotoUrl, setExistingFotoUrl] = useState<string | null>(null);
  const [existingComprovanteUrl, setExistingComprovanteUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isCalculatingSize, setIsCalculatingSize] = useState(false);
  const [totalCalculatedSize, setTotalCalculatedSize] = useState<number | null>(null);
  const [partSizes, setPartSizes] = useState<number[]>([]);
  const [zipParts, setZipParts] = useState<number>(1);

  useEffect(() => {
    setTotalCalculatedSize(null);
    setPartSizes([]);
  }, [selectedMonth, zipParts]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      toast.error("Não foi possível acessar a câmera. Verifique as permissões.");
      setShowCamera(false);
    }
  }, []);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `foto_${Date.now()}.jpg`, { type: "image/jpeg" });
      setFotoFile(file);
      setFotoPreview(canvas.toDataURL("image/jpeg", 0.85));
      stopCamera();
      setShowCamera(false);
    }, "image/jpeg", 0.85);
  }, [stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Get current member (with role + enabled modules to detect partner/financial-enabled view)
  const { data: currentMember } = useQuery({
    queryKey: ["current-member", selectedCompany?.id, user?.id],
    queryFn: async () => {
      if (!selectedCompany?.id || !user?.id) return null;
      const { data } = await supabase
        .from("company_members")
        .select("id, role_cliente, modulos_cliente")
        .eq("company_id", selectedCompany.id)
        .eq("user_id", user.id)
        .eq("status", "ativo")
        .maybeSingle();
      return data;
    },
    enabled: !!selectedCompany?.id && !!user?.id,
  });

  // Fetch categories (from financial_categories - same used in the accounting system)
  const { data: categories } = useQuery({
    queryKey: ["financial-categories-for-expenses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, icone, cor, tipo")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
  });

  // Fetch advances
  const { data: advances } = useQuery({
    queryKey: ["employee-advances-from-transactions", currentMember?.id, selectedMonth],
    queryFn: async () => {
      if (!currentMember?.id || !selectedCompany?.id) return [];
      // Apenas adiantamentos de despesas operacionais (exclui salário, vale, honorários, etc)
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, valor, descricao, data_vencimento, status")
        .eq("company_id", selectedCompany.id)
        .eq("member_id", currentMember.id)
        .eq("competencia", selectedMonth)
        .ilike("descricao", "%adiantamento%");
      if (error) throw error;
      return data || [];
    },
    enabled: !!currentMember?.id && !!selectedCompany?.id,
  });

  // Fetch previous balance (all advances and expenses before selectedMonth)
  const { data: previousBalanceData } = useQuery({
    queryKey: ["employee-previous-balance", currentMember?.id, selectedMonth],
    queryFn: async () => {
      if (!currentMember?.id || !selectedCompany?.id) return 0;
      
      const [year, month] = selectedMonth.split("-").map(Number);
      const startDate = `${selectedMonth}-01`;

      // Sum of previous advances
      const { data: prevAdvances, error: advErr } = await supabase
        .from("company_financial_transactions")
        .select("valor")
        .eq("company_id", selectedCompany.id)
        .eq("member_id", currentMember.id)
        .lt("competencia", selectedMonth)
        .ilike("descricao", "%adiantamento%");
      
      if (advErr) throw advErr;

      // Sum of previous expenses
      const { data: prevExpenses, error: expErr } = await supabase
        .from("employee_expenses")
        .select("valor")
        .eq("member_id", currentMember.id)
        .lt("data_despesa", startDate);
      
      if (expErr) throw expErr;

      const totalPrevAdvances = prevAdvances?.reduce((sum, a) => sum + Number(a.valor), 0) || 0;
      const totalPrevExpenses = prevExpenses?.reduce((sum, e) => sum + Number(e.valor), 0) || 0;
      
      return totalPrevAdvances - totalPrevExpenses;
    },
    enabled: !!currentMember?.id && !!selectedCompany?.id,
  });

  // Fetch expenses
  const { data: expenses } = useQuery({
    queryKey: ["employee-expenses", currentMember?.id, selectedMonth],
    queryFn: async () => {
      if (!currentMember?.id) return [];
      const [year, month] = selectedMonth.split("-").map(Number);
      const startDate = `${selectedMonth}-01`;
      const lastDay = new Date(year, month, 0).getDate();
      const endDate = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;
      const { data, error } = await supabase
        .from("employee_expenses")
        .select("*, financial_categories:categoria_id(nome, icone, cor)")
        .eq("member_id", currentMember.id)
        .gte("data_despesa", startDate)
        .lte("data_despesa", endDate)
        .order("data_despesa", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!currentMember?.id,
  });

  const { data: includeAppExpenses = false } = useQuery({
    queryKey: ["company-financial-settings", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return false;
      const { data, error } = await supabase
        .from("company_financial_settings")
        .select("include_app_expenses_in_transactions")
        .eq("company_id", selectedCompany.id)
        .maybeSingle();
      if (error) throw error;
      return data?.include_app_expenses_in_transactions ?? false;
    },
    enabled: !!selectedCompany?.id,
  });

  const expenseIds = (expenses || []).map((expense: any) => expense.id);
  const { data: launchedExpenseIds = [] } = useQuery({
    queryKey: ["employee-expense-financial-links", selectedCompany?.id, selectedMonth, expenseIds.join(",")],
    queryFn: async () => {
      if (!selectedCompany?.id || expenseIds.length === 0) return [];
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("reference_id")
        .eq("company_id", selectedCompany.id)
        .eq("reference_type", "employee_expense")
        .in("reference_id", expenseIds);
      if (error) throw error;
      return (data || []).flatMap((row) => row.reference_id ? [row.reference_id] : []);
    },
    enabled: !!selectedCompany?.id && expenseIds.length > 0,
  });

  const launchedExpenseIdSet = new Set(launchedExpenseIds);

  const totalAdiantamento = advances?.reduce((sum, a) => sum + Number(a.valor), 0) || 0;
  const totalDespesas = expenses?.reduce((sum, e) => sum + Number(e.valor), 0) || 0;
  const saldoAnterior = 0;
  const saldo = totalAdiantamento - totalDespesas;

  // Detect partner/financial-enabled view (sócio ou módulo financeiro habilitado)
  const isPartnerView =
    currentMember?.role_cliente === "cliente_admin" ||
    (Array.isArray(currentMember?.modulos_cliente) &&
      currentMember!.modulos_cliente.includes("financeiro"));

  // Company monthly financial summary (used when no advances and user is partner)
  const { data: companyFinancials } = useQuery({
    queryKey: ["company-monthly-summary", selectedCompany?.id, selectedMonth],
    queryFn: async () => {
      if (!selectedCompany?.id) return { receitas: 0, despesas: 0 };
      const [year, month] = selectedMonth.split("-").map(Number);
      const startDate = `${selectedMonth}-01`;
      const lastDay = new Date(year, month, 0).getDate();
      const endDate = `${selectedMonth}-${String(lastDay).padStart(2, "0")}`;

      // Revenue: authorized fiscal invoices issued in the month + receber transactions
      const { data: invs } = await supabase
        .from("fiscal_invoices")
        .select("amount, issued_on, status")
        .eq("company_id", selectedCompany.id)
        .in("status", ["authorized", "approved"])
        .gte("issued_on", `${startDate}T00:00:00`)
        .lte("issued_on", `${endDate}T23:59:59`);
      const receitasNF = (invs || []).reduce((s, i: any) => s + Number(i.amount || 0), 0);

      const { data: rxs } = await supabase
        .from("company_financial_transactions")
        .select("valor, tipo")
        .eq("company_id", selectedCompany.id)
        .eq("competencia", selectedMonth)
        .eq("tipo", "receita");
      const receitasTx = (rxs || []).reduce((s, t: any) => s + Number(t.valor || 0), 0);
      const receitas = receitasNF + receitasTx;

      // Expenses: outgoing financial transactions in the competência
      const { data: txs } = await supabase
        .from("company_financial_transactions")
        .select("valor, tipo")
        .eq("company_id", selectedCompany.id)
        .eq("competencia", selectedMonth)
        .eq("tipo", "despesa");
      const despesas = (txs || []).reduce((s, t: any) => s + Number(t.valor || 0), 0);

      return { receitas, despesas };
    },
    enabled: !!selectedCompany?.id && isPartnerView,
  });

  // Priority: has advances → show advances view. Otherwise, if partner → company summary.
  const showCompanySummary = isPartnerView && totalAdiantamento === 0;
  const displayLabelReceived = showCompanySummary ? "Receitas" : t.received;
  const displayLabelSpent = showCompanySummary ? "Despesas" : t.spent;
  const displayReceived = showCompanySummary ? (companyFinancials?.receitas || 0) : totalAdiantamento;
  const displaySpent = showCompanySummary ? (companyFinancials?.despesas || 0) : totalDespesas;
  const displaySaldo = showCompanySummary ? displayReceived - displaySpent : saldo;

  const saveExpense = useMutation({
    mutationFn: async () => {
      if (!currentMember?.id || !selectedCompany?.id || !user?.id) throw new Error("Dados incompletos");
      
      const hasReceipt = fotoFile || arquivoFile || existingFotoUrl || existingComprovanteUrl;
      if (!hasReceipt) throw new Error("Anexe uma foto ou arquivo comprobatório");

      setUploading(true);
      let fotoUrl = existingFotoUrl;
      let comprovanteUrl = existingComprovanteUrl;

      try {
        const timestamp = Date.now();
        if (fotoFile) {
          const ext = fotoFile.name.split(".").pop() || "jpg";
          const path = `${selectedCompany.id}/${currentMember.id}/foto_${timestamp}.${ext}`;
          const { error: upErr } = await supabase.storage.from("company-documents").upload(path, fotoFile);
          if (upErr) throw upErr;
          const { data: urlData } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365);
          fotoUrl = urlData?.signedUrl ?? "";
        }
        if (arquivoFile) {
          const ext = arquivoFile.name.split(".").pop() || "pdf";
          const path = `${selectedCompany.id}/${currentMember.id}/comprovante_${timestamp}.${ext}`;
          const { error: upErr } = await supabase.storage.from("company-documents").upload(path, arquivoFile);
          if (upErr) throw upErr;
          const { data: urlData } = await supabase.storage.from("company-documents").createSignedUrl(path, 60 * 60 * 24 * 365);
          comprovanteUrl = urlData?.signedUrl ?? "";
        }

        const expenseData = {
          company_id: selectedCompany.id,
          member_id: currentMember.id,
          descricao,
          valor: parseFloat(valor),
          categoria_id: categoriaId || null,
          data_despesa: dataDespesa,
          forma_pagamento: formaPagamento,
          observacao: observacao || null,
          created_by: user.id,
          foto_url: fotoUrl,
          comprovante_url: comprovanteUrl,
        };

        if (editingExpense) {
          const { data: updatedExpense, error } = await supabase
            .from("employee_expenses")
            .update(expenseData)
            .eq("id", editingExpense.id)
            .select("*")
            .single();
          if (error) throw error;
          if (updatedExpense) {
            await createFinanceiroFromEmployeeExpense(updatedExpense, { createIfMissing: false });
          }
        } else {
          const { data: createdExpense, error } = await supabase
            .from("employee_expenses")
            .insert(expenseData)
            .select("*")
            .single();
          if (error) throw error;
          if (includeAppExpenses && createdExpense) {
            await createFinanceiroFromEmployeeExpense(createdExpense);
          }
        }
      } finally {
        setUploading(false);
      }
    },
    onSuccess: () => {
      toast.success(editingExpense ? "Despesa atualizada!" : "Despesa registrada com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["employee-expenses"] });
      queryClient.invalidateQueries({ queryKey: ["employee-expense-financial-links", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", selectedCompany?.id] });
      setShowNewExpense(false);
      setEditingExpense(null);
      resetForm();
    },
    onError: (err: any) => toast.error(err.message || "Erro ao salvar despesa"),
  });

  const deleteExpense = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employee_expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Despesa removida!");
      queryClient.invalidateQueries({ queryKey: ["employee-expenses"] });
    },
    onError: (err: any) => toast.error(err.message || "Erro ao remover"),
  });

  const launchExpense = useMutation({
    mutationFn: async (expense: any) => createFinanceiroFromEmployeeExpense(expense),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["employee-expense-financial-links", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["financial-transactions", selectedCompany?.id] });
      queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", selectedCompany?.id] });
      toast.success(result.created ? "Lançamento enviado ao Financeiro!" : "Esta despesa já está no Financeiro.");
    },
    onError: (err: any) => toast.error(err.message || "Não foi possível lançar no Financeiro"),
  });

  const resetForm = () => {
    setDescricao("");
    setValor("");
    setCategoriaId("");
    setDataDespesa(format(new Date(), "yyyy-MM-dd"));
    setFormaPagamento("");
    setObservacao("");
    setFotoFile(null);
    setFotoPreview(null);
    setArquivoFile(null);
    setExistingFotoUrl(null);
    setExistingComprovanteUrl(null);
  };

  const handleEditClick = (expense: any) => {
    setEditingExpense(expense);
    setDescricao(expense.descricao);
    setValor(expense.valor.toString());
    setCategoriaId(expense.categoria_id || "");
    setDataDespesa(expense.data_despesa);
    setFormaPagamento(expense.forma_pagamento || "");
    setObservacao(expense.observacao || "");
    setExistingFotoUrl(expense.foto_url);
    setExistingComprovanteUrl(expense.comprovante_url);
    setFotoPreview(expense.foto_url);
    setShowNewExpense(true);
  };

  const handleCalculateTotalSize = async () => {
    if (!currentMember?.id) return;
    
    setIsCalculatingSize(true);
    const toastId = toast.loading("Calculando tamanho total dos arquivos...");

    try {
      // Buscar todas as despesas do membro sem filtro de mês para baixar tudo
      const { data: allMemberExpenses, error } = await supabase
        .from("employee_expenses")
        .select("*")
        .eq("member_id", currentMember.id);

      if (error) throw error;
      if (!allMemberExpenses || allMemberExpenses.length === 0) {
        toast.error("Não há despesas para calcular o tamanho.", { id: toastId });
        setIsCalculatingSize(false);
        return;
      }

      const receiptsToCalculate = allMemberExpenses.filter(e => e.foto_url || e.comprovante_url);

      if (receiptsToCalculate.length === 0) {
        toast.info("Nenhum comprovante encontrado.", { id: toastId });
        setIsCalculatingSize(false);
        return;
      }

      let totalSize = 0;
      const allUrls: { url: string, expense: any }[] = [];
      for (const expense of receiptsToCalculate) {
        if (expense.foto_url) allUrls.push({ url: expense.foto_url, expense });
        if (expense.comprovante_url) allUrls.push({ url: expense.comprovante_url, expense });
      }

      const sizePromises = allUrls.map(async (item) => {
        try {
          const response = await fetch(item.url, { method: 'HEAD' });
          const size = response.headers.get('content-length');
          if (size) {
            return parseInt(size, 10);
          } else {
            const getResponse = await fetch(item.url);
            const blob = await getResponse.blob();
            return blob.size;
          }
        } catch (error) {
          console.error(`Erro ao calcular tamanho do arquivo: ${item.url}`, error);
          return 0;
        }
      });

      const sizes = await Promise.all(sizePromises);
      totalSize = sizes.reduce((sum, s) => sum + s, 0);

      const itemsPerPart = Math.ceil(sizes.length / zipParts);
      const calculatedPartSizes = [];
      for (let i = 0; i < zipParts; i++) {
        const start = i * itemsPerPart;
        const end = Math.min(start + itemsPerPart, sizes.length);
        if (start < sizes.length) {
          calculatedPartSizes.push(sizes.slice(start, end).reduce((sum, s) => sum + s, 0));
        }
      }
      setPartSizes(calculatedPartSizes);

      setTotalCalculatedSize(totalSize);
      const sizeInMB = (totalSize / (1024 * 1024)).toFixed(2);
      toast.success(`Tamanho total: ${sizeInMB} MB`, { id: toastId });
    } catch (error) {
      console.error("Erro ao calcular tamanho:", error);
      toast.error("Erro ao calcular tamanho dos arquivos.", { id: toastId });
    } finally {
      setIsCalculatingSize(false);
    }
  };


  const handleDownloadAllReceipts = async () => {
    if (!currentMember?.id) return;

    const toastId = toast.loading(zipParts > 1 ? `Preparando download em ${zipParts} partes...` : "Preparando download dos comprovantes...");

    try {
      // Buscar todas as despesas do membro sem filtro de mês para baixar tudo
      const { data: allMemberExpenses, error } = await supabase
        .from("employee_expenses")
        .select("*, financial_categories:categoria_id(nome, icone, cor)")
        .eq("member_id", currentMember.id)
        .order("data_despesa", { ascending: false });

      if (error) throw error;
      if (!allMemberExpenses || allMemberExpenses.length === 0) {
        toast.error("Não há despesas para baixar comprovantes.", { id: toastId });
        return;
      }

      const receiptsToDownload = allMemberExpenses.filter(e => e.foto_url || e.comprovante_url);

      if (receiptsToDownload.length === 0) {
        toast.info("Nenhum comprovante encontrado.", { id: toastId });
        return;
      }

      // Flatten all items into a single list
      const allItems: { expense: any, url: string, type: string }[] = [];
      for (const expense of receiptsToDownload) {
        if (expense.foto_url) allItems.push({ expense, url: expense.foto_url, type: 'foto' });
        if (expense.comprovante_url) allItems.push({ expense, url: expense.comprovante_url, type: 'comprovante' });
      }


      // Calculate chunk size
      const itemsPerPart = Math.ceil(allItems.length / zipParts);
      
      for (let p = 0; p < zipParts; p++) {
        const zip = new JSZip();
        const start = p * itemsPerPart;
        const end = Math.min(start + itemsPerPart, allItems.length);
        
        if (start >= allItems.length) break;

        const partItems = allItems.slice(start, end);
        
        for (const item of partItems) {
          try {
            const response = await fetch(item.url);
            const blob = await response.blob();
            
            const categoryName = item.expense.financial_categories?.nome || "Sem Categoria";
            const date = format(new Date(item.expense.data_despesa + "T12:00:00"), "dd-MM-yyyy");
            const value = Number(item.expense.valor).toFixed(2).replace('.', ',');
            const description = item.expense.descricao.replace(/[/\\?%*:|"<>]/g, '-');
            // Extrai extensão apenas do pathname (URLs assinadas têm JWT com pontos no querystring)
            let extension = item.type === 'foto' ? 'jpg' : 'pdf';
            try {
              const pathname = new URL(item.url).pathname;
              const extMatch = pathname.match(/\.([a-zA-Z0-9]{1,5})$/);
              if (extMatch) extension = extMatch[1].toLowerCase();
              else {
                const ct = blob.type;
                if (ct.includes('pdf')) extension = 'pdf';
                else if (ct.includes('png')) extension = 'png';
                else if (ct.includes('jpeg') || ct.includes('jpg')) extension = 'jpg';
                else if (ct.includes('webp')) extension = 'webp';
              }
            } catch {}
            
            const filename = `${categoryName}_R$${value}_${date}_${description}_${item.type}.${extension}`;
            zip.file(filename, blob);
          } catch (error) {
            console.error(`Erro ao baixar arquivo: ${item.url}`, error);
          }
        }

        const content = await zip.generateAsync({ type: "blob" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(content);
        
        const userName = user?.user_metadata?.nome || user?.email?.split("@")[0] || "Usuario";
        const formattedTotal = totalDespesas.toLocaleString("pt-BR", { style: 'currency', currency: 'BRL' }).replace(/\s/g, '');
        const today = format(new Date(), "dd-MM-yyyy");
        const safeUserName = userName.replace(/[/\\?%*:|"<>]/g, '-');
        
        const partSuffix = zipParts > 1 ? `_parte_${p + 1}_de_${zipParts}` : "";
        link.download = `${safeUserName}_${today}_${formattedTotal}${partSuffix}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Small delay between multiple downloads to help browsers handle them
        if (zipParts > 1 && p < zipParts - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      toast.success(zipParts > 1 ? "Todas as partes foram geradas!" : "Download concluído!", { id: toastId });
    } catch (error) {
      console.error("Erro ao gerar ZIP:", error);
      toast.error("Erro ao gerar arquivo ZIP.", { id: toastId });
    }
  };

  const handleFotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFotoFile(file);
      const reader = new FileReader();
      reader.onload = (ev) => setFotoPreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleArquivoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setArquivoFile(file);
  };

  const hasAttachment = !!fotoFile || !!arquivoFile;

  const monthOptions = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    monthOptions.push({
      value: format(d, "yyyy-MM"),
      label: format(d, "MMMM yyyy", { locale: getDateLocale(language) }),
    });
  }

  const formatCurrency = (v: number) =>
    v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

  const firstName = user?.user_metadata?.nome?.split(" ")[0] || user?.email?.split("@")[0] || "Usuário";

  return (
    <div className="pb-4 max-w-4xl mx-auto lg:-mt-2">
      <div className="lg:hidden space-y-4">
        <div className="-mt-2 mb-5 flex h-12 items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Voltar ao início" onClick={() => navigateRouter("/cliente")}><ArrowLeft className="h-5 w-5" /></Button>
          <h1 className="text-base font-semibold">Despesas</h1>
          <Button variant="ghost" size="icon" aria-label="Menu da área do cliente" onClick={() => window.dispatchEvent(new Event("open-client-mobile-menu"))}><Menu className="h-5 w-5" /></Button>
        </div>
        <ClientMobileMonth value={selectedMonth} onChange={setSelectedMonth} />
        <ClientMobileMetric label="Total de Despesas" value={totalDespesas} icon={Wallet} tone="expense" hidden={!showBalance} />
      </div>
      {/* ── HERO HEADER (Mercado Pago style) ── */}
      <div className="hidden lg:block bg-[#1e3a5f] -mx-4 -mt-4 px-5 pt-6 pb-8 rounded-b-[2rem] relative overflow-hidden">
        {/* subtle decorative circles */}
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/5" />
        <div className="absolute -bottom-14 -left-14 w-52 h-52 rounded-full bg-white/5" />

        {/* top actions row */}
        <div className="flex items-center justify-between mb-4 relative z-10">
          <div>
            <p className="text-white/70 text-sm">{t.hello}, {firstName} 👋</p>
            <p className="text-white/50 text-xs mt-0.5">
              {selectedCompany?.nome_fantasia || selectedCompany?.razao_social}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => window.dispatchEvent(new Event("open-client-mobile-menu"))}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
              aria-label="Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>




        {/* main balance card */}
        <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-5 border border-white/10">
          <div className="flex items-center justify-between mb-1">
            <span className="text-white/60 text-xs font-medium uppercase tracking-wider">
              {showCompanySummary ? "Resumo Financeiro" : t.availableBalance}
            </span>
            <button onClick={() => setShowBalance(!showBalance)} className="text-white/50 hover:text-white/80 transition">
              {showBalance ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex items-baseline gap-1 mb-4">
            <span className="text-white text-sm">R$</span>
            <span className={cn("text-white font-bold text-3xl tracking-tight", !showBalance && "blur-md select-none")}>
              {formatCurrency(displaySaldo)}
            </span>
          </div>

          {/* sub-values */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!showCompanySummary && (
              <div className="bg-white/10 rounded-xl p-3 border border-white/5 flex flex-col justify-between">
                <div className="flex items-center gap-1.5 mb-2">
                  <div className="w-6 h-6 rounded-full bg-blue-400/20 flex items-center justify-center shrink-0">
                    <Wallet className="h-3 w-3 text-blue-400" />
                  </div>
                  <span className="text-white/40 text-[10px] font-semibold uppercase tracking-wider">{t.previousBalance}</span>
                </div>
                <p className={cn("text-white font-bold text-lg sm:text-base", !showBalance && "blur-md select-none")}>
                  R$ {formatCurrency(saldoAnterior)}
                </p>
              </div>
            )}

            <div className="bg-white/10 rounded-xl p-3 border border-white/5 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 mb-2">
                <div className="w-6 h-6 rounded-full bg-emerald-400/20 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="h-3 w-3 text-emerald-400" />
                </div>
                <span className="text-white/40 text-[10px] font-semibold uppercase tracking-wider">{displayLabelReceived}</span>
              </div>
              <p className={cn("text-white font-bold text-lg sm:text-base", !showBalance && "blur-md select-none")}>
                R$ {formatCurrency(displayReceived)}
              </p>
            </div>

            <div className="bg-white/10 rounded-xl p-3 border border-white/5 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 mb-2">
                <div className="w-6 h-6 rounded-full bg-red-400/20 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="h-3 w-3 text-red-400" />
                </div>
                <span className="text-white/40 text-[10px] font-semibold uppercase tracking-wider">{displayLabelSpent}</span>
              </div>
              <p className={cn("text-white font-bold text-lg sm:text-base", !showBalance && "blur-md select-none")}>
                R$ {formatCurrency(displaySpent)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── CONTENT BELOW HEADER ── */}
      <div className="px-1 pt-5 space-y-4">
        {/* Month selector */}
        <div className="hidden lg:flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
          {monthOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setSelectedMonth(opt.value)}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all border",
                selectedMonth === opt.value
                  ? "bg-[#1e3a5f] text-white border-[#1e3a5f]"
                  : isDark
                    ? "bg-white/5 text-white/60 border-white/10 hover:bg-white/10"
                    : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Section header + action */}
        <div className="flex items-center justify-between gap-2">
          <h2 className={cn("text-base font-bold", isDark ? "text-white" : "text-slate-900")}>
            {t.entries} ({expenses?.length || 0})
          </h2>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => setShowNewExpense(true)}
              className="rounded-full px-4 gap-1.5 h-9"
            >
              <Plus className="h-4 w-4" /> {t.newExpense}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    "rounded-full h-9 w-9 p-0",
                    isDark
                      ? "bg-white/5 border-white/10 text-white hover:bg-white/10"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                  )}
                  aria-label="Mais opções"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className={cn("w-64", isDark && "dark bg-[#111111] border-white/10 text-white")}
              >
                <DropdownMenuLabel className="text-xs opacity-70">Comprovantes</DropdownMenuLabel>

                <div className="px-2 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] opacity-70">Dividir ZIP</span>
                  <Select value={zipParts.toString()} onValueChange={(v) => setZipParts(parseInt(v))}>
                    <SelectTrigger
                      className={cn(
                        "h-7 w-24 text-[11px] rounded-md",
                        isDark ? "bg-white/5 border-white/10 text-white" : "bg-white border-slate-200"
                      )}
                    >
                      <SelectValue placeholder="1 Parte" />
                    </SelectTrigger>
                    <SelectContent className={cn(isDark && "dark bg-[#111111] border-white/10")}>
                      <SelectItem value="1" className="text-[11px]">1 Parte</SelectItem>
                      <SelectItem value="2" className="text-[11px]">2 Partes</SelectItem>
                      <SelectItem value="3" className="text-[11px]">3 Partes</SelectItem>
                      <SelectItem value="4" className="text-[11px]">4 Partes</SelectItem>
                      <SelectItem value="5" className="text-[11px]">5 Partes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <DropdownMenuItem
                  onSelect={(e) => { e.preventDefault(); handleCalculateTotalSize(); }}
                  disabled={isCalculatingSize}
                  className="gap-2 text-xs"
                >
                  {isCalculatingSize ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Receipt className="h-3.5 w-3.5" />
                  )}
                  <span className="flex-1">
                    {totalCalculatedSize !== null
                      ? `${(totalCalculatedSize / (1024 * 1024)).toFixed(2)} MB`
                      : "Calcular tamanho"}
                  </span>
                </DropdownMenuItem>

                {totalCalculatedSize !== null && partSizes.length > 1 && (
                  <div className="px-2 pb-1.5 text-[10px] opacity-60">
                    {partSizes.map(s => (s / (1024 * 1024)).toFixed(1) + 'MB').join(' + ')}
                  </div>
                )}

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  onSelect={(e) => { e.preventDefault(); handleDownloadAllReceipts(); }}
                  className="gap-2 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  {zipParts > 1 ? `Baixar em ${zipParts} partes` : "Baixar comprovantes (ZIP)"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>


        {/* Expenses List */}
        {(!expenses || expenses.length === 0) ? (
          <div className="client-mobile-panel flex min-h-[360px] flex-col items-center justify-center px-5 py-10 text-center">
            <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-primary/5"><Receipt className="h-12 w-12 stroke-[1.3] text-muted-foreground/60" /></div>
            <h2 className="text-base font-semibold">Nenhuma despesa neste mês</h2>
            <p className="mt-2 max-w-64 text-sm text-muted-foreground">Clique em “Nova Despesa” para lançar um comprovante.</p>
            <Button onClick={() => setShowNewExpense(true)} className="mt-7 h-11 w-60 rounded-full"><Plus className="mr-2 h-4 w-4" />Nova Despesa</Button>
          </div>
        ) : (
          <div className="space-y-2">
            {expenses.map((expense: any) => (
              <div
                key={expense.id}
                className={cn(
                  "rounded-xl border p-3.5 transition-colors",
                  isDark ? "bg-[#0a0a0a] border-white/10" : "bg-white border-slate-100 hover:shadow-sm"
                )}
              >
                <div className="flex items-start gap-3">
                  <div className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full shrink-0",
                    isDark ? "bg-red-500/10" : "bg-red-50"
                  )}>
                    <TrendingDown className={cn("h-4 w-4", isDark ? "text-red-400" : "text-red-500")} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn("text-sm font-medium truncate min-w-0", isDark ? "text-white" : "text-slate-900")}>
                        {expense.descricao}
                      </p>
                      <span className={cn("text-sm font-bold whitespace-nowrap shrink-0", isDark ? "text-red-400" : "text-red-500")}>
                        -R$ {Number(expense.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <span className={cn("text-[11px]", isDark ? "text-slate-500" : "text-slate-400")}>
                      {format(new Date(expense.data_despesa + "T12:00:00"), "dd/MM/yyyy")}
                    </span>
                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      {expense.financial_categories?.nome && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 rounded-full">
                          {expense.financial_categories.nome}
                        </Badge>
                      )}
                      {expense.forma_pagamento && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 rounded-full">
                          {paymentMethodLabel(expense.forma_pagamento)}
                        </Badge>
                      )}
                      {expense.status === "pendente" && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-500 border-amber-500/30 rounded-full">
                          {t.pending}
                        </Badge>
                      )}
                      {expense.status === "aprovada" && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-green-500 border-green-500/30 rounded-full">
                          {t.approved}
                        </Badge>
                      )}
                      {launchedExpenseIdSet.has(expense.id) && (
                        <Badge variant="outline" className="gap-1 rounded-full px-1.5 py-0 text-[10px] text-emerald-500 border-emerald-500/30">
                          <CheckCircle2 className="h-3 w-3" /> No Financeiro
                        </Badge>
                      )}
                      {expense.foto_url && (
                        <button
                          type="button"
                          onClick={() => openMedia(expense.foto_url, expense.descricao)}
                          className="hover:opacity-80 transition-opacity"
                          title="Ver foto"
                        >
                          <ImageIcon className={cn("h-3.5 w-3.5", isDark ? "text-blue-400" : "text-blue-500")} />
                        </button>
                      )}
                      {expense.comprovante_url && (
                        <button
                          type="button"
                          onClick={() => openMedia(expense.comprovante_url, expense.descricao)}
                          className="hover:opacity-80 transition-opacity"
                          title="Ver comprovante"
                        >
                          <FileText className={cn("h-3.5 w-3.5", isDark ? "text-emerald-400" : "text-emerald-500")} />
                        </button>
                      )}
                      <div className="flex items-center gap-1 ml-auto">
                        {!launchedExpenseIdSet.has(expense.id) && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1.5 px-2 text-emerald-500 hover:text-emerald-600 hover:bg-emerald-500/10"
                            onClick={() => launchExpense.mutate(expense)}
                            disabled={launchExpense.isPending && launchExpense.variables?.id === expense.id}
                            title="Lançar no Financeiro"
                          >
                            {launchExpense.isPending && launchExpense.variables?.id === expense.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CircleDollarSign className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">Lançar no Financeiro</span>
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-blue-500 hover:text-blue-600 hover:bg-blue-50"
                          onClick={() => handleEditClick(expense)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {expense.status === "pendente" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => deleteExpense.mutate(expense.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── NEW EXPENSE DIALOG ── */}
      <Dialog open={showNewExpense} onOpenChange={(open) => {
        setShowNewExpense(open);
        if (!open) {
          setEditingExpense(null);
          resetForm();
        }
      }}>
        <DialogContent className="mobile-native-dialog flex max-h-[92dvh] max-w-xl flex-col gap-0 overflow-hidden border-border bg-card p-0 text-card-foreground shadow-xl [&>button]:hidden">
          <DialogHeader className="flex-row items-center gap-3 border-b border-border px-5 py-5 text-left sm:px-7">
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="Voltar">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </DialogClose>
            <DialogTitle className="min-w-0 flex-1 text-xl font-semibold">
              {editingExpense ? "Editar despesa" : "Criar despesa"}
            </DialogTitle>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="Fechar">
                <X className="h-5 w-5" />
              </Button>
            </DialogClose>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-7">
            {/* Descrição */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase text-muted-foreground">
                {t.description} <span className="text-destructive">*</span>
              </label>
              <Input
                placeholder="Ex: Abastecimento veículo"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                className="h-14 rounded-lg border-border bg-background px-4 text-base"
              />
            </div>

            {/* Valor + Data side by side */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase text-muted-foreground">
                  {t.value} <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">R$</span>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0,00"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    className="h-14 rounded-lg border-border bg-background pl-12 text-base"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase text-muted-foreground">
                  {t.date} <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="date"
                    value={dataDespesa}
                    onChange={(e) => setDataDespesa(e.target.value)}
                    className="h-14 rounded-lg border-border bg-background pl-12 text-base"
                  />
                </div>
              </div>
            </div>

            {/* Categoria */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase text-muted-foreground">
                {t.category}
              </label>
              <Select value={categoriaId} onValueChange={setCategoriaId}>
                <SelectTrigger className="h-14 rounded-lg border-border bg-background px-4 text-base">
                  <SelectValue placeholder={t.selectCategory} />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map((cat: any) => {
                    const IconComp = getIconComponent(cat.icone || null);
                    const colorCls = getColorClass(cat.cor || null);
                    return (
                      <SelectItem key={cat.id} value={cat.id}>
                        <div className="flex items-center gap-2">
                           <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", colorCls)}>
                             <IconComp className="h-3.5 w-3.5 text-primary-foreground" />
                          </div>
                          {cat.nome}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Forma de pagamento */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase text-muted-foreground">
                Forma de pagamento <span className="text-destructive">*</span>
              </label>
              <Select value={formaPagamento} onValueChange={setFormaPagamento}>
                <SelectTrigger className="h-14 rounded-lg border-border bg-background px-4 text-base">
                  <SelectValue placeholder="Selecione a forma de pagamento" />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHOD_CATALOG.map((method) => (
                    <SelectItem key={method.value} value={method.value}>
                      {method.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Observação */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase text-muted-foreground">
                Observação
              </label>
              <Textarea
                placeholder="Informações adicionais..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                maxLength={500}
                rows={4}
                className="min-h-28 resize-none rounded-lg border-border bg-background p-4 text-base"
              />
              <div className="-mt-7 pr-3 text-right text-xs text-muted-foreground">{observacao.length}/500</div>
            </div>

            {/* Comprovantes */}
            <div className="space-y-3 border-t border-border pt-5">
              <label className="flex items-center gap-3 text-xs font-semibold uppercase text-muted-foreground">
                Comprovantes
                {!(fotoFile || arquivoFile || existingFotoUrl || existingComprovanteUrl) && (
                  <span className="text-destructive font-normal normal-case text-[11px]">* anexe foto ou arquivo</span>
                )}
                {(fotoFile || arquivoFile || existingFotoUrl || existingComprovanteUrl) && (
                  <span className="font-normal normal-case text-[11px] text-success">✓ 1 anexado</span>
                )}
              </label>

              <div className="flex items-start gap-3">
                {/* Tirar Foto */}
                <Button
                  variant="outline"
                  onClick={startCamera}
                  className="h-24 w-36 flex-col gap-2 rounded-lg border-border bg-background text-primary"
                >
                  <Camera className="h-6 w-6" />
                  <span className="font-medium">Foto</span>
                </Button>

                {/* Anexar Arquivo */}
                <label className="flex h-24 w-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 text-sm text-foreground transition-colors hover:bg-muted">
                  <Paperclip className="h-6 w-6" />
                  <span className="max-w-full truncate font-medium">Anexar</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    className="hidden"
                    onChange={handleArquivoSelect}
                  />
                </label>
              </div>

              {/* Previews row */}
              {(fotoPreview || arquivoFile || existingComprovanteUrl) && (
                <div className="flex items-center gap-2 mt-1">
                  {fotoPreview && (
                    <div className="relative group">
                      <div className="h-20 w-20 overflow-hidden rounded-lg border border-border">
                        <img src={fotoPreview} alt="Preview" className="w-full h-full object-cover" />
                      </div>
                      <Button
                        variant="default"
                        size="icon"
                        onClick={() => { setFotoFile(null); setFotoPreview(null); setExistingFotoUrl(null); }}
                        className="absolute -right-2 -top-2 h-6 w-6 rounded-full"
                        aria-label="Remover foto"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                  {(arquivoFile || existingComprovanteUrl) && (
                    <div className="relative group">
                      <div className={cn("flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs",
                        isDark ? "border-blue-500/30 bg-blue-500/10 text-blue-400" : "border-blue-200 bg-blue-50 text-blue-700"
                      )}>
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate max-w-[100px]">{arquivoFile ? arquivoFile.name : "Comprovante"}</span>
                        <button type="button" onClick={() => { setArquivoFile(null); setExistingComprovanteUrl(null); }} className="ml-1 hover:text-destructive">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Camera Dialog */}
            {showCamera && (
              <Dialog open={showCamera} onOpenChange={(open) => { if (!open) { stopCamera(); setShowCamera(false); } }}>
                <DialogContent className={cn("max-w-md p-0 overflow-hidden", isDark && "dark bg-[#0d1a2d] border-white/10")}>
                  <div className="p-4 space-y-3">
                    <DialogHeader>
                      <DialogTitle className={cn("flex items-center gap-2", isDark && "text-white")}>
                        <Camera className="h-5 w-5" /> Tirar Foto
                      </DialogTitle>
                    </DialogHeader>
                    <div className="relative aspect-[4/3] bg-black rounded-xl overflow-hidden">
                      <video ref={videoRef} className="w-full h-full object-cover" playsInline muted autoPlay />
                      <canvas ref={canvasRef} className="hidden" />
                      {/* Viewfinder overlay */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-3/4 h-3/4 border-2 border-white/30 rounded-xl" />
                      </div>
                    </div>
                    <Button onClick={capturePhoto} className="w-full h-11 rounded-xl bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white">
                      <Camera className="h-4 w-4 mr-2" /> Capturar Foto
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}

          </div>

            {/* Actions */}
            <div className="grid shrink-0 grid-cols-[0.8fr_1.4fr] gap-3 border-t border-border bg-card px-5 py-5 sm:px-7">
              <Button
                variant="ghost"
                onClick={() => setShowNewExpense(false)}
                className="h-12 rounded-lg text-muted-foreground"
              >
                Cancelar
              </Button>
              <Button
                onClick={() => saveExpense.mutate()}
                disabled={!descricao.trim() || !valor || parseFloat(valor) <= 0 || !formaPagamento || (!hasAttachment && !existingFotoUrl && !existingComprovanteUrl) || saveExpense.isPending || uploading}
                className="h-12 rounded-lg"
              >
                {(saveExpense.isPending || uploading) && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                {editingExpense ? "Salvar alterações" : "Criar despesa"}
              </Button>
            </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClienteDespesas;
