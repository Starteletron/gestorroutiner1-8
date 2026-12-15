import { supabase } from "@/integrations/supabase/client";

export interface WaveERPConnection {
  server_url: string;
  wave_username: string;
  wave_password?: string;
  connection_status: "connected" | "disconnected" | "connecting";
  last_connected_at?: string;
}

export const waveERPService = {
  async getIntegration(companyId: string) {
    const { data, error } = await supabase
      .from("waveerp_integrations")
      .select("id, company_id, server_url, wave_username, connection_status, last_connected_at, created_at, updated_at")
      .eq("company_id", companyId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async getPassword(companyId: string): Promise<string> {
    const { data, error } = await supabase.rpc("get_waveerp_password", {
      p_company_id: companyId,
    });
    if (error) {
      console.error("WaveERP password fetch failed:", error);
      return "";
    }
    return (data as string | null) ?? "";
  },

  async saveIntegration(
    companyId: string,
    integration: Partial<WaveERPConnection>
  ) {
    const { wave_password, ...rest } = integration;

    const { data: existing } = await supabase
      .from("waveerp_integrations")
      .select("id")
      .eq("company_id", companyId)
      .maybeSingle();

    let row;
    if (existing) {
      const { data, error } = await supabase
        .from("waveerp_integrations")
        .update(rest)
        .eq("company_id", companyId)
        .select()
        .single();
      if (error) throw error;
      row = data;
    } else {
      const { data, error } = await supabase
        .from("waveerp_integrations")
        .insert({
          company_id: companyId,
          server_url: rest.server_url || "",
          wave_username: rest.wave_username || "",
          ...rest,
        })
        .select()
        .single();
      if (error) throw error;
      row = data;
    }

    if (typeof wave_password === "string" && wave_password.length > 0) {
      const { error: pwdError } = await supabase.rpc("set_waveerp_password", {
        p_company_id: companyId,
        p_password: wave_password,
      });
      if (pwdError) throw pwdError;
    }

    return row;
  },

  async connect(serverUrl: string, userId: string, usuario: string, senha?: string) {
    try {
      const response = await fetch(`${serverUrl}/connect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: userId,
          usuario,
          senha,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Erro do servidor (${response.status}): ${errorText || "Falha na conexão"}`);
      }

      return await response.json();
    } catch (error: any) {
      console.error("WaveERP Connect Error:", error);
      if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
        if (window.location.protocol === 'https:' && serverUrl.startsWith('http:')) {
          throw new Error("Erro de Mixed Content: O navegador bloqueou a conexão HTTP a partir deste site HTTPS. Você precisa usar uma URL HTTPS para o servidor WaveERP ou permitir conteúdo não seguro no navegador.");
        }
        throw new Error("Erro de Rede ou CORS: Verifique se o servidor está online e se as permissões de CORS estão configuradas corretamente.");
      }
      throw error;
    }
  },

  async getStatus(serverUrl: string, userId: string) {
    try {
      const response = await fetch(`${serverUrl}/status/${userId}`);
      if (!response.ok) {
        throw new Error(`Erro de status (${response.status})`);
      }
      return await response.json();
    } catch (error: any) {
      console.error("WaveERP Status Error:", error);
      throw error;
    }
  },

  async disconnect(serverUrl: string, userId: string) {
    try {
      const response = await fetch(`${serverUrl}/disconnect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: userId,
        }),
      });

      if (!response.ok) {
        throw new Error(`Erro ao desconectar (${response.status})`);
      }

      return await response.json();
    } catch (error: any) {
      console.error("WaveERP Disconnect Error:", error);
      throw error;
    }
  }
};
