import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { KeyRound, Loader2, Eye, EyeOff, RefreshCw } from "lucide-react";

const accessSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
});

type AccessFormData = z.infer<typeof accessSchema>;

interface CreatePFAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  empresa: {
    id: string;
    nome_completo?: string | null;
    razao_social: string;
    email?: string | null;
    telefone?: string | null;
    cpf?: string | null;
  };
  onSuccess: () => void;
}

export function CreatePFAccessDialog({
  open,
  onOpenChange,
  empresa,
  onSuccess,
}: CreatePFAccessDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [requireTwoFactor, setRequireTwoFactor] = useState(true);

  const form = useForm<AccessFormData>({
    resolver: zodResolver(accessSchema),
    defaultValues: {
      email: empresa.email || "",
      password: "",
    },
  });

  const generatePassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    form.setValue("password", password);
  };

  const onSubmit = async (data: AccessFormData) => {
    setIsSubmitting(true);
    try {
      // First, create the company_member record
      const { data: memberData, error: memberError } = await supabase
        .from("company_members")
        .insert({
          company_id: empresa.id,
          nome: empresa.nome_completo || empresa.razao_social,
          email: data.email,
          cpf: empresa.cpf,
          telefone: empresa.telefone,
          funcao: "Titular",
          role_cliente: "cliente_admin",
          status: "pendente",
          login_2fa_required: requireTwoFactor,
        })
        .select()
        .single();

      if (memberError) throw memberError;

      // Then, create the user access
      const { data: result, error } = await supabase.functions.invoke(
        "create-client-user",
        {
          body: {
            user_type: "external",
            email: data.email,
            password: data.password,
            company_id: empresa.id,
            member_id: memberData.id,
            role: "cliente_admin",
            full_name: empresa.nome_completo || empresa.razao_social,
            login_2fa_required: requireTwoFactor,
          },
        }
      );

      if (error) throw error;
      if (result?.error) throw new Error(result.error);

      toast.success("Acesso criado com sucesso!", {
        description: `Email: ${data.email}`,
      });
      form.reset();
      onSuccess();
    } catch (error: any) {
      console.error("Error creating access:", error);
      toast.error(error.message || "Erro ao criar acesso");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Criar Acesso ao Portal
          </DialogTitle>
          <DialogDescription>
            Crie as credenciais de acesso para {empresa.nome_completo || empresa.razao_social}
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
                    <Input type="email" placeholder="email@exemplo.com" {...field} />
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
                  <FormLabel>Senha Temporária</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <div className="relative flex-1">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="Senha de acesso"
                          {...field}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-0 top-0 h-full px-3"
                          onClick={() => setShowPassword(!showPassword)}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={generatePassword}
                      title="Gerar senha aleatória"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="bg-muted/50 p-3 rounded-lg text-sm">
              <p className="font-medium mb-1">Tipo de Acesso:</p>
              <p className="text-muted-foreground">
                Administrador (acesso completo ao portal do cliente)
              </p>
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

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button type="submit" className="btn-gold" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Criando...
                  </>
                ) : (
                  "Criar Acesso"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
