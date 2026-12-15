import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

const isUuid = (value: unknown): value is string =>
  typeof value === "string" && uuidRegex.test(value);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Não autorizado" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const jwtClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } = await jwtClient.auth.getUser();
    const requesterId = userData?.user?.id;

    if (userError || !requesterId) {
      return jsonResponse({ error: "Sessão inválida" }, 401);
    }

    const body = await req.json().catch(() => null);
    const companyId = body?.company_id;
    const requestedIds = Array.isArray(body?.user_ids)
      ? body.user_ids.filter(isUuid)
      : [];

    if (!isUuid(companyId)) {
      return jsonResponse({ error: "Empresa inválida" }, 400);
    }

    if (requestedIds.length === 0) {
      return jsonResponse({ profiles: [] });
    }

    const userIds = [...new Set(requestedIds)].slice(0, 200);

    // Use is_member_of_company_or_parent to support branch (filial) access
    const { data: canAccessDirect, error: canAccessError1 } = await supabaseAdmin.rpc("can_access_company", {
      _user_id: requesterId,
      _company_id: companyId,
    });

    const { data: canAccessViaParent, error: canAccessError2 } = await supabaseAdmin.rpc("is_member_of_company_or_parent", {
      _user_id: requesterId,
      _company_id: companyId,
    });

    const canAccessError = canAccessError1 || canAccessError2;
    const canAccess = canAccessDirect || canAccessViaParent;

    if (canAccessError) {
      console.error("activity-user-profiles access check failed", canAccessError);
      return jsonResponse({ error: "Não foi possível validar o acesso" }, 500);
    }

    if (!canAccess) {
      return jsonResponse({ error: "Acesso negado" }, 403);
    }

    // Collect all company IDs (main + branches) so we find users who acted on branches too
    const { data: branchRows } = await supabaseAdmin
      .from("companies")
      .select("id")
      .eq("matriz_id", companyId);

    const allCompanyIds = [companyId, ...(branchRows || []).map((b: any) => b.id)];

    // Fetch members from ALL related companies (main + branches) to find the user
    const [membersResult, profilesResult] = await Promise.all([
      supabaseAdmin
        .from("company_members")
        .select("user_id, nome, company_id")
        .in("company_id", allCompanyIds)
        .in("user_id", userIds),
      supabaseAdmin
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", userIds),
    ]);

    if (membersResult.error || profilesResult.error) {
      console.error("activity-user-profiles fetch failed", {
        membersError: membersResult.error,
        profilesError: profilesResult.error,
      });
      return jsonResponse({ error: "Não foi possível carregar os perfis das atividades" }, 500);
    }

    // Build a set of user IDs that are members of any related company
    const memberUserIds = new Set(
      (membersResult.data || []).map((m: any) => m.user_id).filter(isUuid)
    );

    const memberNameMap = new Map<string, string>();
    (membersResult.data || []).forEach((member: any) => {
      if (!isUuid(member.user_id) || typeof member.nome !== "string") return;
      // Prefer the main company member name, but accept any
      if (!memberNameMap.has(member.user_id) || member.company_id === companyId) {
        memberNameMap.set(member.user_id, member.nome);
      }
    });

    const profileMap = new Map<string, { full_name: string | null; avatar_url: string | null }>();
    (profilesResult.data || []).forEach((profile: any) => {
      if (!isUuid(profile.id)) return;
      profileMap.set(profile.id, {
        full_name: profile.full_name || null,
        avatar_url: profile.avatar_url || null,
      });
    });

    // Return profiles for all requested user IDs that exist in profiles or members
    const profiles = userIds
      .filter((userId) => profileMap.has(userId) || memberUserIds.has(userId))
      .map((userId) => {
        const profile = profileMap.get(userId);
        const fullName = profile?.full_name?.trim() || memberNameMap.get(userId) || "Desconhecido";

        return {
          id: userId,
          full_name: fullName,
          avatar_url: profile?.avatar_url || null,
        };
      });

    return jsonResponse({ profiles });
  } catch (error) {
    console.error("activity-user-profiles unexpected error", error);
    return jsonResponse({ error: "Não foi possível carregar os perfis das atividades" }, 500);
  }
});
