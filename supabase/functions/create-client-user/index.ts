import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type UserType = "internal" | "external";

type DepartmentType = "processual" | "fiscal" | "contabil" | "dp" | "financeiro";

type CreateInternalUserRequest = {
  email: string;
  password?: string;
  full_name: string;
  role: string;
  user_type: "internal";
  departamentos?: DepartmentType[];
  tenant_id?: string; // Optional: for creating users for specific tenants
  modulos_usuario?: string[]; // Optional: user-level module access
};

type CreateExternalUserRequest = {
  email: string;
  password: string;
  full_name: string;
  company_id: string;
  member_id: string;
  role: string;
  user_type: "external";
  login_2fa_required?: boolean;
};

type CreateUserRequest = CreateInternalUserRequest | CreateExternalUserRequest;

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} é obrigatório`);
  }
}

function assertUuid(value: unknown, field: string): asserts value is string {
  assertNonEmptyString(value, field);
  if (!uuidRegex.test(value)) {
    throw new Error(`${field} inválido`);
  }
}

function generatePassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    // Prefer the new opaque secret key (sb_secret_...) when the project uses
    // asymmetric JWT signing keys (ES256). Fallback to the legacy service_role JWT.
    const adminKey =
      Deno.env.get("SB_ADMIN_SECRET_KEY") ||
      Deno.env.get("SUPABASE_SECRET_KEY") ||
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify the caller is authenticated
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ success: false, error: "Não autorizado" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401 },
      );
    }

    const supabaseClient = createClient(supabaseUrl, adminKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Validate JWT using getClaims() (does not depend on session row)
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const jwtClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await jwtClient.auth.getClaims(token);
    const callerId = claimsData?.claims?.sub;

    if (claimsError || !callerId) {
      console.error("Claims error:", claimsError);
      return new Response(
        JSON.stringify({ success: false, error: "Token inválido" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401 },
      );
    }

    // Check if caller is admin
    const { data: isAdminResult, error: isAdminError } = await supabaseClient.rpc("is_admin", {
      _user_id: callerId,
    });
    if (isAdminError) throw isAdminError;
    if (!isAdminResult) {
      return new Response(
        JSON.stringify({ success: false, error: "Apenas administradores podem criar usuários" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 403 },
      );
    }

    const rawBody = await req.json();
    const user_type = (rawBody?.user_type ?? "external") as UserType;

    if (user_type !== "internal" && user_type !== "external") {
      throw new Error("user_type inválido");
    }

    // ---- INTERNAL USERS (painel /app/usuarios) ----
    if (user_type === "internal") {
      const body = rawBody as CreateInternalUserRequest;

      assertNonEmptyString(body.email, "email");
      assertNonEmptyString(body.full_name, "full_name");
      assertNonEmptyString(body.role, "role");

      const password = body.password?.trim() || generatePassword(12);

      const { data: authData, error: createError } = await supabaseClient.auth.admin.createUser({
        email: body.email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: body.full_name,
          user_type: "internal",
        },
      });

      let userId: string;

      if (createError) {
        if (createError.message.includes("already been registered")) {
          const { data: existingUsers, error: listError } = await supabaseClient.auth.admin.listUsers();
          if (listError) throw listError;
          const existingUser = existingUsers.users.find((u) => u.email === body.email);
          if (!existingUser) throw new Error("Usuário existe mas não foi possível localizá-lo.");
          userId = existingUser.id;
        } else {
          throw createError;
        }
      } else {
        userId = authData.user.id;
      }

      // Resolve tenant: explicit > caller's tenant > single existing tenant
      let resolvedTenantId: string | null = body.tenant_id ?? null;

      if (!resolvedTenantId) {
        const { data: callerProfile } = await supabaseClient
          .from("profiles")
          .select("tenant_id")
          .eq("id", callerId)
          .maybeSingle();
        resolvedTenantId = (callerProfile?.tenant_id as string | null) ?? null;
      }

      if (!resolvedTenantId) {
        const { data: tenants } = await supabaseClient
          .from("tenants")
          .select("id")
          .order("created_at", { ascending: true })
          .limit(1);
        resolvedTenantId = (tenants?.[0]?.id as string | undefined) ?? null;
      }

      // Build profile object with tenant_id and modulos
      const profileData: Record<string, unknown> = {
        id: userId,
        email: body.email,
        full_name: body.full_name,
        user_type: "internal",
        must_change_password: true,
      };

      if (resolvedTenantId) {
        profileData.tenant_id = resolvedTenantId;
      }


      // If modulos_usuario is provided, add it to the profile
      if (body.modulos_usuario && body.modulos_usuario.length > 0) {
        profileData.modulos_habilitados = body.modulos_usuario;
      }

      const { error: profileError } = await supabaseClient
        .from("profiles")
        .upsert(profileData);
      if (profileError) throw profileError;

      const { error: roleError } = await supabaseClient
        .from("user_roles")
        .insert({ user_id: userId, role: body.role });
      if (roleError) throw roleError;

      // Insert departments if provided
      if (body.departamentos && body.departamentos.length > 0) {
        const deptsToInsert = body.departamentos.map((dept) => ({
          user_id: userId,
          departamento: dept,
        }));
        const { error: deptError } = await supabaseClient
          .from("user_departments")
          .insert(deptsToInsert);
        if (deptError) throw deptError;
      }

      return new Response(
        JSON.stringify({
          success: true,
          user_id: userId,
          message: "Usuário interno criado com sucesso!",
          generated_password: body.password?.trim() ? undefined : password,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // ---- EXTERNAL USERS (portal do cliente / acesso em empresa) ----
    const body = rawBody as CreateExternalUserRequest;

    assertNonEmptyString(body.email, "email");
    assertNonEmptyString(body.password, "password");
    assertNonEmptyString(body.full_name, "full_name");
    assertUuid(body.company_id, "company_id");
    assertUuid(body.member_id, "member_id");
    assertNonEmptyString(body.role, "role");

    // Check if caller is super_admin (bypasses user limits)
    const { data: isSuperAdminResult } = await supabaseClient.rpc("is_super_admin", {
      _user_id: callerId,
    });
    const callerIsSuperAdmin = !!isSuperAdminResult;

    // Check if company can add more users (skip for super admin)
    if (!callerIsSuperAdmin) {
      const { data: canAdd, error: canAddError } = await supabaseClient.rpc("can_add_client_user", {
        p_company_id: body.company_id,
      });

      if (canAddError) {
        console.error("can_add_client_user error:", canAddError);
        throw new Error("Não foi possível validar o limite do plano. Verifique a empresa selecionada.");
      }

      if (!canAdd) {
        const { data: activeCount, error: activeCountError } = await supabaseClient.rpc(
          "count_active_client_users",
          { p_company_id: body.company_id },
        );
        if (activeCountError) console.error("count_active_client_users error:", activeCountError);

        const { data: company, error: companyError } = await supabaseClient
          .from("companies")
          .select("limite_usuarios_cliente")
          .eq("id", body.company_id)
          .maybeSingle();
        if (companyError) console.error("company select error:", companyError);

        throw new Error(
          `Limite de acessos do plano atingido. Limite: ${company?.limite_usuarios_cliente ?? 2}. Ativos: ${activeCount ?? 0}. Ajuste o plano ou aumente 'funcionarios_contratados'.`,
        );
      }
    }

    // Create the user in Auth
    const { data: authData, error: createError } = await supabaseClient.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: {
        full_name: body.full_name,
        user_type: "external",
      },
    });

    let userId: string;

    if (createError) {
      if (createError.message.includes("already been registered")) {
        // User already exists in auth - look up and reuse
        const { data: existingUsers, error: listError } = await supabaseClient.auth.admin.listUsers();
        if (listError) throw listError;

        const existingUser = existingUsers.users.find((u) => u.email === body.email);
        if (!existingUser) {
          throw new Error("Usuário existe mas não foi possível localizá-lo.");
        }
        userId = existingUser.id;

        // Update password for existing user
        const { error: updatePwdError } = await supabaseClient.auth.admin.updateUserById(userId, {
          password: body.password,
        });
        if (updatePwdError) {
          console.error("Password update error:", updatePwdError);
        }

        // Check if this user is already linked to this company
        const { data: existingMember } = await supabaseClient
          .from("company_members")
          .select("id")
          .eq("user_id", userId)
          .eq("company_id", body.company_id)
          .eq("status", "ativo")
          .maybeSingle();

        if (existingMember) {
          throw new Error("Este usuário já possui acesso ativo nesta empresa.");
        }
      } else {
        throw createError;
      }
    } else {
      userId = authData.user.id;
    }

    // Update/create profile
    const { error: profileError } = await supabaseClient
      .from("profiles")
      .upsert({
        id: userId,
        email: body.email,
        full_name: body.full_name,
        user_type: "external",
        company_id: body.company_id,
        must_change_password: true,
      });

    if (profileError) {
      console.error("Profile error:", profileError);
      throw profileError;
    }

    // Remove any old roles and set only the client role
    const { error: deleteRolesError } = await supabaseClient
      .from("user_roles")
      .delete()
      .eq("user_id", userId);
    if (deleteRolesError) {
      console.error("Delete roles error:", deleteRolesError);
    }

    const { error: roleError } = await supabaseClient
      .from("user_roles")
      .insert({
        user_id: userId,
        role: body.role,
      });
    if (roleError) {
      console.error("Role error:", roleError);
      throw roleError;
    }

    // Update company_member to link user_id and set status active
    const { error: memberError } = await supabaseClient
      .from("company_members")
      .update({
        user_id: userId,
        status: "ativo",
        login_2fa_required: body.login_2fa_required !== false,
      })
      .eq("id", body.member_id)
      .eq("company_id", body.company_id);

    if (memberError) {
      console.error("Member error:", memberError);
      throw memberError;
    }

    return new Response(
      JSON.stringify({
        success: true,
        user_id: userId,
        message: "Acesso criado com sucesso!",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (error: unknown) {
    console.error("Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
    return new Response(
      JSON.stringify({
        success: false,
        error: errorMessage,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      },
    );
  }
});
