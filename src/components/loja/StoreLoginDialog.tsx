import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LogIn, Loader2, Mail, Lock } from "lucide-react";

export interface StoreCustomerSession {
  customer_id: string;
  nome: string;
  nivel_confianca: string;
  status_financeiro: string;
  categorias_produto_visiveis?: string[];
  is_salesperson?: boolean;
  member_id?: string;
  represented_customers?: Array<{
    id: string;
    nome: string;
    nivel_confianca: string;
    status_financeiro: string;
    categorias_produto_visiveis?: string[];
  }>;
}

interface StoreLoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  primary: string;
  storeName: string;
  onLogin: (session: StoreCustomerSession) => void;
}

const StoreLoginDialog = ({ open, onOpenChange, companyId, primary, storeName, onLogin }: StoreLoginDialogProps) => {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !senha.trim()) return;
    setLoading(true);
    setError("");

    try {
      const { data, error: rpcError } = await supabase.rpc("store_customer_login", {
        p_company_id: companyId,
        p_email: email.trim(),
        p_senha: senha.trim(),
      });

      if (rpcError) throw rpcError;

      const result = data as any;
      if (!result?.success) {
        setError(result?.error || "Erro ao fazer login");
        return;
      }

      const session: StoreCustomerSession = {
        customer_id: result.customer_id,
        member_id: result.member_id,
        nome: result.nome,
        nivel_confianca: result.nivel_confianca || "bronze",
        status_financeiro: result.status_financeiro || "em_dia",
        categorias_produto_visiveis: result.categorias_produto_visiveis || [],
        is_salesperson: result.is_salesperson || false,
        represented_customers: result.represented_customers || [],
      };

      // If salesperson logged in, they might not have a customer_id yet
      // unless they represent only one or we pick the first one as default
      if (session.is_salesperson && session.represented_customers && session.represented_customers.length > 0 && !session.customer_id) {
        const first = session.represented_customers[0];
        session.customer_id = first.id;
        session.nivel_confianca = first.nivel_confianca;
        session.status_financeiro = first.status_financeiro;
        session.categorias_produto_visiveis = first.categorias_produto_visiveis;
      }

      // Persist in localStorage per store
      localStorage.setItem(`store_session_${companyId}`, JSON.stringify(session));
      onLogin(session);
      onOpenChange(false);
    } catch (err: any) {
      setError(err.message || "Erro ao fazer login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] p-0 overflow-hidden">
        <div className="p-6 pb-2" style={{ backgroundColor: primary }}>
          <DialogHeader>
            <DialogTitle className="text-white text-lg">Entrar na Loja</DialogTitle>
            <p className="text-white/70 text-xs mt-1">{storeName}</p>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-sm">E-mail</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className="pl-9"
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Senha</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="••••••••"
                className="pl-9"
                required
              />
            </div>
          </div>
          {error && (
            <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg p-2">{error}</p>
          )}
          <Button
            type="submit"
            disabled={loading}
            className="w-full"
            style={{ backgroundColor: primary }}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <LogIn className="h-4 w-4 mr-2" />}
            Entrar
          </Button>
          <p className="text-[10px] text-slate-400 text-center">
            Solicite suas credenciais de acesso com a loja.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StoreLoginDialog;
