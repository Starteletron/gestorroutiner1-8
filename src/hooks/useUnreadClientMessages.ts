import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";

export const useUnreadClientMessages = () => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();

  return useQuery({
    queryKey: ["unread-client-messages", selectedCompany?.id, user?.id],
    queryFn: async () => {
      if (!selectedCompany?.id || !user?.id) return 0;

      // Get the main chat request for this company
      const { data: mainRequest } = await supabase
        .from("client_requests")
        .select("id")
        .eq("company_id", selectedCompany.id)
        .eq("category", "outros")
        .eq("subject", "Chat Geral")
        .in("status", ["aberta", "em_andamento"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!mainRequest?.id) return 0;

      // Get the last message the user sent (to know when they last "read" the chat)
      const { data: lastUserMessage } = await supabase
        .from("client_request_messages")
        .select("created_at")
        .eq("request_id", mainRequest.id)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      // Count messages from others (internal users/office) that came after the last user message
      // If user never sent a message, count all messages from others
      let query = supabase
        .from("client_request_messages")
        .select("id", { count: "exact", head: true })
        .eq("request_id", mainRequest.id)
        .neq("user_id", user.id)
        .eq("is_deleted", false);

      if (lastUserMessage?.created_at) {
        query = query.gt("created_at", lastUserMessage.created_at);
      }

      const { count, error } = await query;

      if (error) throw error;
      return count || 0;
    },
    enabled: !!selectedCompany?.id && !!user?.id,
    refetchInterval: 10000, // Check every 10 seconds
  });
};
