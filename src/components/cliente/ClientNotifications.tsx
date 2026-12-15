import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Bell,
  Receipt,
  FileCheck,
  FileText,
  DollarSign,
  Info,
  Check,
  ChevronRight,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface Notification {
  id: string;
  tipo: string;
  titulo: string;
  mensagem: string;
  link_destino: string | null;
  lida: boolean;
  created_at: string;
}

const tipoIconMap: Record<string, React.ElementType> = {
  guia_imposto: Receipt,
  obrigacao: FileCheck,
  declaracao: FileCheck,
  documento: FileText,
  financeiro: DollarSign,
  geral: Info,
};

const tipoColorMap: Record<string, string> = {
  guia_imposto: "bg-amber-500",
  obrigacao: "bg-blue-500",
  declaracao: "bg-blue-500",
  documento: "bg-purple-500",
  financeiro: "bg-green-500",
  geral: "bg-gray-500",
};

export function ClientNotifications() {
  const { selectedCompany } = useClient();
  const { isDark } = useClientTheme();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  // Fetch notifications
  const { data: notifications, isLoading } = useQuery({
    queryKey: ["client-notifications", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];

      const { data, error } = await supabase
        .from("client_notifications")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) throw error;
      return data as Notification[];
    },
    enabled: !!selectedCompany?.id,
    refetchInterval: 60000, // Refetch every minute
  });

  // Count unread
  const unreadCount = notifications?.filter((n) => !n.lida).length || 0;

  // Mark as read mutation
  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const { error } = await supabase
        .from("client_notifications")
        .update({ lida: true })
        .eq("id", notificationId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-notifications"] });
    },
  });

  // Mark all as read
  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id) return;

      const { error } = await supabase
        .from("client_notifications")
        .update({ lida: true })
        .eq("company_id", selectedCompany.id)
        .eq("lida", false);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-notifications"] });
    },
  });

  // Acknowledge and delete notification
  const acknowledgeNotificationMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const { error } = await supabase
        .from("client_notifications")
        .delete()
        .eq("id", notificationId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-notifications"] });
    },
  });

  // Acknowledge all notifications
  const acknowledgeAllMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id) return;

      const { error } = await supabase
        .from("client_notifications")
        .delete()
        .eq("company_id", selectedCompany.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-notifications"] });
    },
  });

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read
    if (!notification.lida) {
      markAsReadMutation.mutate(notification.id);
    }

    // Navigate if there's a destination
    if (notification.link_destino) {
      setOpen(false);
      navigate(notification.link_destino);
    }
  };

  const handleAcknowledge = (e: React.MouseEvent, notificationId: string) => {
    e.stopPropagation();
    acknowledgeNotificationMutation.mutate(notificationId);
  };

  const formatTime = (dateStr: string) => {
    return formatDistanceToNow(new Date(dateStr), {
      addSuffix: true,
      locale: ptBR,
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "relative",
            isDark ? "text-gray-200 hover:bg-white/10" : "text-foreground hover:bg-muted"
          )}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-xs"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="flex items-center justify-between p-3 border-b">
          <h3 className="font-semibold text-sm">Notificações</h3>
          {notifications && notifications.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 text-destructive hover:text-destructive"
              onClick={() => acknowledgeAllMutation.mutate()}
              disabled={acknowledgeAllMutation.isPending}
            >
              <Check className="h-3 w-3 mr-1" />
              Limpar todas
            </Button>
          )}
        </div>

        <ScrollArea className="max-h-80">
          {isLoading ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              Carregando...
            </div>
          ) : notifications && notifications.length > 0 ? (
            <div className="divide-y">
              {notifications.map((notification) => {
                const Icon = tipoIconMap[notification.tipo] || Info;
                const colorClass = tipoColorMap[notification.tipo] || "bg-gray-500";

                return (
                  <div
                    key={notification.id}
                    className={`flex items-start gap-3 p-3 transition-colors hover:bg-muted/50 ${
                      !notification.lida ? "bg-primary/5" : ""
                    }`}
                  >
                    <div
                      className={`flex-shrink-0 w-8 h-8 rounded-full ${colorClass} flex items-center justify-center`}
                    >
                      <Icon className="h-4 w-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-medium ${
                            !notification.lida ? "text-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {notification.titulo}
                        </span>
                        {!notification.lida && (
                          <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {notification.mensagem}
                      </p>
                      <p className="text-xs text-muted-foreground/70 mt-1">
                        {formatTime(notification.created_at)}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        {notification.link_destino && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => handleNotificationClick(notification)}
                          >
                            <ChevronRight className="h-3 w-3 mr-1" />
                            Ver
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs text-muted-foreground hover:text-foreground"
                          onClick={(e) => handleAcknowledge(e, notification.id)}
                          disabled={acknowledgeNotificationMutation.isPending}
                        >
                          <Check className="h-3 w-3 mr-1" />
                          Dar ciência
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <Bell className="h-8 w-8 text-muted-foreground/50 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">Nenhuma notificação</p>
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
