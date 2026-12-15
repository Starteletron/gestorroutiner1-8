import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ALL_MODULES, TenantModule, Tenant } from "@/contexts/TenantContext";
import ModuloSelector from "./ModuloSelector";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Eye, EyeOff, Key, UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

const escritorioSchema = z.object({
  nome: z.string().min(2, "Nome é obrigatório"),
  cnpj: z.string().optional(),
  email: z.string().email("Email inválido").optional().or(z.literal("")),
  telefone: z.string().optional(),
  plano: z.string().default("basico"),
  valor_mensal: z.coerce.number().min(0).default(0),
  dia_vencimento: z.coerce.number().min(1).max(28).default(10),
  status: z.enum(["ativo", "suspenso", "cancelado"]).default("ativo"),
  limite_empresas: z.coerce.number().min(1).default(50),
  limite_usuarios: z.coerce.number().min(1).default(10),
  // Admin user fields
  criar_admin: z.boolean().default(false),
  admin_nome: z.string().optional(),
  admin_email: z.string().email("Email inválido").optional().or(z.literal("")),
  admin_senha: z.string().optional(),
}).refine((data) => {
  if (data.criar_admin) {
    return data.admin_nome && data.admin_nome.trim().length >= 2;
  }
  return true;
}, {
  message: "Nome do administrador é obrigatório",
  path: ["admin_nome"],
}).refine((data) => {
  if (data.criar_admin) {
    return data.admin_email && data.admin_email.includes("@");
  }
  return true;
}, {
  message: "Email do administrador é obrigatório",
  path: ["admin_email"],
});

type EscritorioFormData = z.infer<typeof escritorioSchema>;

interface EscritorioFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  escritorio?: Tenant | null;
  onSuccess?: () => void;
}

const EscritorioFormDialog = ({
  open,
  onOpenChange,
  escritorio,
  onSuccess,
}: EscritorioFormDialogProps) => {
  const queryClient = useQueryClient();
  const [modulosSelecionados, setModulosSelecionados] = useState<TenantModule[]>(
    ALL_MODULES.map(m => m.id)
  );
  const [showPassword, setShowPassword] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);

  const form = useForm<EscritorioFormData>({
    resolver: zodResolver(escritorioSchema),
    defaultValues: {
      nome: "",
      cnpj: "",
      email: "",
      telefone: "",
      plano: "basico",
      valor_mensal: 0,
      dia_vencimento: 10,
      status: "ativo",
      limite_empresas: 50,
      limite_usuarios: 10,
      criar_admin: false,
      admin_nome: "",
      admin_email: "",
      admin_senha: "",
    },
  });

  const criarAdmin = form.watch("criar_admin");
  const isEditing = !!escritorio;

  useEffect(() => {
    if (escritorio) {
      form.reset({
        nome: escritorio.nome,
        cnpj: escritorio.cnpj || "",
        email: escritorio.email || "",
        telefone: escritorio.telefone || "",
        plano: escritorio.plano,
        valor_mensal: escritorio.valor_mensal,
        dia_vencimento: escritorio.dia_vencimento,
        status: escritorio.status,
        limite_empresas: escritorio.limite_empresas,
        limite_usuarios: escritorio.limite_usuarios,
        criar_admin: false,
        admin_nome: "",
        admin_email: "",
        admin_senha: "",
      });
      setModulosSelecionados(escritorio.modulos_habilitados || []);
    } else {
      form.reset({
        nome: "",
        cnpj: "",
        email: "",
        telefone: "",
        plano: "basico",
        valor_mensal: 0,
        dia_vencimento: 10,
        status: "ativo",
        limite_empresas: 50,
        limite_usuarios: 10,
        criar_admin: false,
        admin_nome: "",
        admin_email: "",
        admin_senha: "",
      });
      setModulosSelecionados(ALL_MODULES.map(m => m.id));
    }
    setGeneratedPassword(null);
  }, [escritorio, open, form]);

  const saveMutation = useMutation({
    mutationFn: async (data: EscritorioFormData) => {
      const payload = {
        nome: data.nome,
        cnpj: data.cnpj,
        email: data.email,
        telefone: data.telefone,
        plano: data.plano,
        valor_mensal: data.valor_mensal,
        dia_vencimento: data.dia_vencimento,
        status: data.status,
        limite_empresas: data.limite_empresas,
        limite_usuarios: data.limite_usuarios,
        modulos_habilitados: modulosSelecionados,
      };

      let tenantId: string;

      if (escritorio?.id) {
        // Update existing tenant
        const { error } = await (supabase
          .from("tenants" as any)
          .update(payload)
          .eq("id", escritorio.id) as any);
        if (error) throw error;
        tenantId = escritorio.id;
      } else {
        // Create new tenant
        const { data: newTenant, error } = await (supabase
          .from("tenants" as any)
          .insert([payload])
          .select("id")
          .single() as any);
        if (error) throw error;
        tenantId = newTenant.id;
      }

      // Create admin user if requested (only for new tenants)
      if (data.criar_admin && data.admin_email && data.admin_nome && !escritorio) {
        const { data: userResult, error: userError } = await supabase.functions.invoke(
          "create-client-user",
          {
            body: {
              email: data.admin_email,
              full_name: data.admin_nome,
              password: data.admin_senha || undefined,
              user_type: "internal",
              role: "socio_admin",
              tenant_id: tenantId,
              departamentos: [],
            },
          }
        );

        if (userError) {
          // Rollback: delete the tenant if user creation fails
          await (supabase.from("tenants" as any).delete().eq("id", tenantId) as any);
          throw new Error(userError.message || "Erro ao criar usuário administrador");
        }

        if (!userResult.success) {
          await (supabase.from("tenants" as any).delete().eq("id", tenantId) as any);
          throw new Error(userResult.error || "Erro ao criar usuário administrador");
        }

        // Return generated password if applicable
        return { tenantId, generatedPassword: userResult.generated_password };
      }

      return { tenantId };
    },
    onSuccess: (result) => {
      if (result?.generatedPassword) {
        setGeneratedPassword(result.generatedPassword);
        toast.success("Escritório e usuário admin criados com sucesso!");
      } else {
        toast.success(escritorio ? "Escritório atualizado!" : "Escritório criado!");
        queryClient.invalidateQueries({ queryKey: ["tenants"] });
        onOpenChange(false);
        onSuccess?.();
      }
    },
    onError: (error: Error) => {
      toast.error("Erro ao salvar: " + error.message);
    },
  });

  const handleCloseWithPassword = () => {
    setGeneratedPassword(null);
    queryClient.invalidateQueries({ queryKey: ["tenants"] });
    onOpenChange(false);
    onSuccess?.();
  };

  const onSubmit = (data: EscritorioFormData) => {
    if (modulosSelecionados.length === 0) {
      toast.error("Selecione pelo menos um módulo");
      return;
    }
    saveMutation.mutate(data);
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    form.setValue("admin_senha", password);
  };

  // Show generated password dialog
  if (generatedPassword) {
    return (
      <Dialog open={open} onOpenChange={handleCloseWithPassword}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Usuário Criado com Sucesso
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <Alert>
              <Key className="h-4 w-4" />
              <AlertDescription>
                Uma senha temporária foi gerada para o administrador. 
                Anote-a agora, pois não será exibida novamente.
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
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {escritorio ? "Editar Escritório" : "Novo Escritório"}
          </DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <Tabs defaultValue="dados" className="w-full">
              <TabsList className={`grid w-full ${isEditing ? 'grid-cols-3' : 'grid-cols-4'}`}>
                <TabsTrigger value="dados">Dados</TabsTrigger>
                <TabsTrigger value="plano">Plano</TabsTrigger>
                <TabsTrigger value="modulos">Módulos</TabsTrigger>
                {!isEditing && (
                  <TabsTrigger value="admin">Usuário Admin</TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="dados" className="space-y-4 mt-4">
                <FormField
                  control={form.control}
                  name="nome"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome do Escritório *</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex: Contabilidade Silva" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="cnpj"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>CNPJ</FormLabel>
                        <FormControl>
                          <Input placeholder="00.000.000/0001-00" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="telefone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Telefone</FormLabel>
                        <FormControl>
                          <Input placeholder="(00) 00000-0000" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="contato@escritorio.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="ativo">Ativo</SelectItem>
                          <SelectItem value="suspenso">Suspenso</SelectItem>
                          <SelectItem value="cancelado">Cancelado</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </TabsContent>

              <TabsContent value="plano" className="space-y-4 mt-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="plano"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Plano</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="basico">Básico</SelectItem>
                            <SelectItem value="profissional">Profissional</SelectItem>
                            <SelectItem value="premium">Premium</SelectItem>
                            <SelectItem value="enterprise">Enterprise</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="valor_mensal"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor Mensal (R$)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="dia_vencimento"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Dia do Vencimento</FormLabel>
                      <FormControl>
                        <Input type="number" min="1" max="28" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="limite_empresas"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Limite de Empresas</FormLabel>
                        <FormControl>
                          <Input type="number" min="1" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="limite_usuarios"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Limite de Usuários</FormLabel>
                        <FormControl>
                          <Input type="number" min="1" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </TabsContent>

              <TabsContent value="modulos" className="mt-4">
                <ModuloSelector
                  selected={modulosSelecionados}
                  onChange={setModulosSelecionados}
                />
              </TabsContent>

              {!isEditing && (
                <TabsContent value="admin" className="space-y-4 mt-4">
                  <FormField
                    control={form.control}
                    name="criar_admin"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                          <FormLabel>Criar usuário administrador</FormLabel>
                          <FormDescription>
                            Cria automaticamente um usuário admin vinculado a este escritório
                          </FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />

                  {criarAdmin && (
                    <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                      <FormField
                        control={form.control}
                        name="admin_nome"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nome Completo *</FormLabel>
                            <FormControl>
                              <Input placeholder="Nome do administrador" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="admin_email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email *</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="admin@escritorio.com" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="admin_senha"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Senha (opcional)</FormLabel>
                            <div className="flex gap-2">
                              <FormControl>
                                <div className="relative flex-1">
                                  <Input
                                    type={showPassword ? "text" : "password"}
                                    placeholder="Deixe em branco para gerar automaticamente"
                                    {...field}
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
                              </FormControl>
                              <Button type="button" variant="outline" onClick={generatePassword}>
                                <Key className="h-4 w-4 mr-2" />
                                Gerar
                              </Button>
                            </div>
                            <FormDescription>
                              Se não informada, uma senha temporária será gerada e exibida após a criação
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </TabsContent>
              )}
            </Tabs>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default EscritorioFormDialog;
