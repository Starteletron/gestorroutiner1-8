import { useParams, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StoreCartProvider } from "@/contexts/StoreCartContext";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCcw, AlertTriangle, Store } from "lucide-react";
import { toast } from "sonner";

const StoreWrapper = ({ children }: { children: React.ReactNode }) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const normalizedSlug = slug?.toLowerCase()?.trim();
  const [showReload, setShowReload] = useState(false);

  // Fallback timer to prevent infinite loading
  useEffect(() => {
    let timer: any;
    if (!slug) return;
    
    setShowReload(false);
    
    timer = setTimeout(() => {
      setShowReload(true);
    }, 12000); // 12 seconds - slightly more generous

    return () => clearTimeout(timer);
  }, [slug]);

  const { data: store, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["public-store", normalizedSlug],
    queryFn: async () => {
      console.log("StoreWrapper: Starting fetch for slug:", normalizedSlug);
      
      try {
        if (!normalizedSlug) throw new Error("Slug não informado");

        // Fetching essential fields to identify the store and set up the cart
        const { data, error } = await supabase
          .from("company_store_config")
          .select("*")
          .eq("slug", normalizedSlug)
          .eq("ativo", true)
          .maybeSingle();

        if (error) {
          console.error("StoreWrapper: Supabase query error:", error);
          throw error;
        }

        console.log("StoreWrapper: Fetch complete. Result:", data ? "Found" : "Not Found");
        return data;
      } catch (err) {
        console.error("StoreWrapper: Fetch failed:", err);
        throw err;
      }
    },
    enabled: !!normalizedSlug,
    retry: 3,
    retryDelay: (attempt) => Math.min(attempt * 1000, 3000),
    staleTime: 1000 * 60 * 5,
  });

  const handleManualReload = () => {
    console.log("StoreWrapper: Manual reload requested");
    setShowReload(false);
    refetch();
    toast.info("Tentando reconectar...");
  };

  if (isLoading || (isFetching && !store)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-6">
        <div className="flex flex-col items-center animate-in fade-in duration-700">
          <div className="relative mb-6">
            <div className="animate-spin h-14 w-14 border-4 border-primary border-t-transparent rounded-full" />
            <div className="absolute inset-0 flex items-center justify-center">
               <Store className="h-6 w-6 text-primary" />
            </div>
          </div>
          <span className="text-slate-700 text-xl font-semibold animate-pulse">Iniciando loja...</span>
          <p className="text-slate-400 text-sm mt-3 font-medium">Conectando ao sistema Routiner</p>
          
          {showReload && (
            <div className="mt-12 animate-in fade-in slide-in-from-bottom-4 duration-500 flex flex-col items-center">
              <p className="text-slate-500 text-sm mb-5 text-center max-w-xs leading-relaxed">
                Parece que a conexão está demorando mais do que o normal.
              </p>
              <Button 
                variant="default" 
                onClick={handleManualReload}
                className="flex items-center gap-2 shadow-lg hover:shadow-xl transition-all"
              >
                <RefreshCcw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
                Recarregar agora
              </Button>
              <Button 
                variant="link" 
                onClick={() => window.location.reload()}
                className="mt-4 text-slate-400 text-xs"
              >
                Forçar atualização do navegador
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-6 text-center">
        <div className="bg-red-50 p-6 rounded-full mb-6">
          <AlertTriangle className="h-12 w-12 text-red-500" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Erro de Conexão</h2>
        <p className="text-slate-600 mb-8 max-w-md">
          Não foi possível carregar as informações da loja. Verifique sua internet ou tente novamente em alguns instantes.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center w-full max-w-xs sm:max-w-none">
          <Button onClick={handleManualReload} className="flex items-center gap-2 px-8">
            <RefreshCcw className="h-4 w-4" />
            Tentar denovo
          </Button>
          <Button variant="outline" onClick={() => navigate("/")} className="px-8">
            Página inicial
          </Button>
        </div>
      </div>
    );
  }

  if (!store?.company_id) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-white p-6 text-center">
        <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-6">
          <Store className="h-10 w-10 text-slate-400" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 mb-3">Loja não encontrada</h2>
        <p className="text-slate-500 mb-10 max-w-md leading-relaxed">
          O endereço <span className="font-mono text-primary font-bold">/loja/{slug}</span> não corresponde a nenhuma loja ativa no momento.
        </p>
        <Button onClick={() => navigate("/")} size="lg" className="rounded-full px-10 h-14 text-lg">
          Ver outras opções
        </Button>
      </div>
    );
  }

  return (
    <StoreCartProvider companyId={store.company_id}>
      {children}
    </StoreCartProvider>
  );
};

export default StoreWrapper;