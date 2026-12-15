import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Eye, EyeOff, Key, Loader2, Calendar, DollarSign, ShieldCheck, Users } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";

const DEPARTMENT_LABELS: Record<string, string> = {
  processual: "Processual",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
};

const MODULE_OPTIONS = [
  { id: "gestao_financeira", label: "Gestão Financeira", icon: DollarSign, description: "Controle financeiro interno do escritório" },
  { id: "clientes", label: "Clientes", icon: Users, description: "Gestão de empresas e clientes" },
  { id: "certificados", label: "Certificados Digitais", icon: ShieldCheck, description: "Gerenciamento de certificados digitais" },
  { id: "agenda", label: "Agenda", icon: Calendar, description: "Calendário e compromissos" },
];

interface EscritorioUserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const EscritorioUserFormDialog = ({
  open,
  onOpenChange,
  onSuccess,
}: EscritorioUserFormDialogProps) => {
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    tenant_id: "",
    email: "",
    full_name: "",
    password: "",
    role: "socio_admin",
    departamentos: [] as string[],
    modulos: ["gestao_financeira", "certificados", "agenda"] as string[],
  });

  // Fetch tenants for selection
  const { data: tenants, isLoading: loadingTenants } = useQuery({
    queryKey: ["tenants-list"],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("tenants" as any)
        .select("id, nome, status, limite_usuarios")
        .eq("status", "ativo")
        .order("nome") as any);
      if (error) throw error;
      return data as { id: string; nome: string; status: string; limite_usuarios: number }[];
    },
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setFormData({
        tenant_id: "",
        email: "",
        full_name: "",
        password: "",
        role: "socio_admin",
        departamentos: [],
        modulos: ["gestao_financeira", "certificados", "agenda"],
      });
      setGeneratedPassword(null);
    }
  }, [open]);

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const { data: session } = await supabase.auth.getSession();
      const accessToken = session.session?.access_token;
      if (!accessToken) throw new Error("Sessão expirada. Faça login novamente.");

      const { data: result, error } = await supabase.functions.invoke("create-client-user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: {
          email: data.email,
          full_name: data.full_name,
          password: data.password || undefined,
          user_type: "internal",
          role: data.role,
          tenant_id: data.tenant_id,
          departamentos: data.departamentos,
          modulos_usuario: data.modulos,
        },
      });

      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      return result;
    },
    onSuccess: (result) => {
      if (result?.generated_password) {
        setGeneratedPassword(result.generated_password);
        toast.success("Usuário criado com sucesso!");
      } else {
        toast.success("Usuário criado com sucesso!");
        queryClient.invalidateQueries({ queryKey: ["escritorio-users"] });
        onOpenChange(false);
        onSuccess?.();
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Erro ao criar usuário");
    },
  });

  const handleSubmit = async () => {
    if (!formData.tenant_id) {
      toast.error("Selecione um escritório");
      return;
    }
    if (!formData.email || !formData.full_name) {
      toast.error("Email e nome são obrigatórios");
      return;
    }
    setIsSubmitting(true);
    try {
      await createMutation.mutateAsync(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData({ ...formData, password });
  };

  const handleCloseWithPassword = () => {
    setGeneratedPassword(null);
    queryClient.invalidateQueries({ queryKey: ["escritorio-users"] });
    onOpenChange(false);
    onSuccess?.();
  };

  // Show generated password dialog
  if (generatedPassword) {
    return (
      <Dialog open={open} onOpenChange={handleCloseWithPassword}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Key className="h-5 w-5 text-primary" />
              Usuário Criado com Sucesso
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <Alert>
              <Key className="h-4 w-4" />
              <AlertDescription>
                Uma senha temporária foi gerada. Anote-a agora, pois não será exibida novamente.
              </AlertDescription>
            </Alert>

            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-2">Senha temporária:</p>
              <p className="font-mono text-lg font-bold text-center select-all">
                {generatedPassword}
              </p>
            </div>

            <p className="text-sm text-muted-foreground">
              O usuário deverá alterar a senha no primeiro login.
            </p>

            <Button onClick={handleCloseWithPassword} className="w-full">
              Entendi, fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo Usuário de Escritório</DialogTitle>
          <DialogDescription>
            Crie um usuário interno vinculado a um escritório de contabilidade
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!loadingTenants && (!tenants || tenants.length === 0) ? (
            <Alert>
              <AlertDescription>
                <strong>Nenhum escritório cadastrado.</strong> Para criar o primeiro usuário, 
                vá em <span className="font-medium">Escritórios</span> e crie um novo escritório. 
                Na aba "Usuário Admin", você pode criar o administrador junto com o escritório.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="tenant_id">Escritório *</Label>
              <Select
                value={formData.tenant_id}
                onValueChange={(value) => setFormData({ ...formData, tenant_id: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={loadingTenants ? "Carregando..." : "Selecione o escritório"} />
                </SelectTrigger>
                <SelectContent>
                  {tenants?.map((tenant) => (
                    <SelectItem key={tenant.id} value={tenant.id}>
                      {tenant.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="full_name">Nome Completo *</Label>
            <Input
              id="full_name"
              value={formData.full_name}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              placeholder="Nome do usuário"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="usuario@escritorio.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Senha (opcional)</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Deixe vazio para gerar automaticamente"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              <Button type="button" variant="outline" onClick={generatePassword}>
                <Key className="h-4 w-4 mr-2" />
                Gerar
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Se não informada, uma senha temporária será gerada e exibida após a criação.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="role">Perfil de Acesso *</Label>
            <Select
              value={formData.role}
              onValueChange={(value) => setFormData({ ...formData, role: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o perfil" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="socio_admin">Sócio/Admin (acesso total)</SelectItem>
                <SelectItem value="secretaria">Secretaria</SelectItem>
                <SelectItem value="processual">Processual</SelectItem>
                <SelectItem value="fiscal">Fiscal</SelectItem>
                <SelectItem value="contabil">Contábil</SelectItem>
                <SelectItem value="dp">DP</SelectItem>
                <SelectItem value="financeiro">Financeiro</SelectItem>
                <SelectItem value="analista">Analista</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Departamentos</Label>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {Object.entries(DEPARTMENT_LABELS).map(([value, label]) => (
                <div key={value} className="flex items-center space-x-2">
                  <Checkbox
                    id={`dept-${value}`}
                    checked={formData.departamentos.includes(value)}
                    onCheckedChange={(checked) => {
                      setFormData({
                        ...formData,
                        departamentos: checked
                          ? [...formData.departamentos, value]
                          : formData.departamentos.filter((d) => d !== value),
                      });
                    }}
                  />
                  <label htmlFor={`dept-${value}`} className="text-sm cursor-pointer">
                    {label}
                  </label>
                </div>
              ))}
            </div>
          </div>

          <Separator />

          <div className="space-y-3">
            <Label>Módulos Habilitados</Label>
            <div className="space-y-2">
              {MODULE_OPTIONS.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div 
                    key={mod.id} 
                    className="flex items-start space-x-3 p-3 rounded-lg border bg-muted/30 hover:bg-muted/50 transition-colors"
                  >
                    <Checkbox
                      id={`mod-${mod.id}`}
                      checked={formData.modulos.includes(mod.id)}
                      onCheckedChange={(checked) => {
                        setFormData({
                          ...formData,
                          modulos: checked
                            ? [...formData.modulos, mod.id]
                            : formData.modulos.filter((m) => m !== mod.id),
                        });
                      }}
                    />
                    <div className="flex-1 space-y-1">
                      <label htmlFor={`mod-${mod.id}`} className="text-sm font-medium cursor-pointer flex items-center gap-2">
                        <Icon className="h-4 w-4 text-primary" />
                        {mod.label}
                      </label>
                      <p className="text-xs text-muted-foreground">{mod.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button 
            className="btn-gold" 
            onClick={handleSubmit}
            disabled={isSubmitting || !formData.tenant_id || !formData.email || !formData.full_name}
          >
            {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Criar Usuário
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EscritorioUserFormDialog;
