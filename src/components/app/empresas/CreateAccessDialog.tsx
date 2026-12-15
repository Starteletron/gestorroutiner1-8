import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Eye, EyeOff, KeyRound } from "lucide-react";
import { CLIENT_MODULES, ClientModuleKey, PDV_SUBMODULES, ALL_PDV_SUBMODULE_KEYS, ARMAZEM_SUBMODULES, ALL_ARMAZEM_SUBMODULE_KEYS, ESTOQUE_TAB_SUBMODULES, ALL_ESTOQUE_TAB_KEYS, FINANCEIRO_SUBMODULES, ALL_FINANCEIRO_SUBMODULE_KEYS, RH_SUBMODULES, ALL_RH_SUBMODULE_KEYS } from "@/lib/client-modules";
import { Switch } from "@/components/ui/switch";

const accessSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
});

type AccessFormData = z.infer<typeof accessSchema>;

interface CreateAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: {
    id: string;
    nome: string;
    email: string;
    role_cliente: string;
    company_id: string;
    login_2fa_required?: boolean | null;
    modulos_cliente?: string[] | null;
    modulos_escrita?: string[] | null;
  };
  companyId: string;
  onSuccess: () => void;
}

export function CreateAccessDialog({
  open,
  onOpenChange,
  member,
  companyId,
  onSuccess,
}: CreateAccessDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [requireTwoFactor, setRequireTwoFactor] = useState(member.login_2fa_required !== false);
  const isAdmin = member.role_cliente === "cliente_admin";
  
  // For non-admin roles, manage selected modules
  const [selectedModules, setSelectedModules] = useState<string[]>(
    member.modulos_cliente || (isAdmin ? [] : [])
  );
  const [writeModules, setWriteModules] = useState<string[]>(
    member.modulos_escrita || (isAdmin ? [] : [])
  );

  const form = useForm<AccessFormData>({
    resolver: zodResolver(accessSchema),
    defaultValues: {
      email: member.email,
      password: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setRequireTwoFactor(member.login_2fa_required !== false);
  }, [open, member.id, member.login_2fa_required]);

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let password = "";
    for (let i = 0; i < 10; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    form.setValue("password", password);
    setShowPassword(true);
  };

  const toggleModule = (key: string) => {
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]
    );
  };

  const onSubmit = async (data: AccessFormData) => {
    // Validate that non-admin users have at least one module selected
    if (!isAdmin && selectedModules.length === 0) {
      toast.error("Selecione pelo menos um módulo para o funcionário.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const accessToken = session.session?.access_token;

      if (!accessToken) {
        throw new Error("Sessão expirada. Faça login novamente.");
      }

      // Save module config to the member before creating user
      const modulosToSave = isAdmin ? null : selectedModules;
      const escritaToSave = isAdmin ? null : writeModules;
      
      const { error: updateError } = await supabase
        .from("company_members")
        .update({
          modulos_cliente: modulosToSave,
          modulos_escrita: escritaToSave,
          login_2fa_required: requireTwoFactor,
        } as any)
        .eq("id", member.id);

      if (updateError) throw updateError;

      const response = await supabase.functions.invoke("create-client-user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: {
          email: data.email,
          password: data.password,
          full_name: member.nome,
          company_id: companyId,
          member_id: member.id,
          role: member.role_cliente || "cliente_admin",
          user_type: "external",
          login_2fa_required: requireTwoFactor,
        },
      });

      if (response.error) {
        throw new Error(response.error.message || "Erro ao criar acesso");
      }

      if (!response.data.success) {
        throw new Error(response.data.error || "Erro ao criar acesso");
      }

      toast.success("Acesso criado com sucesso!", {
        description: `O usuário pode acessar o portal com o email ${data.email}`,
      });
      form.reset();
      onSuccess();
    } catch (error: any) {
      toast.error(error.message || "Erro ao criar acesso");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Criar Acesso ao Portal
          </DialogTitle>
          <DialogDescription>
            Defina as credenciais de acesso para <strong>{member.nome}</strong>
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email de Acesso</FormLabel>
                  <FormControl>
                    <Input placeholder="email@empresa.com" type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Senha Inicial</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <div className="relative flex-1">
                        <Input 
                          type={showPassword ? "text" : "password"} 
                          placeholder="Mínimo 6 caracteres"
                          {...field} 
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </FormControl>
                    <Button type="button" variant="outline" onClick={generatePassword}>
                      Gerar
                    </Button>
                  </div>
                  <FormDescription>
                    O usuário será obrigado a trocar a senha no primeiro login.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="bg-muted/50 p-3 rounded-lg text-sm space-y-1">
              <p><strong>Nível de acesso:</strong> {member.role_cliente?.replace("cliente_", "").toUpperCase()}</p>
              {isAdmin && (
                <p className="text-muted-foreground">
                  Administradores têm acesso total a todos os módulos.
                </p>
              )}
              {member.role_cliente === "cliente_pdv" && (
                <p className="text-muted-foreground">
                  Este usuário terá acesso apenas ao módulo PDV.
                </p>
              )}
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
              <div className="space-y-1">
                <p className="text-sm font-medium">Verificação em duas etapas</p>
                <p className="text-xs text-muted-foreground">
                  Solicitar um código enviado por e-mail após informar a senha.
                </p>
              </div>
              <Switch checked={requireTwoFactor} onCheckedChange={setRequireTwoFactor} />
            </div>

            {/* Module selector for non-admin, non-PDV roles */}
            {!isAdmin && member.role_cliente !== "cliente_pdv" && (
              <div className="border rounded-lg p-4 space-y-3">
                <div>
                  <p className="text-sm font-medium">Módulos Habilitados</p>
                  <p className="text-xs text-muted-foreground">
                    Marque "Gerenciar" para permitir criação/edição de dados no módulo.
                  </p>
                </div>
                <div className="grid grid-cols-[1fr_auto] gap-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Módulo</span>
                  <span className="w-16 text-center">Gerenciar</span>
                </div>
                <div className="space-y-2">
                  {CLIENT_MODULES.map((mod) => {
                    const isChecked = selectedModules.includes(mod.key);
                    const canWrite = writeModules.includes(mod.key);
                    return (
                      <div key={mod.key}>
                        <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                          <label className="flex items-center gap-2 text-sm cursor-pointer">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => {
                                if (mod.key === "pdv") {
                                  if (isChecked) {
                                    setSelectedModules((prev) => prev.filter((m) => m !== mod.key && !m.startsWith("pdv_")));
                                    setWriteModules((prev) => prev.filter((m) => m !== mod.key && !m.startsWith("pdv_")));
                                  } else {
                                    setSelectedModules((prev) => [...prev.filter((m) => !m.startsWith("pdv_")), mod.key, ...ALL_PDV_SUBMODULE_KEYS]);
                                  }
                                } else if (mod.key === "rh") {
                                  if (isChecked) {
                                    setSelectedModules((prev) => prev.filter((m) => m !== mod.key && !m.startsWith("rh_")));
                                    setWriteModules((prev) => prev.filter((m) => m !== mod.key && !m.startsWith("rh_")));
                                  } else {
                                    setSelectedModules((prev) => [...prev.filter((m) => !m.startsWith("rh_")), mod.key, ...ALL_RH_SUBMODULE_KEYS]);
                                  }
                                } else {
                                  toggleModule(mod.key);
                                  if (isChecked) {
                                    setWriteModules((prev) => prev.filter((m) => m !== mod.key));
                                  }
                                }
                              }}
                            />
                            {mod.label}
                          </label>
                          <div className="w-16 flex justify-center">
                            <Switch
                              checked={canWrite}
                              disabled={!isChecked}
                              onCheckedChange={(checked) => {
                                setWriteModules((prev) => {
                                  if (checked) {
                                    if (mod.key === "pdv") {
                                      return [...prev.filter((m) => !m.startsWith("pdv_") && m !== "pdv"), mod.key, ...ALL_PDV_SUBMODULE_KEYS];
                                    }
                                    if (mod.key === "rh") {
                                      return [...prev.filter((m) => !m.startsWith("rh_") && m !== "rh"), mod.key, ...ALL_RH_SUBMODULE_KEYS];
                                    }
                                    return [...prev, mod.key];
                                  } else {
                                    if (mod.key === "pdv") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("pdv_"));
                                    }
                                    if (mod.key === "rh") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("rh_"));
                                    }
                                    return prev.filter((m) => m !== mod.key);
                                  }
                                });
                              }}
                              className="scale-75"
                            />
                          </div>
                        </div>
                        {mod.key === "pdv" && isChecked && (
                          <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-muted pl-3">
                            {PDV_SUBMODULES.map((sub) => {
                              const subChecked = selectedModules.includes(sub.key);
                              const subCanWrite = writeModules.includes(sub.key);
                              return (
                                <div key={sub.key} className="grid grid-cols-[1fr_auto] gap-2 items-center">
                                  <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
                                    <Checkbox
                                      checked={subChecked}
                                      onCheckedChange={() => {
                                        toggleModule(sub.key);
                                        if (subChecked) setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-16 flex justify-center">
                                    <Switch
                                      checked={subCanWrite}
                                      disabled={!subChecked}
                                      onCheckedChange={(checked) => {
                                        setWriteModules((prev) =>
                                          checked ? [...prev, sub.key] : prev.filter((m) => m !== sub.key)
                                        );
                                      }}
                                      className="scale-75"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {/* Financeiro sub-modules */}
                        {mod.key === "financeiro" && isChecked && (
                          <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-muted pl-3">
                            {FINANCEIRO_SUBMODULES.map((sub) => {
                              const subChecked = selectedModules.includes(sub.key);
                              const subCanWrite = writeModules.includes(sub.key);
                              return (
                                <div key={sub.key} className="grid grid-cols-[1fr_auto] gap-2 items-center">
                                  <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
                                    <Checkbox
                                      checked={subChecked}
                                      onCheckedChange={() => {
                                        toggleModule(sub.key);
                                        if (subChecked) setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-16 flex justify-center">
                                    <Switch
                                      checked={subCanWrite}
                                      disabled={!subChecked}
                                      onCheckedChange={(checked) => {
                                        setWriteModules((prev) =>
                                          checked ? [...prev, sub.key] : prev.filter((m) => m !== sub.key)
                                        );
                                      }}
                                      className="scale-75"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {/* RH sub-modules */}
                        {mod.key === "rh" && isChecked && (
                          <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-muted pl-3">
                            {RH_SUBMODULES.map((sub) => {
                              const subChecked = selectedModules.includes(sub.key);
                              const subCanWrite = writeModules.includes(sub.key);
                              return (
                                <div key={sub.key} className="grid grid-cols-[1fr_auto] gap-2 items-center">
                                  <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
                                    <Checkbox
                                      checked={subChecked}
                                      onCheckedChange={() => {
                                        toggleModule(sub.key);
                                        if (subChecked) setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-16 flex justify-center">
                                    <Switch
                                      checked={subCanWrite}
                                      disabled={!subChecked}
                                      onCheckedChange={(checked) => {
                                        setWriteModules((prev) =>
                                          checked ? [...prev, sub.key] : prev.filter((m) => m !== sub.key)
                                        );
                                      }}
                                      className="scale-75"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {/* RH sub-modules */}
                        {mod.key === "rh" && isChecked && (
                          <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-muted pl-3">
                            {RH_SUBMODULES.map((sub) => {
                              const subChecked = selectedModules.includes(sub.key);
                              const subCanWrite = writeModules.includes(sub.key);
                              return (
                                <div key={sub.key} className="grid grid-cols-[1fr_auto] gap-2 items-center">
                                  <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
                                    <Checkbox
                                      checked={subChecked}
                                      onCheckedChange={() => {
                                        toggleModule(sub.key);
                                        if (subChecked) setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-16 flex justify-center">
                                    <Switch
                                      checked={subCanWrite}
                                      disabled={!subChecked}
                                      onCheckedChange={(checked) => {
                                        setWriteModules((prev) =>
                                          checked ? [...prev, sub.key] : prev.filter((m) => m !== sub.key)
                                        );
                                      }}
                                      className="scale-75"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {/* Gestão de Armazém sub-modules */}
                        {mod.key === "gestao_armazem" && isChecked && (
                          <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-muted pl-3">
                            {ARMAZEM_SUBMODULES.map((sub) => {
                              const subChecked = selectedModules.includes(sub.key);
                              const subCanWrite = writeModules.includes(sub.key);
                              return (
                                <div key={sub.key}>
                                  <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                                    <label className="flex items-center gap-2 text-xs cursor-pointer text-muted-foreground hover:text-foreground">
                                      <Checkbox
                                        checked={subChecked}
                                        onCheckedChange={() => {
                                          if (subChecked && sub.key === "armazem_estoque") {
                                            setSelectedModules((prev) => prev.filter((m) => m !== sub.key && !m.startsWith("estoque_")));
                                          } else {
                                            toggleModule(sub.key);
                                          }
                                          if (subChecked) setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                        }}
                                        className="h-3.5 w-3.5"
                                      />
                                      {sub.label}
                                    </label>
                                    <div className="w-16 flex justify-center">
                                      <Switch
                                        checked={subCanWrite}
                                        disabled={!subChecked}
                                        onCheckedChange={(checked) => {
                                          setWriteModules((prev) =>
                                            checked ? [...prev, sub.key] : prev.filter((m) => m !== sub.key)
                                          );
                                        }}
                                        className="scale-75"
                                      />
                                    </div>
                                  </div>
                                  {sub.key === "armazem_estoque" && subChecked && (
                                    <div className="ml-5 mt-1.5 space-y-1 border-l-2 border-muted/50 pl-3">
                                      <p className="text-[10px] text-muted-foreground font-medium mb-1">Abas do Estoque:</p>
                                      {ESTOQUE_TAB_SUBMODULES.map((tab) => {
                                        const tabChecked = selectedModules.includes(tab.key);
                                        const tabCanWrite = writeModules.includes(tab.key);
                                        return (
                                          <div key={tab.key} className="grid grid-cols-[1fr_auto] gap-2 items-center">
                                            <label className="flex items-center gap-2 text-[11px] cursor-pointer text-muted-foreground hover:text-foreground">
                                              <Checkbox
                                                checked={tabChecked}
                                                onCheckedChange={() => toggleModule(tab.key)}
                                                className="h-3 w-3"
                                              />
                                              {tab.label}
                                            </label>
                                            <div className="w-16 flex justify-center">
                                              <Switch
                                                checked={tabCanWrite}
                                                disabled={!tabChecked}
                                                onCheckedChange={(checked) => {
                                                  setWriteModules((prev) =>
                                                    checked ? [...prev, tab.key] : prev.filter((m) => m !== tab.key)
                                                  );
                                                }}
                                                className="scale-[0.65]"
                                              />
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="btn-gold" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Criar Acesso
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
