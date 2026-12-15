import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/** Counts conversations with unread client messages. */
export const usePendingConversations = () => {
  const { user, isAdmin } = useAuth();

  return useQuery({
    queryKey: ["pending-conversations", user?.id, isAdmin],
    queryFn: async () => {
      if (!user?.id) return 0;

      // Get company IDs based on user role
      let companyIds: string[] | null = null;

      if (!isAdmin) {
        const { data: responsibles } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id);

        if (!responsibles?.length) return 0;
        companyIds = [...new Set(responsibles.map(r => r.company_id))];
      }

      // Get all open/in_progress requests
      let query = supabase
        .from("client_requests")
        .select("id")
        .in("status", ["aberta", "aberto", "em_andamento"]);

      if (companyIds) {
        query = query.in("company_id", companyIds);
      }

      const { data: requests, error } = await query;
      if (error) {
        console.error("Error fetching requests:", error);
        return 0;
      }
      // Count requests where last message is from a client
      let unreadCount = 0;

      if (requests?.length) {
        // Get all external user IDs (clients)
        const { data: externalUsers } = await supabase
          .from("profiles")
          .select("id")
          .eq("user_type", "external");

        const externalUserIds = new Set(externalUsers?.map(u => u.id) || []);

        for (const request of requests) {
          const { data: lastMessage } = await supabase
            .from("client_request_messages")
            .select("user_id")
            .eq("request_id", request.id)
            .eq("is_deleted", false)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (lastMessage) {
            if (externalUserIds.has(lastMessage.user_id)) {
              unreadCount++;
            }
          } else {
            unreadCount++;
          }
        }
      }

      return unreadCount;
    },
    enabled: !!user?.id,
    refetchInterval: 10000,
    staleTime: 5000,
  });
};