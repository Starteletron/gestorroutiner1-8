import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Plus, Search, Users, Building2, MoreHorizontal, Pencil, Loader2, Trash2, Briefcase, Camera, X, Activity, UserPlus, KeyRound } from "lucide-react";
import { AccessLogsReport } from "@/components/app/config/AccessLogsReport";
import { AccessRequestsManager } from "@/components/admin/AccessRequestsManager";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import EscritorioUserFormDialog from "@/components/admin/EscritorioUserFormDialog";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import ModulosInternosSelector from "@/components/app/ModulosInternosSelector";

const DEPARTMENT_LABELS: Record<string, string> = {
  processual: "Processual",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
};

const ROLE_LABELS: Record<string, string> = {
  socio_admin: "Sócio/Admin",
  secretaria: "Secretaria",
  processual: "Processual",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
  analista: "Analista",
};

const CLIENT_ROLE_LABELS: Record<string, string> = {
  cliente_admin: "Admin",
  cliente_gestor: "Gestor",
  cliente_rh: "RH",
  cliente_financeiro: "Financeiro",
  cliente_readonly: "Somente Leitura",
  cliente_pdv: "PDV",
};

// Módulos habilitáveis para usuários internos do escritório.
// Inclui também módulos de operação do cliente (gestao_armazem/gestao_pedidos) que aparecem
// como badges em "Minhas Empresas" e precisam ser controláveis por usuário.
const MODULE_LABELS: Record<string, string> = {
  dashboard: "Início",
  agenda: "Agenda",
  empresas: "Empresas",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
  processual: "Processual",
  conversas: "Conversas",
  certificados: "Certificados",
  gestao_financeira: "Gestão Financeira Interna",
  gestao_armazem: "Gestão de Armazém",
  gestao_pedidos: "Gestão de Pedidos",
  clientes: "Gestão de Clientes",
};

interface InternalUser {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  departments: string[];
  created_at: string;
  roles: string[];
  responsible_companies: { id: string; razao_social: string }[];
}

interface ClientUser {
  id: string;
  email: string;
  full_name: string | null;
  company_id: string | null;
  companies: { id: string; razao_social: string } | null;
  roles: string[];
  created_at: string;
}

interface EscritorioUser {
  id: string;
  email: string;
  full_name: string | null;
  tenant_id: string | null;
  tenant_nome: string | null;
  departments: string[];
  roles: string[];
  created_at: string;
}

const Usuarios = () => {
  const { isAdmin, isSuperAdmin, profile } = useAuth();
  const currentTenantId = profile?.tenant_id ?? null;
  const [searchTerm, setSearchTerm] = usePersistentFilter("Usuarios:searchTerm", "");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEscritorioUserDialog, setShowEscritorioUserDialog] = useState(false);
  const [editingUser, setEditingUser] = useState<InternalUser | null>(null);
  const [formData, setFormData] = useState({
    email: "",
    full_name: "",
    departamentos: [] as string[],
    role: "analista",
    password: "",
    tipo_usuario: "colaborador" as "colaborador" | "socio",
    modulos_habilitados: [] as string[],
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [editingUserAvatarUrl, setEditingUserAvatarUrl] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userToDelete, setUserToDelete] = useState<{ id: string; name: string; type: 'internal' | 'client' | 'escritorio' } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [userToResetPassword, setUserToResetPassword] = useState<{ id: string; name: string } | null>(null);
  const [newPasswordValue, setNewPasswordValue] = useState("");
  const [forceChangePassword, setForceChangePassword] = useState(true);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const queryClient = useQueryClient();

  const handleResetPassword = async () => {
    if (!userToResetPassword) return;
    if (newPasswordValue.length < 6) {
      toast.error("A senha deve ter pelo menos 6 caracteres.");
      return;
    }
    setIsResettingPassword(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      const accessToken = session.session?.access_token;
      if (!accessToken) throw new Error("Sessão expirada. Faça login novamente.");

      const { data, error } = await supabase.functions.invoke("reset-user-password", {
        headers: { Authorization: `Bearer ${accessToken}` },
        body: {
          userId: userToResetPassword.id,
          newPassword: newPasswordValue,
          forceChange: forceChangePassword,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Senha redefinida com sucesso!");
      setUserToResetPassword(null);
      setNewPasswordValue("");
      setForceChangePassword(true);
    } catch (e: any) {
      toast.error(e.message || "Erro ao redefinir senha");
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Fetch internal users of the current tenant (or all tenant-less for super admin without tenant)
  const { data: internalUsers, isLoading: loadingInternal } = useQuery({
    queryKey: ["internal-users", currentTenantId, isSuperAdmin],
    queryFn: async () => {
      let query = supabase
        .from("profiles")
        .select("*")
        .eq("user_type", "internal");

      const { data: profiles, error } = await query.order("full_name");

      if (error) throw error;

      // Fetch roles, departments and responsible companies for each user
      const usersWithData: InternalUser[] = [];
      for (const profile of profiles || []) {
        const [rolesRes, deptsRes, respRes] = await Promise.all([
          supabase.from("user_roles").select("role").eq("user_id", profile.id),
          supabase.from("user_departments").select("departamento").eq("user_id", profile.id),
          supabase.from("company_responsibles").select("companies:company_id(id, razao_social)").eq("user_id", profile.id),
        ]);
        
        usersWithData.push({
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          avatar_url: profile.avatar_url || null,
          departments: deptsRes.data?.map(d => d.departamento) || [],
          created_at: profile.created_at,
          roles: rolesRes.data?.map(r => r.role) || [],
          responsible_companies: (respRes.data || [])
            .map((r: any) => r.companies)
            .filter((c: any) => c) as { id: string; razao_social: string }[],
        });
      }

      return usersWithData;
    },
  });

  // Fetch client users (profiles with user_type = 'external') - include ALL, even without company
  const { data: clientUsers, isLoading: loadingClients, refetch: refetchClients } = useQuery({
    queryKey: ["client-users"],
    queryFn: async () => {
      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, email, full_name, company_id, created_at")
        .eq("user_type", "external")
        .order("full_name");

      if (error) {
        console.error("[client-users] error fetching profiles:", error);
        throw error;
      }

      const list = profiles ?? [];
      const companyIds = Array.from(
        new Set(list.map((p: any) => p.company_id).filter((id: string | null): id is string => !!id))
      );
      const userIds = list.map((p: any) => p.id);

      const [companiesRes, rolesRes] = await Promise.all([
        companyIds.length
          ? supabase.from("companies").select("id, razao_social").in("id", companyIds)
          : Promise.resolve({ data: [] as any[], error: null }),
        userIds.length
          ? supabase.from("user_roles").select("user_id, role").in("user_id", userIds)
          : Promise.resolve({ data: [] as any[], error: null }),
      ]);

      if (companiesRes.error) console.error("[client-users] companies error:", companiesRes.error);
      if (rolesRes.error) console.error("[client-users] roles error:", rolesRes.error);

      const companyById = new Map<string, { id: string; razao_social: string }>(
        (companiesRes.data ?? []).map((c: any) => [c.id, c])
      );
      const rolesByUser = new Map<string, string[]>();
      (rolesRes.data ?? []).forEach((r: any) => {
        const arr = rolesByUser.get(r.user_id) ?? [];
        arr.push(r.role);
        rolesByUser.set(r.user_id, arr);
      });

      const usersWithRoles: ClientUser[] = list.map((profile: any) => ({
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        company_id: profile.company_id,
        companies: profile.company_id ? companyById.get(profile.company_id) ?? null : null,
        roles: rolesByUser.get(profile.id) ?? [],
        created_at: profile.created_at,
      }));

      return usersWithRoles;
    },
  });

  // Fetch escritório users (users with tenant_id, only for super admin)
  const { data: escritorioUsers, isLoading: loadingEscritorioUsers, refetch: refetchEscritorioUsers } = useQuery({
    queryKey: ["escritorio-users"],
    queryFn: async () => {
      // Fetch all tenants first
      const { data: tenants, error: tenantsError } = await (supabase
        .from("tenants" as any)
        .select("id, nome") as any);
      
      if (tenantsError) throw tenantsError;
      
      const tenantMap = new Map<string, string>();
      (tenants || []).forEach((t: { id: string; nome: string }) => {
        tenantMap.set(t.id, t.nome);
      });

      // Fetch internal users with tenant_id using raw query
      const { data: profiles, error } = await (supabase
        .from("profiles" as any)
        .select("*")
        .eq("user_type", "internal")
        .not("tenant_id", "is", null)
        .order("full_name") as any);

      if (error) throw error;

      const usersWithData: EscritorioUser[] = [];
      for (const profile of profiles || []) {
        const [rolesRes, deptsRes] = await Promise.all([
          supabase.from("user_roles").select("role").eq("user_id", profile.id),
          supabase.from("user_departments").select("departamento").eq("user_id", profile.id),
        ]);
        
        usersWithData.push({
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          tenant_id: profile.tenant_id,
          tenant_nome: profile.tenant_id ? tenantMap.get(profile.tenant_id) || "Desconhecido" : null,
          departments: deptsRes.data?.map(d => d.departamento) || [],
          roles: rolesRes.data?.map(r => r.role) || [],
          created_at: profile.created_at,
        });
      }

      return usersWithData;
    },
    enabled: isSuperAdmin,
  });

  // Fetch all companies for linking
  const { data: allCompanies } = useQuery({
    queryKey: ["all-companies", currentTenantId, isSuperAdmin],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, cnpj")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data;
    },
  });

  // State for editing client user
  const [editingClientUser, setEditingClientUser] = useState<ClientUser | null>(null);
  const [clientFormData, setClientFormData] = useState({
    company_id: "",
    role: "cliente_admin",
  });

  // Update client user mutation
  const updateClientUserMutation = useMutation({
    mutationFn: async ({
      userId,
      data,
    }: {
      userId: string;
      data: { company_id: string; role: string };
    }) => {
      // 1) Update profile with company_id (legacy + UI)
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ company_id: data.company_id || null })
        .eq("id", userId);

      if (profileError) throw profileError;

      // 2) Ensure membership exists for client portal scoping (preferred)
      if (data.company_id) {
        const roleCliente = data.role === "cliente_pdv" ? null : data.role;

        const { data: profileRow, error: profileFetchError } = await supabase
          .from("profiles")
          .select("email, full_name")
          .eq("id", userId)
          .maybeSingle();

        if (profileFetchError) throw profileFetchError;

        const memberEmail = profileRow?.email;
        const memberNome = profileRow?.full_name || profileRow?.email;

        if (!memberEmail || !memberNome) {
          throw new Error("Não foi possível obter nome/email do usuário para vincular a empresa.");
        }

        // Deactivate other active memberships
        await supabase
          .from("company_members")
          .update({ status: "inativo" })
          .eq("user_id", userId)
          .neq("company_id", data.company_id)
          .eq("status", "ativo");

        const { data: existingMembership, error: existingError } = await supabase
          .from("company_members")
          .select("id")
          .eq("user_id", userId)
          .eq("company_id", data.company_id)
          .maybeSingle();

        if (existingError) throw existingError;

        if (existingMembership?.id) {
          const { error: memberUpdateError } = await supabase
            .from("company_members")
            .update({ status: "ativo", role_cliente: roleCliente, funcao: "cliente" })
            .eq("id", existingMembership.id);
          if (memberUpdateError) throw memberUpdateError;
        } else {
          const { error: memberInsertError } = await supabase
            .from("company_members")
            .insert([
              {
                company_id: data.company_id,
                user_id: userId,
                nome: memberNome,
                email: memberEmail,
                status: "ativo",
                role_cliente: roleCliente,
                funcao: "cliente",
              },
            ]);
          if (memberInsertError) throw memberInsertError;
        }
      } else {
        // If unlinking, deactivate memberships
        await supabase
          .from("company_members")
          .update({ status: "inativo" })
          .eq("user_id", userId)
          .eq("status", "ativo");
      }

      // 3) Update client role
      if (data.role) {
        const roleValue = data.role as
          | "cliente_admin"
          | "cliente_gestor"
          | "cliente_rh"
          | "cliente_financeiro"
          | "cliente_readonly"
          | "cliente_pdv";

        // Remove old client roles
        await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", userId)
          .like("role", "cliente_%");

        // Insert new role
        await supabase.from("user_roles").insert({ user_id: userId, role: roleValue });
      }
    },
    onSuccess: () => {
      toast.success("Usuário cliente atualizado com sucesso!");
      refetchClients();
      setEditingClientUser(null);
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao atualizar usuário cliente");
    },
  });

  const handleEditClientUser = (user: ClientUser) => {
    setEditingClientUser(user);
    setClientFormData({
      company_id: user.company_id || "",
      role: user.roles.find(r => r.startsWith("cliente_")) || "cliente_admin",
    });
  };

  const handleClientSubmit = async () => {
    if (!editingClientUser) return;
    setIsSubmitting(true);
    try {
      await updateClientUserMutation.mutateAsync({ 
        userId: editingClientUser.id, 
        data: clientFormData 
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Create internal user mutation
  const createUserMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      try {
        const { data: session } = await supabase.auth.getSession();
        const accessToken = session.session?.access_token;
        if (!accessToken) throw new Error("Sessão expirada. Faça login novamente.");

        // Determine role based on tipo_usuario
        const role = data.tipo_usuario === "socio" ? "socio_admin" : data.role;

        // Use backend function to create user
        const { data: result, error } = await supabase.functions.invoke("create-client-user", {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: {
            email: data.email,
            full_name: data.full_name,
            password: data.password || undefined,
            user_type: "internal",
            departamentos: data.departamentos,
            role: role,
            modulos_usuario: data.modulos_habilitados,
            tenant_id: currentTenantId || undefined,
          },
        });

        if (error) throw error;
        if (result?.error) throw new Error(result.error);
        return result;
      } catch (err: any) {
        throw new Error(err?.message || "Erro ao criar usuário");
      }
    },
    onSuccess: () => {
      toast.success("Usuário interno criado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["internal-users"] });
      setShowCreateDialog(false);
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao criar usuário");
    },
  });

  // Update user mutation
  const updateUserMutation = useMutation({
    mutationFn: async ({ userId, data, avatarUrl }: { userId: string; data: Partial<typeof formData>; avatarUrl?: string | null }) => {
      // Update profile with avatar_url and modulos_habilitados
      const updateData: { full_name?: string; avatar_url?: string | null; modulos_habilitados?: string[] } = { 
        full_name: data.full_name,
        modulos_habilitados: data.modulos_habilitados || [],
      };
      if (avatarUrl !== undefined) {
        updateData.avatar_url = avatarUrl;
      }
      
      const { error: profileError } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", userId);

      if (profileError) throw profileError;

      // Update departments - delete old and insert new
      await supabase.from("user_departments").delete().eq("user_id", userId);
      
      if (data.departamentos && data.departamentos.length > 0) {
        const deptsToInsert = data.departamentos.map((dept) => ({
          user_id: userId,
          departamento: dept as "processual" | "fiscal" | "contabil" | "dp" | "financeiro",
        }));
        const { error: deptError } = await supabase.from("user_departments").insert(deptsToInsert);
        if (deptError) throw deptError;
      }

      // Determine role based on tipo_usuario
      const role = data.tipo_usuario === "socio" ? "socio_admin" : data.role;

      // Update role if changed
      if (role) {
        const roleValue = role as "socio_admin" | "secretaria" | "processual" | "fiscal" | "contabil" | "dp" | "financeiro" | "analista" | "cliente_admin" | "cliente_gestor" | "cliente_rh" | "cliente_financeiro" | "cliente_readonly" | "cliente_pdv";
        // Delete all existing roles first, then insert the new one
        await supabase.from("user_roles").delete().eq("user_id", userId);
        await supabase.from("user_roles").insert({ user_id: userId, role: roleValue });
        
        // If tipo is socio, also ensure socio_admin role is set
        if (data.tipo_usuario === "socio" && roleValue !== "socio_admin") {
          await supabase.from("user_roles").insert({ user_id: userId, role: "socio_admin" });
        }
      }
    },
    onSuccess: () => {
      toast.success("Usuário atualizado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["internal-users"] });
      queryClient.invalidateQueries({ queryKey: ["team-members-dashboard"] });
      setEditingUser(null);
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao atualizar usuário");
    },
  });

  // Delete user mutation - uses edge function to delete from auth.users
  const deleteUserMutation = useMutation({
    mutationFn: async ({ userId, userType }: { userId: string; userType: 'internal' | 'client' | 'escritorio' }) => {
      const { data: session } = await supabase.auth.getSession();
      const accessToken = session.session?.access_token;
      if (!accessToken) throw new Error("Sessão expirada. Faça login novamente.");

      const { data, error } = await supabase.functions.invoke("delete-user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: { userId, userType: userType === 'escritorio' ? 'internal' : userType },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { ...data, originalType: userType };
    },
    onSuccess: (result) => {
      toast.success("Usuário excluído com sucesso!");
      if (result.originalType === 'internal') {
        queryClient.invalidateQueries({ queryKey: ["internal-users"] });
      } else if (result.originalType === 'escritorio') {
        queryClient.invalidateQueries({ queryKey: ["escritorio-users"] });
      } else {
        queryClient.invalidateQueries({ queryKey: ["client-users"] });
      }
      setUserToDelete(null);
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao excluir usuário");
    },
  });

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeleting(true);
    try {
      await deleteUserMutation.mutateAsync({ userId: userToDelete.id, userType: userToDelete.type });
    } finally {
      setIsDeleting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      email: "",
      full_name: "",
      departamentos: [] as string[],
      role: "analista",
      password: "",
      tipo_usuario: "colaborador",
      modulos_habilitados: [],
    });
    setAvatarFile(null);
    setAvatarPreview(null);
    setEditingUserAvatarUrl(null);
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeAvatar = () => {
    setAvatarFile(null);
    setAvatarPreview(null);
    if (avatarInputRef.current) {
      avatarInputRef.current.value = "";
    }
  };

  const uploadAvatar = async (userId: string): Promise<string | null> => {
    if (!avatarFile) return null;
    
    const fileExt = avatarFile.name.split(".").pop();
    const fileName = `${userId}-${Date.now()}.${fileExt}`;
    const filePath = `internal-users/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, avatarFile, { upsert: true });

    if (uploadError) {
      console.error("Upload error:", uploadError);
      throw new Error("Erro ao fazer upload da imagem");
    }

    const { data: urlData } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    return urlData.publicUrl;
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      if (editingUser) {
        // Upload avatar if changed
        let avatarUrl = editingUserAvatarUrl;
        if (avatarFile) {
          avatarUrl = await uploadAvatar(editingUser.id);
        }
        await updateUserMutation.mutateAsync({ 
          userId: editingUser.id, 
          data: formData,
          avatarUrl 
        });
      } else {
        // For new users, we need to create the user first, then upload avatar
        await createUserMutation.mutateAsync(formData);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = async (user: InternalUser) => {
    setEditingUser(user);
    
    // Fetch current profile data including modulos_habilitados
    const { data: profile } = await supabase
      .from("profiles")
      .select("avatar_url, modulos_habilitados")
      .eq("id", user.id)
      .maybeSingle();
    
    const isSocio = user.roles.includes("socio_admin");
    // If socio, set role to socio_admin, otherwise find the first non-socio role
    const userRole = isSocio ? "socio_admin" : (user.roles.find(r => r !== "socio_admin") || "analista");
    
    setFormData({
      email: user.email,
      full_name: user.full_name || "",
      departamentos: user.departments,
      role: userRole,
      password: "",
      tipo_usuario: isSocio ? "socio" : "colaborador",
      modulos_habilitados: (profile?.modulos_habilitados as string[]) || [],
    });
    
    setEditingUserAvatarUrl(profile?.avatar_url || null);
    setAvatarFile(null);
    setAvatarPreview(null);
    setShowCreateDialog(true);
  };

  const filteredInternalUsers = internalUsers?.filter(
    (user) =>
      user.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredClientUsers = clientUsers?.filter(
    (user) =>
      user.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.companies?.razao_social?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredEscritorioUsers = escritorioUsers?.filter(
    (user) =>
      user.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.tenant_nome?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Separate clients without company for visual indication
  const clientsWithoutCompany = filteredClientUsers?.filter(u => !u.company_id) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Usuários</h1>
          <p className="text-muted-foreground">
            {isAdmin ? "Gerenciar usuários internos e clientes" : "Visualizar usuários"}
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            {isSuperAdmin && (
              <Button 
                variant="outline"
                onClick={() => setShowEscritorioUserDialog(true)}
              >
                <Briefcase className="h-4 w-4 mr-2" />
                Novo Usuário de Escritório
              </Button>
            )}
            <Button 
              className="btn-gold"
              onClick={() => {
                resetForm();
                setEditingUser(null);
                setShowCreateDialog(true);
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              Novo Usuário Interno
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="internos" className="space-y-4">
        <ReorderableTabsList groupKey="Usuarios">
          <TabsTrigger value="internos" className="gap-2">
            <Users className="h-4 w-4" />
            Usuários Internos ({internalUsers?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="clientes" className="gap-2">
            <Building2 className="h-4 w-4" />
            Usuários Clientes ({clientUsers?.length || 0})
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger value="escritorios" className="gap-2">
              <Briefcase className="h-4 w-4" />
              Usuários de Escritório ({escritorioUsers?.length || 0})
            </TabsTrigger>
          )}
          <TabsTrigger value="solicitacoes" className="gap-2">
            <UserPlus className="h-4 w-4" />
            Solicitações
          </TabsTrigger>
          <TabsTrigger value="acessos" className="gap-2">
            <Activity className="h-4 w-4" />
            Controle de Acessos
          </TabsTrigger>
        </ReorderableTabsList>

        {/* Filters */}
        <Card>
          <CardContent className="py-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nome ou email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <TabsContent value="internos">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Usuários Internos</CardTitle>
              <CardDescription>
                Colaboradores da contabilidade com acesso ao painel interno
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingInternal ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredInternalUsers && filteredInternalUsers.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredInternalUsers.map((user) => (
                    <Card key={user.id} className="overflow-hidden hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <Avatar className="h-12 w-12 shrink-0">
                            <AvatarImage src={user.avatar_url || undefined} alt={user.full_name || ""} />
                            <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                              {(user.full_name || user.email).slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-sm truncate">{user.full_name || "-"}</p>
                                <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                              </div>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleEdit(user)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Editar
                                  </DropdownMenuItem>
                                  {isAdmin && (
                                    <DropdownMenuItem
                                      onClick={() => setUserToResetPassword({ id: user.id, name: user.full_name || user.email })}
                                    >
                                      <KeyRound className="h-4 w-4 mr-2" />
                                      Redefinir senha
                                    </DropdownMenuItem>
                                  )}
                                  {isAdmin && (
                                    <DropdownMenuItem 
                                      onClick={() => setUserToDelete({ id: user.id, name: user.full_name || user.email, type: 'internal' })}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <Trash2 className="h-4 w-4 mr-2" />
                                      Excluir
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {user.roles.map((role) => (
                                <Badge key={role} variant="secondary" className="text-[10px]">
                                  {ROLE_LABELS[role] || role}
                                </Badge>
                              ))}
                            </div>
                            {user.departments.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {user.departments.map((dept) => (
                                  <Badge key={dept} variant="outline" className="text-[10px]">
                                    {DEPARTMENT_LABELS[dept] || dept}
                                  </Badge>
                                ))}
                              </div>
                            )}
                            {user.responsible_companies.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-border/40">
                                <p className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
                                  <Building2 className="h-3 w-3" />
                                  Responsável por:
                                </p>
                                <div className="flex flex-wrap gap-1">
                                  {user.responsible_companies.slice(0, 3).map((c) => (
                                    <Badge key={c.id} variant="secondary" className="text-[10px] max-w-[140px] truncate">
                                      {c.razao_social}
                                    </Badge>
                                  ))}
                                  {user.responsible_companies.length > 3 && (
                                    <Badge variant="secondary" className="text-[10px]">
                                      +{user.responsible_companies.length - 3}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  {searchTerm ? "Nenhum usuário encontrado." : "Nenhum usuário interno cadastrado ainda."}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="clientes" className="space-y-4">
          {/* Alert for clients without company */}
          {clientsWithoutCompany.length > 0 && (
            <Card className="border-amber-500 bg-amber-50 dark:bg-amber-950/20">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2 text-amber-700 dark:text-amber-400">
                  <Building2 className="h-5 w-5" />
                  Usuários sem empresa vinculada ({clientsWithoutCompany.length})
                </CardTitle>
                <CardDescription className="text-amber-600 dark:text-amber-500">
                  Esses usuários não conseguem acessar o portal do cliente. Vincule uma empresa para liberar o acesso.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {clientsWithoutCompany.map((user) => (
                    <Badge 
                      key={user.id} 
                      variant="outline" 
                      className="cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900 border-amber-500 text-amber-700 dark:text-amber-400"
                      onClick={() => handleEditClientUser(user)}
                    >
                      {user.full_name || user.email}
                      <Pencil className="h-3 w-3 ml-1" />
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Usuários Clientes</CardTitle>
              <CardDescription>
                Clientes com acesso ao portal do cliente
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingClients ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Perfil</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClientUsers && filteredClientUsers.length > 0 ? (
                      filteredClientUsers.map((user) => (
                        <TableRow key={user.id} className={!user.company_id ? "bg-amber-50/50 dark:bg-amber-950/10" : ""}>
                          <TableCell className="font-medium">
                            {user.full_name || "-"}
                          </TableCell>
                          <TableCell>{user.email}</TableCell>
                          <TableCell>
                            {user.companies?.razao_social ? (
                              user.companies.razao_social
                            ) : (
                              <Badge variant="outline" className="text-amber-600 border-amber-500">
                                Sem empresa
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {user.roles.filter(r => r.startsWith("cliente_")).map((role) => (
                                <Badge key={role} variant="secondary" className="text-xs">
                                  {CLIENT_ROLE_LABELS[role] || role.replace("cliente_", "")}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEditClientUser(user)}>
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Editar / Vincular Empresa
                                </DropdownMenuItem>
                                {isAdmin && (
                                  <DropdownMenuItem
                                    onClick={() => setUserToResetPassword({ id: user.id, name: user.full_name || user.email })}
                                  >
                                    <KeyRound className="h-4 w-4 mr-2" />
                                    Redefinir senha
                                  </DropdownMenuItem>
                                )}
                                {isAdmin && (
                                  <DropdownMenuItem 
                                    onClick={() => setUserToDelete({ id: user.id, name: user.full_name || user.email, type: 'client' })}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Excluir
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                          {searchTerm ? (
                            "Nenhum usuário encontrado."
                          ) : (
                            <>
                              Nenhum usuário cliente cadastrado ainda.
                              <br />
                              <span className="text-sm">Adicione sócios ao cadastrar uma empresa.</span>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Escritório Users Tab - Only for Super Admin */}
        {isSuperAdmin && (
          <TabsContent value="escritorios">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Usuários de Escritório</CardTitle>
                <CardDescription>
                  Usuários vinculados a escritórios de contabilidade específicos
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingEscritorioUsers ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Escritório</TableHead>
                        <TableHead>Departamento</TableHead>
                        <TableHead>Perfil</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredEscritorioUsers && filteredEscritorioUsers.length > 0 ? (
                        filteredEscritorioUsers.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">
                              {user.full_name || "-"}
                            </TableCell>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="bg-primary/10">
                                {user.tenant_nome}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {user.departments.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {user.departments.map((dept) => (
                                    <Badge key={dept} variant="outline">
                                      {DEPARTMENT_LABELS[dept] || dept}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {user.roles.map((role) => (
                                  <Badge key={role} variant="secondary" className="text-xs">
                                    {ROLE_LABELS[role] || role}
                                  </Badge>
                                ))}
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => setUserToResetPassword({ id: user.id, name: user.full_name || user.email })}
                                  >
                                    <KeyRound className="h-4 w-4 mr-2" />
                                    Redefinir senha
                                  </DropdownMenuItem>
                                  <DropdownMenuItem 
                                    onClick={() => setUserToDelete({ id: user.id, name: user.full_name || user.email, type: 'escritorio' })}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Excluir
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                            {searchTerm ? "Nenhum usuário encontrado." : "Nenhum usuário de escritório cadastrado ainda."}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}


        {/* Access Requests Tab */}
        <TabsContent value="solicitacoes">
          <AccessRequestsManager />
        </TabsContent>

        <TabsContent value="acessos">
          <AccessLogsReport />
        </TabsContent>
      </Tabs>

      {/* Create/Edit Internal User Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingUser ? "Editar Usuário Interno" : "Novo Usuário Interno"}
            </DialogTitle>
            <DialogDescription>
              {editingUser 
                ? "Atualize os dados do usuário interno" 
                : "Preencha os dados para criar um novo usuário interno"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Avatar Upload */}
            <div className="space-y-2">
              <Label>Foto do Perfil</Label>
              <div className="flex items-center gap-4">
                <div className="relative">
                  <Avatar className="h-20 w-20 border-2 border-muted">
                    <AvatarImage 
                      src={avatarPreview || editingUserAvatarUrl || ""} 
                      alt="Preview" 
                    />
                    <AvatarFallback className="text-lg bg-muted">
                      {formData.full_name 
                        ? formData.full_name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()
                        : "?"
                      }
                    </AvatarFallback>
                  </Avatar>
                  {(avatarPreview || editingUserAvatarUrl) && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute -top-1 -right-1 h-6 w-6 rounded-full"
                      onClick={removeAvatar}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
                <div className="flex-1">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                    id="avatar-upload"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => avatarInputRef.current?.click()}
                    className="w-full"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    {avatarPreview || editingUserAvatarUrl ? "Alterar Foto" : "Adicionar Foto"}
                  </Button>
                  <p className="text-xs text-muted-foreground mt-1">
                    JPG, PNG ou GIF. Máx 2MB.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                disabled={!!editingUser}
                placeholder="usuario@contabilidade.com"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="full_name">Nome Completo *</Label>
              <Input
                id="full_name"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                placeholder="Nome do usuário"
              />
            </div>

            {/* Perfil de Acesso */}
            <div className="space-y-2">
              <Label htmlFor="role">Perfil de Acesso *</Label>
              <Select
                value={formData.role}
                onValueChange={(value) => {
                  const isSocio = value === "socio_admin";
                  setFormData({ 
                    ...formData, 
                    role: value,
                    tipo_usuario: isSocio ? "socio" : "colaborador"
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o perfil" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="socio_admin">Sócio (acesso total)</SelectItem>
                  <SelectItem value="secretaria">Colaborador - Secretaria</SelectItem>
                  <SelectItem value="processual">Colaborador - Processual</SelectItem>
                  <SelectItem value="fiscal">Colaborador - Fiscal</SelectItem>
                  <SelectItem value="contabil">Colaborador - Contábil</SelectItem>
                  <SelectItem value="dp">Colaborador - DP</SelectItem>
                  <SelectItem value="financeiro">Colaborador - Financeiro</SelectItem>
                  <SelectItem value="analista">Colaborador - Analista</SelectItem>
                </SelectContent>
              </Select>
              {formData.role === "socio_admin" && (
                <p className="text-xs text-amber-600">
                  ⚠️ Sócios têm acesso total ao sistema, incluindo todas as configurações.
                </p>
              )}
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

            {/* Módulos Habilitados - só mostra para colaboradores */}
            {formData.role !== "socio_admin" && (
              <ModulosInternosSelector
                selectedModules={formData.modulos_habilitados}
                onChange={(modules) => setFormData({ ...formData, modulos_habilitados: modules })}
              />
            )}

            {!editingUser && (
              <div className="space-y-2">
                <Label htmlFor="password">Senha Inicial</Label>
                <Input
                  id="password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Deixe vazio para gerar automaticamente"
                />
                <p className="text-xs text-muted-foreground">
                  O usuário deverá alterar a senha no primeiro acesso.
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
              Cancelar
            </Button>
            <Button 
              className="btn-gold" 
              onClick={handleSubmit}
              disabled={isSubmitting || !formData.email || !formData.full_name}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editingUser ? "Salvar Alterações" : "Criar Usuário"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Client User Dialog */}
      <Dialog open={!!editingClientUser} onOpenChange={(open) => !open && setEditingClientUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Usuário Cliente</DialogTitle>
            <DialogDescription>
              Vincule uma empresa e defina o perfil de acesso do cliente
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm font-medium">{editingClientUser?.full_name || "-"}</p>
              <p className="text-sm text-muted-foreground">{editingClientUser?.email}</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="company_id">Empresa Vinculada *</Label>
              <Select
                value={clientFormData.company_id}
                onValueChange={(value) => setClientFormData({ ...clientFormData, company_id: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a empresa" />
                </SelectTrigger>
                <SelectContent>
                  {allCompanies?.map((company) => (
                    <SelectItem key={company.id} value={company.id}>
                      {company.razao_social} ({company.cnpj})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!clientFormData.company_id && (
                <p className="text-xs text-amber-600">
                  ⚠️ Sem empresa vinculada, o usuário não conseguirá acessar o portal do cliente.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="client_role">Perfil de Acesso *</Label>
              <Select
                value={clientFormData.role}
                onValueChange={(value) => setClientFormData({ ...clientFormData, role: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o perfil" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cliente_admin">Admin (acesso total)</SelectItem>
                  <SelectItem value="cliente_gestor">Gestor</SelectItem>
                  <SelectItem value="cliente_rh">RH</SelectItem>
                  <SelectItem value="cliente_financeiro">Financeiro</SelectItem>
                  <SelectItem value="cliente_readonly">Somente Leitura</SelectItem>
                  <SelectItem value="cliente_pdv">PDV</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingClientUser(null)}>
              Cancelar
            </Button>
            <Button 
              className="btn-gold" 
              onClick={handleClientSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Escritório User Form Dialog */}
      <EscritorioUserFormDialog
        open={showEscritorioUserDialog}
        onOpenChange={setShowEscritorioUserDialog}
        onSuccess={() => refetchEscritorioUsers()}
      />

      {/* Delete User Confirmation Dialog */}
      <AlertDialog open={!!userToDelete} onOpenChange={(open) => !open && setUserToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o usuário <strong>{userToDelete?.name}</strong>?
              <br /><br />
              Esta ação não pode ser desfeita. O usuário perderá todo o acesso ao sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={!!userToResetPassword}
        onOpenChange={(open) => {
          if (!open) {
            setUserToResetPassword(null);
            setNewPasswordValue("");
            setForceChangePassword(true);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Redefinir senha</DialogTitle>
            <DialogDescription>
              Defina uma nova senha para <strong>{userToResetPassword?.name}</strong>. Informe ao usuário a nova senha por um canal seguro.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="reset-password-input">Nova senha</Label>
              <Input
                id="reset-password-input"
                type="text"
                placeholder="Mínimo 6 caracteres"
                value={newPasswordValue}
                onChange={(e) => setNewPasswordValue(e.target.value)}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="force-change"
                checked={forceChangePassword}
                onCheckedChange={(c) => setForceChangePassword(!!c)}
              />
              <Label htmlFor="force-change" className="text-sm font-normal cursor-pointer">
                Exigir que o usuário troque a senha no próximo login
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUserToResetPassword(null)} disabled={isResettingPassword}>
              Cancelar
            </Button>
            <Button onClick={handleResetPassword} disabled={isResettingPassword || newPasswordValue.length < 6}>
              {isResettingPassword && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Redefinir senha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Usuarios;
