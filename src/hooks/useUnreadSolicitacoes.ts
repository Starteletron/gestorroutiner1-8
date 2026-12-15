import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Counts client_requests where the last message was sent by an internal user
 * (i.e., the client hasn't replied yet — unread response from staff).
 */
export const useUnreadSolicitacoes = () => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();

  return useQuery({
    queryKey: ["unread-solicitacoes", selectedCompany?.id, user?.id],
    queryFn: async () => {
      if (!selectedCompany?.id || !user?.id) return 0;

      // Get all open requests for this company (excluding "Chat Geral")
      const { data: requests } = await supabase
        .from("client_requests")
        .select("id")
        .eq("company_id", selectedCompany.id)
        .in("status", ["aberta", "em_andamento"])
        .neq("subject", "Chat Geral");

      if (!requests || requests.length === 0) return 0;

      let unreadCount = 0;

      for (const req of requests) {
        // Get the last message in this request
        const { data: lastMsg } = await supabase
          .from("client_request_messages")
          .select("user_id, is_internal")
          .eq("request_id", req.id)
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        // If the last message is from an internal user (not the current client), it's unread
        if (lastMsg && lastMsg.is_internal && lastMsg.user_id !== user.id) {
          unreadCount++;
        }
      }

      return unreadCount;
    },
    enabled: !!selectedCompany?.id && !!user?.id,
    refetchInterval: 15000,
  });
};
