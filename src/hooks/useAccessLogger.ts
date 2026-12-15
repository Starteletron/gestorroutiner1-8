import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export const useAccessLogger = () => {
  const { user, profile, session } = useAuth();
  // Log once per auth session (so logout/login counts again)
  const lastLoggedSessionKey = useRef<string | null>(null);

  useEffect(() => {
    const logAccess = async () => {
      // If user signed out, reset so next login is logged
      if (!session?.user) {
        lastLoggedSessionKey.current = null;
        return;
      }

      // Log for any authenticated user type
      if (!user || !profile) {
        return;
      }

      // Use refresh_token when available (stable across token refresh); fallback to access_token
      const refreshToken = (session as unknown as { refresh_token?: string }).refresh_token;
      const sessionKey = `${user.id}:${refreshToken || session.access_token || ""}`;

      // Skip if already logged for this auth session
      if (lastLoggedSessionKey.current === sessionKey) {
        return;
      }

      // Mark as logged for this auth session
      lastLoggedSessionKey.current = sessionKey;

      try {
        // Get company info if available
        let companyName = null;
        if (profile.company_id) {
          const { data: company } = await supabase
            .from("companies")
            .select("razao_social")
            .eq("id", profile.company_id)
            .maybeSingle();
          companyName = company?.razao_social;
        }

        const { error } = await supabase.from("user_access_logs").insert({
          user_id: user.id,
          email: user.email,
          user_name: profile.full_name,
          company_id: profile.company_id,
          company_name: companyName,
          user_agent: navigator.userAgent,
          tenant_id: profile.tenant_id || null,
        } as any);

        if (error) throw error;

      } catch (error) {
        console.error("Error logging access:", error);
      }
    };

    logAccess();
  }, [user, profile, session]);
};
