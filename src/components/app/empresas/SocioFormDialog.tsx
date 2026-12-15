import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, Upload, Link2, FileText, X, ShieldCheck } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FormDescription } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useQuery } from "@tanstack/react-query";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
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
import { Loader2, UserPlus } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { CERTIFICATE_TYPES } from "@/lib/constants";
import { CLIENT_MODULES, CLIENT_CARGOS, getCargoById, PDV_SUBMODULES, ALL_PDV_SUBMODULE_KEYS, ARMAZEM_SUBMODULES, ALL_ARMAZEM_SUBMODULE_KEYS, ESTOQUE_TAB_SUBMODULES, ALL_ESTOQUE_TAB_KEYS, FINANCEIRO_SUBMODULES, ALL_FINANCEIRO_SUBMODULE_KEYS, RH_SUBMODULES, ALL_RH_SUBMODULE_KEYS } from "@/lib/client-modules";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Info } from "lucide-react";

const socioSchema = z.object({
  nome: z.string().min(2, "Nome é obrigatório"),
  email: z.string().email("Email inválido"),
  telefone: z.string().optional().nullable(),
  cpf: z.string().optional().nullable(),
  funcao: z.string().default("socio"),
  role_cliente: z.string().default("cliente_admin"),
  certificado_digital_tipo: z.string().optional().nullable(),
  certificado_digital_vencimento: z.string().optional().nullable(),
  certificado_digital_valor: z.string().optional().nullable().or(z.literal("")),
  certificado_digital_tipo_anexo: z.enum(["link", "upload"]).default("link"),
  certificado_digital_link_externo: z.string().optional().nullable().or(z.literal("")),
  endereco_cep: z.string().optional().nullable(),
  endereco_rua: z.string().optional().nullable(),
  endereco_numero: z.string().optional().nullable(),
  endereco_complemento: z.string().optional().nullable(),
  endereco_bairro: z.string().optional().nullable(),
  endereco_cidade: z.string().optional().nullable(),
  endereco_uf: z.string().optional().nullable(),
  senha: z.string().optional().nullable(),
  login_2fa_required: z.boolean().default(true),
  login_2fa_copy_admin: z.boolean().default(false),
  login_2fa_admin_email: z.string().email("E-mail inválido").optional().nullable().or(z.literal("")),
});

type SocioFormData = z.infer<typeof socioSchema>;

interface SocioFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  onSuccess: () => void;
  socio?: any;
}

export function SocioFormDialog({
  open,
  onOpenChange,
  companyId,
  onSuccess,
  socio,
}: SocioFormDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [createAccess, setCreateAccess] = useState(!socio); // default ON for new members
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedModules, setSelectedModules] = useState<string[]>(
    socio?.modulos_cliente || []
  );
  const [writeModules, setWriteModules] = useState<string[]>(
    socio?.modulos_escrita || []
  );

  // Fetch employees for this company
  const { data: employees } = useQuery({
    queryKey: ["employees-for-member", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, email, telefone, cpf, cargo, endereco_cep, endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, endereco_cidade, endereco_uf")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: open,
  });

  const form = useForm<SocioFormData>({
    resolver: zodResolver(socioSchema),
    defaultValues: {
      nome: socio?.nome || "",
      email: socio?.email || "",
      telefone: socio?.telefone || "",
      cpf: socio?.cpf || "",
      funcao: socio?.funcao || "socio",
      role_cliente: socio?.role_cliente || "cliente_admin",
      certificado_digital_tipo: socio?.certificado_digital_tipo || "",
      certificado_digital_vencimento: socio?.certificado_digital_vencimento || "",
      certificado_digital_valor: socio?.certificado_digital_valor?.toString() || "",
      certificado_digital_tipo_anexo: socio?.certificado_digital_tipo_anexo || "link",
      certificado_digital_link_externo: socio?.certificado_digital_link_externo || "",
      endereco_cep: socio?.endereco_cep || "",
      endereco_rua: socio?.endereco_rua || "",
      endereco_numero: socio?.endereco_numero || "",
      endereco_complemento: socio?.endereco_complemento || "",
      endereco_bairro: socio?.endereco_bairro || "",
      endereco_cidade: socio?.endereco_cidade || "",
      endereco_uf: socio?.endereco_uf || "",
      login_2fa_required: socio?.login_2fa_required ?? true,
      login_2fa_copy_admin: socio?.login_2fa_copy_admin ?? false,
      login_2fa_admin_email: socio?.login_2fa_admin_email || "",
      senha: "",
    },
  });

  const tipoAnexoCertificado = form.watch("certificado_digital_tipo_anexo");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 20 * 1024 * 1024) {
        toast.error("Arquivo muito grande. Máximo 20MB.");
        return;
      }
      setSelectedFile(file);
    }
  };

  const uploadFile = async (file: File): Promise<string> => {
    const fileExt = file.name.split(".").pop();
    const fileName = `cert-${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `members/${companyId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("company-documents")
      .upload(filePath, file);

    if (uploadError) {
      throw new Error(`Erro ao fazer upload do certificado: ${uploadError.message}`);
    }

    return filePath;
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let password = "";
    for (let i = 0; i < 10; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    form.setValue("senha", password);
    setShowPassword(true);
  };

  const handleEmployeeSelect = (employeeId: string) => {
    const emp = employees?.find((e) => e.id === employeeId);
    if (!emp) return;

    // Use the employee's cargo directly if it matches a CLIENT_CARGOS id, otherwise fallback
    const funcaoValue = emp.cargo && getCargoById(emp.cargo) ? emp.cargo : "vendedor";
    const cargo = getCargoById(funcaoValue);

    form.reset({
      ...form.getValues(),
      nome: emp.nome || "",
      email: emp.email || "",
      telefone: emp.telefone || "",
      cpf: emp.cpf || "",
      funcao: funcaoValue,
      role_cliente: cargo?.role_cliente || "cliente_pdv",
      endereco_cep: emp.endereco_cep || "",
      endereco_rua: emp.endereco_rua || "",
      endereco_numero: emp.endereco_numero || "",
      endereco_complemento: emp.endereco_complemento || "",
      endereco_bairro: emp.endereco_bairro || "",
      endereco_cidade: emp.endereco_cidade || "",
      endereco_uf: emp.endereco_uf || "",
    });
    if (cargo?.defaultModules) {
      setSelectedModules([...cargo.defaultModules]);
      setWriteModules([...cargo.defaultModules]);
    } else {
      setSelectedModules([]);
      setWriteModules([]);
    }
  };

  // Resolve the real cargo from employees table when editing
  const resolvedFuncao = (() => {
    if (socio?.cpf && employees) {
      const matchingEmp = employees.find(e => e.cpf === socio.cpf);
      if (matchingEmp?.cargo && getCargoById(matchingEmp.cargo)) {
        return matchingEmp.cargo;
      }
    }
    // Fallback to legacy map resolution
    return getCargoById(socio?.funcao) ? socio?.funcao : socio?.funcao;
  })();

  // Reset form when socio changes
  useEffect(() => {
    if (open) {
      const funcaoValue = resolvedFuncao || socio?.funcao || "socio";
      const cargo = getCargoById(funcaoValue);
      form.reset({
        nome: socio?.nome || "",
        email: socio?.email || "",
        telefone: socio?.telefone || "",
        cpf: socio?.cpf || "",
        funcao: funcaoValue,
        role_cliente: cargo?.role_cliente || socio?.role_cliente || "cliente_admin",
        certificado_digital_tipo: socio?.certificado_digital_tipo || "",
        certificado_digital_vencimento: socio?.certificado_digital_vencimento || "",
        certificado_digital_valor: socio?.certificado_digital_valor?.toString() || "",
        endereco_cep: socio?.endereco_cep || "",
        endereco_rua: socio?.endereco_rua || "",
        endereco_numero: socio?.endereco_numero || "",
        endereco_complemento: socio?.endereco_complemento || "",
        endereco_bairro: socio?.endereco_bairro || "",
        endereco_cidade: socio?.endereco_cidade || "",
        endereco_uf: socio?.endereco_uf || "",
        login_2fa_required: socio?.login_2fa_required ?? true,
        login_2fa_copy_admin: socio?.login_2fa_copy_admin ?? false,
        login_2fa_admin_email: socio?.login_2fa_admin_email || "",
        senha: "",
      });
      setSelectedModules(socio?.modulos_cliente || (cargo?.defaultModules ? [...cargo.defaultModules] : []));
      setWriteModules(socio?.modulos_escrita || (cargo?.defaultModules ? [...cargo.defaultModules] : []));
    }
  }, [socio, open, form, resolvedFuncao]);

  const onSubmit = async (data: SocioFormData) => {
    setIsSubmitting(true);
    try {
      let arquivoPath: string | null = socio?.certificado_digital_arquivo_path || null;

      if (data.certificado_digital_tipo_anexo === "upload" && selectedFile) {
        setIsUploading(true);
        arquivoPath = await uploadFile(selectedFile);
        setIsUploading(false);
      }

      const currentCargo = getCargoById(data.funcao);
      const isFullAccess = false; // All cargos now use explicit module lists
      const preparedData = {
        nome: data.nome,
        email: data.email,
        telefone: data.telefone || null,
        cpf: data.cpf || null,
        funcao: data.funcao,
        role_cliente: data.role_cliente,
        certificado_digital_tipo: data.certificado_digital_tipo || null,
        certificado_digital_vencimento: data.certificado_digital_vencimento || null,
        certificado_digital_valor: data.certificado_digital_valor ? parseFloat(data.certificado_digital_valor) : null,
        certificado_digital_tipo_anexo: data.certificado_digital_tipo_anexo,
        certificado_digital_link_externo: data.certificado_digital_tipo_anexo === "link" ? (data.certificado_digital_link_externo || null) : null,
        certificado_digital_arquivo_path: data.certificado_digital_tipo_anexo === "upload" ? arquivoPath : null,
        endereco_cep: data.endereco_cep || null,
        endereco_rua: data.endereco_rua || null,
        endereco_numero: data.endereco_numero || null,
        endereco_complemento: data.endereco_complemento || null,
        endereco_bairro: data.endereco_bairro || null,
        endereco_cidade: data.endereco_cidade || null,
        endereco_uf: data.endereco_uf || null,
        login_2fa_required: data.login_2fa_required !== false,
        login_2fa_copy_admin: !!data.login_2fa_copy_admin,
        login_2fa_admin_email: data.login_2fa_copy_admin ? (data.login_2fa_admin_email || null) : null,
        modulos_cliente: isFullAccess ? null : (selectedModules.length > 0 ? selectedModules : null),
        modulos_escrita: isFullAccess ? null : (writeModules.length > 0 ? writeModules : null),
      };

      if (socio?.id) {
        const { error } = await supabase
          .from("company_members")
          .update(preparedData as any)
          .eq("id", socio.id)
          .eq("company_id", companyId)
          .select("id")
          .single();
        if (error) throw error;

        // Sync user_roles if member has a linked user account
        if (socio.user_id) {
          // Remove old client roles and insert the new one
          await supabase
            .from("user_roles")
            .delete()
            .eq("user_id", socio.user_id)
            .in("role", ["cliente_admin", "cliente_colaborador", "cliente_pdv"]);
          
          await supabase
            .from("user_roles")
            .insert([{ user_id: socio.user_id, role: data.role_cliente as any }]);
        }

        toast.success("Sócio atualizado com sucesso!");
      } else {
        const insertData = {
          ...preparedData,
          company_id: companyId,
          status: createAccess && data.senha ? "ativo" : "pendente",
        };
        const { data: insertedRows, error } = await supabase
          .from("company_members")
          .insert([insertData])
          .select("id")
          .single();
        if (error) throw error;

        // If password provided, create access immediately
        if (createAccess && data.senha && data.senha.length >= 6 && insertedRows) {
          const { data: session } = await supabase.auth.getSession();
          const accessToken = session.session?.access_token;
          if (accessToken) {
            const response = await supabase.functions.invoke("create-client-user", {
              headers: { Authorization: `Bearer ${accessToken}` },
              body: {
                email: data.email,
                password: data.senha,
                full_name: data.nome,
                company_id: companyId,
                member_id: insertedRows.id,
                role: data.role_cliente || "cliente_admin",
                user_type: "external",
                login_2fa_required: data.login_2fa_required !== false,
              },
            });
            if (response.error || !response.data?.success) {
              toast.warning("Membro cadastrado, mas houve erro ao criar acesso: " + (response.data?.error || response.error?.message));
              form.reset();
              onSuccess();
              return;
            }
            toast.success("Membro cadastrado e acesso criado com sucesso!");
          } else {
            toast.success("Membro cadastrado! Sessão expirada, crie o acesso manualmente.");
          }
        } else {
          toast.success("Membro cadastrado com sucesso!");
        }
      }
      form.reset();
      setSelectedFile(null);
      onSuccess();
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar sócio");
    } finally {
      setIsSubmitting(false);
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{socio ? "Editar Sócio" : "Novo Sócio"}</DialogTitle>
          <DialogDescription>
            {socio
              ? "Atualize os dados do sócio"
              : "Cadastre um sócio que terá acesso ao portal do cliente"}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <Tabs defaultValue="dados" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="dados">Dados</TabsTrigger>
              <TabsTrigger value="acesso">Acesso</TabsTrigger>
              <TabsTrigger value="certificado">Certificado</TabsTrigger>
              <TabsTrigger value="endereco">Endereço</TabsTrigger>
            </TabsList>

            <TabsContent value="dados" className="space-y-4 mt-4">
            {/* Employee import selector - only show when creating new */}
            {!socio && employees && employees.length > 0 && (
              <div className="border rounded-lg p-4 bg-muted/30 space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <UserPlus className="h-4 w-4" />
                  Importar dados de funcionário
                </div>
                <Select onValueChange={handleEmployeeSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um funcionário cadastrado..." />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.nome} {emp.cargo ? `(${emp.cargo})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Selecione para preencher automaticamente os campos com os dados do funcionário.
                </p>
              </div>
            )}
            <FormField
              control={form.control}
              name="nome"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome Completo *</FormLabel>
                  <FormControl>
                    <Input placeholder="Nome do sócio" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email *</FormLabel>
                  <FormControl>
                    <Input placeholder="email@empresa.com" type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="telefone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Telefone / WhatsApp</FormLabel>
                    <FormControl>
                      <Input placeholder="(00) 00000-0000" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="cpf"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>CPF</FormLabel>
                    <FormControl>
                      <Input placeholder="000.000.000-00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Cargo Selection */}
            <FormField
              control={form.control}
              name="funcao"
              render={({ field }) => {
                const selectedCargo = getCargoById(field.value);
                return (
                  <FormItem>
                    <FormLabel>Cargo *</FormLabel>
                    <Select 
                      value={field.value} 
                      onValueChange={(value) => {
                        field.onChange(value);
                        const cargo = getCargoById(value);
                        if (cargo) {
                          form.setValue("role_cliente", cargo.role_cliente);
                          setSelectedModules(cargo.defaultModules ? [...cargo.defaultModules] : []);
                          setWriteModules(cargo.defaultModules ? [...cargo.defaultModules] : []);
                        }
                      }}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o cargo..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CLIENT_CARGOS.map((cargo) => (
                          <SelectItem key={cargo.id} value={cargo.id}>
                            {cargo.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedCargo && (
                      <Alert className="mt-2 bg-muted/50 border-muted">
                        <Info className="h-4 w-4" />
                        <AlertDescription className="text-xs">
                          {selectedCargo.description}
                        </AlertDescription>
                      </Alert>
                    )}
                    <FormMessage />
                  </FormItem>
                );
              }}
            />

            {/* Hidden role_cliente - auto-set by cargo */}
            <input type="hidden" {...form.register("role_cliente")} />

            </TabsContent>

            <TabsContent value="acesso" className="space-y-4 mt-4">
            {/* Module access - editable for cargos with specific modules */}
            {(
              <div className="border rounded-lg p-4 space-y-3">
                <div>
                  <p className="text-sm font-medium">Módulos Habilitados</p>
                  <p className="text-xs text-muted-foreground">
                    Módulos pré-configurados para o cargo selecionado. Marque "Gerenciar" para permitir criação/edição de dados.
                  </p>
                </div>
                {/* Header */}
                <div className="grid grid-cols-[1fr_auto] gap-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Módulo</span>
                  <span className="w-20 text-center">Gerenciar</span>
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
                                setSelectedModules((prev) => {
                                  if (prev.includes(mod.key)) {
                                    if (mod.key === "pdv") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("pdv_"));
                                    }
                                    if (mod.key === "rh") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("rh_"));
                                    }
                                    if (mod.key === "gestao_armazem") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("armazem_") && !m.startsWith("estoque_"));
                                    }
                                    return prev.filter((m) => m !== mod.key);
                                  } else {
                                    if (mod.key === "pdv") {
                                      const withoutPdv = prev.filter((m) => !m.startsWith("pdv_"));
                                      return [...withoutPdv, mod.key, ...ALL_PDV_SUBMODULE_KEYS];
                                    }
                                    if (mod.key === "rh") {
                                      const withoutRh = prev.filter((m) => !m.startsWith("rh_"));
                                      return [...withoutRh, mod.key, ...ALL_RH_SUBMODULE_KEYS];
                                    }
                                    return [...prev, mod.key];
                                  }
                                });
                                // If unchecking module, also remove from writeModules
                                if (isChecked) {
                                  setWriteModules((prev) => {
                                    if (mod.key === "pdv") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("pdv_"));
                                    }
                                    if (mod.key === "rh") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("rh_"));
                                    }
                                    if (mod.key === "gestao_armazem") {
                                      return prev.filter((m) => m !== mod.key && !m.startsWith("armazem_") && !m.startsWith("estoque_"));
                                    }
                                    return prev.filter((m) => m !== mod.key);
                                  });
                                }
                              }}
                            />
                            {mod.label}
                          </label>
                          <div className="w-20 flex justify-center">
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
                            />
                          </div>
                        </div>
                        {/* PDV sub-modules */}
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
                                        setSelectedModules((prev) =>
                                          prev.includes(sub.key) ? prev.filter((m) => m !== sub.key) : [...prev, sub.key]
                                        );
                                        if (subChecked) {
                                          setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                        }
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-20 flex justify-center">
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
                                        setSelectedModules((prev) =>
                                          prev.includes(sub.key) ? prev.filter((m) => m !== sub.key) : [...prev, sub.key]
                                        );
                                        if (subChecked) {
                                          setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                        }
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-20 flex justify-center">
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
                                        setSelectedModules((prev) =>
                                          prev.includes(sub.key) ? prev.filter((m) => m !== sub.key) : [...prev, sub.key]
                                        );
                                        if (subChecked) {
                                          setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                        }
                                      }}
                                      className="h-3.5 w-3.5"
                                    />
                                    {sub.label}
                                  </label>
                                  <div className="w-20 flex justify-center">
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
                                          setSelectedModules((prev) => {
                                            if (prev.includes(sub.key)) {
                                              // If unchecking armazem_estoque, also remove estoque_* keys
                                              if (sub.key === "armazem_estoque") {
                                                return prev.filter((m) => m !== sub.key && !m.startsWith("estoque_"));
                                              }
                                              return prev.filter((m) => m !== sub.key);
                                            }
                                            return [...prev, sub.key];
                                          });
                                          if (subChecked) {
                                            setWriteModules((prev) => prev.filter((m) => m !== sub.key));
                                          }
                                        }}
                                        className="h-3.5 w-3.5"
                                      />
                                      {sub.label}
                                    </label>
                                    <div className="w-20 flex justify-center">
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
                                  {/* Estoque tab sub-modules */}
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
                                                onCheckedChange={() => {
                                                  setSelectedModules((prev) =>
                                                    prev.includes(tab.key) ? prev.filter((m) => m !== tab.key) : [...prev, tab.key]
                                                  );
                                                  if (tabChecked) {
                                                    setWriteModules((prev) => prev.filter((m) => m !== tab.key));
                                                  }
                                                }}
                                                className="h-3 w-3"
                                              />
                                              {tab.label}
                                            </label>
                                            <div className="w-20 flex justify-center">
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

            {/* Password / Access creation - only for new members */}
            {!socio && (
              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4" />
                    <p className="text-sm font-medium">Criar Acesso ao Portal</p>
                  </div>
                  <Switch checked={createAccess} onCheckedChange={setCreateAccess} />
                </div>
                {createAccess && (
                  <div className="space-y-3">
                  <FormField
                    control={form.control}
                    name="senha"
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
                                value={field.value || ""}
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
                  </div>
                )}
              </div>
            )}

            <FormField
              control={form.control}
              name="login_2fa_required"
              render={({ field }) => (
                <FormItem className="flex items-start justify-between gap-4 rounded-lg border p-4 space-y-0">
                  <div className="space-y-1">
                    <FormLabel>Verificação em duas etapas</FormLabel>
                    <FormDescription>Solicitar código por e-mail após a senha.</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            {/* Código de verificação (2FA) */}
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" />
                <p className="text-sm font-medium">Código de verificação no login</p>
              </div>
              <FormField
                control={form.control}
                name="login_2fa_copy_admin"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start gap-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={!!field.value}
                        onCheckedChange={(checked) => field.onChange(checked === true)}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel className="cursor-pointer">
                        Enviar o código de verificação também para o admin
                      </FormLabel>
                      <FormDescription>
                        Além do e-mail deste usuário, o código de login será enviado para o e-mail administrativo informado.
                      </FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              {form.watch("login_2fa_copy_admin") && (
                <FormField
                  control={form.control}
                  name="login_2fa_admin_email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>E-mail do admin</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="gestaodecontabilidad3@gmail.com"
                          {...field}
                          value={field.value || ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>


            </TabsContent>

            <TabsContent value="certificado" className="space-y-4 mt-4">
            {/* Certificado Digital */}
            <div className="rounded-lg border p-4">
              <p className="text-sm font-medium mb-3">Certificado Digital</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="certificado_digital_tipo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Certificado</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || ""}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CERTIFICATE_TYPES.filter(t => t.value.includes('PF')).map((type) => (
                            <SelectItem key={type.value} value={type.value}>
                              {type.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="certificado_digital_vencimento"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vencimento</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="certificado_digital_valor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Valor do Certificado</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          step="0.01" 
                          placeholder="0,00" 
                          {...field} 
                          value={field.value || ""} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Upload do Certificado */}
              <div className="mt-4 space-y-4">
                <FormField
                  control={form.control}
                  name="certificado_digital_tipo_anexo"
                  render={({ field }) => (
                    <FormItem className="space-y-3">
                      <FormLabel>Anexo do Certificado</FormLabel>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                          className="flex gap-4"
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="link" id="cert-link" />
                            <Label htmlFor="cert-link" className="flex items-center gap-1 cursor-pointer">
                              <Link2 className="h-4 w-4" />
                              Link
                            </Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="upload" id="cert-upload" />
                            <Label htmlFor="cert-upload" className="flex items-center gap-1 cursor-pointer">
                              <Upload className="h-4 w-4" />
                              Upload
                            </Label>
                          </div>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {tipoAnexoCertificado === "link" ? (
                  <FormField
                    control={form.control}
                    name="certificado_digital_link_externo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Link Externo</FormLabel>
                        <FormControl>
                          <Input placeholder="https://drive.google.com/..." {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <div className="space-y-2">
                    <Label>Arquivo do Certificado</Label>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      className="hidden"
                      accept=".pdf,.pfx,.p12,.cer,.crt"
                    />
                    
                    {selectedFile ? (
                      <div className="flex items-center gap-2 p-3 border rounded-md bg-muted/50">
                        <FileText className="h-5 w-5 text-primary" />
                        <span className="flex-1 truncate text-sm">{selectedFile.name}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => setSelectedFile(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : socio?.certificado_digital_arquivo_path ? (
                      <div className="flex items-center gap-2 p-3 border rounded-md bg-muted/50">
                        <FileText className="h-5 w-5 text-primary" />
                        <span className="flex-1 truncate text-sm">Arquivo já enviado</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Substituir
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full h-16 border-dashed"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <Upload className="h-4 w-4 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            Clique para selecionar o certificado
                          </span>
                        </div>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>

            </TabsContent>

            <TabsContent value="endereco" className="space-y-4 mt-4">
            {/* Endereço */}
            <div className="rounded-lg border p-4">
              <p className="text-sm font-medium text-muted-foreground mb-3">Endereço</p>
              <div className="grid grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="endereco_cep"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CEP</FormLabel>
                      <FormControl>
                        <Input placeholder="00000-000" {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="endereco_rua"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Rua</FormLabel>
                      <FormControl>
                        <Input placeholder="Nome da rua" {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-4 gap-4 mt-3">
                <FormField
                  control={form.control}
                  name="endereco_numero"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número</FormLabel>
                      <FormControl>
                        <Input placeholder="Nº" {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="endereco_complemento"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Complemento</FormLabel>
                      <FormControl>
                        <Input placeholder="Apto, Sala..." {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="endereco_bairro"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Bairro</FormLabel>
                      <FormControl>
                        <Input placeholder="Bairro" {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-3 gap-4 mt-3">
                <FormField
                  control={form.control}
                  name="endereco_cidade"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Cidade</FormLabel>
                      <FormControl>
                        <Input placeholder="Cidade" {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="endereco_uf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>UF</FormLabel>
                      <FormControl>
                        <Input placeholder="UF" maxLength={2} {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
            </TabsContent>
            </Tabs>

            <div className="flex justify-end gap-3 border-t pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="btn-gold" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {socio ? "Salvar Alterações" : "Cadastrar Sócio"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
