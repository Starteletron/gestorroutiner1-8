import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Hook to count unread messages from clients in the internal area.
 * This checks for new messages in all open/in_progress requests where
 * the last message is NOT from an internal user.
 */
export const useUnreadInternalMessages = () => {
  const { user, isAdmin } = useAuth();

  return useQuery({
    queryKey: ["unread-internal-messages", user?.id, isAdmin],
    queryFn: async () => {
      if (!user?.id) return 0;

      // Get open requests
      let requestsQuery = supabase
        .from("client_requests")
        .select("id")
        .in("status", ["aberta", "aberto", "em_andamento"]);

      if (!isAdmin) {
        // Non-admins: only get requests for companies they're responsible for
        const { data: responsibles } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id);

        if (!responsibles?.length) return 0;

        const companyIds = [...new Set(responsibles.map(r => r.company_id))];
        requestsQuery = requestsQuery.in("company_id", companyIds);
      }

      const { data: requests, error: reqError } = await requestsQuery;
      if (reqError) throw reqError;
      if (!requests?.length) return 0;

      const requestIds = requests.map(r => r.id);

      // Count requests where the LAST message is from a client (not internal user)
      // This indicates an unread message that needs attention
      let unreadCount = 0;

      // For each request, check if the last message is from a non-internal user
      for (const requestId of requestIds) {
        const { data: lastMessage, error: msgError } = await supabase
          .from("client_request_messages")
          .select("user_id, is_internal")
          .eq("request_id", requestId)
          .eq("is_deleted", false)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (msgError) continue;

        // If last message exists and is from client (not internal), count as unread
        if (lastMessage && !lastMessage.is_internal) {
          // Check if this user is an internal user
          const { data: profile } = await supabase
            .from("profiles")
            .select("user_type")
            .eq("id", lastMessage.user_id)
            .maybeSingle();

          // If the last message is from an external user, count it
          if (profile?.user_type === "external") {
            unreadCount++;
          }
        }
      }

      return unreadCount;
    },
    enabled: !!user?.id,
    refetchInterval: 15000, // Refresh every 15 seconds
  });
};
