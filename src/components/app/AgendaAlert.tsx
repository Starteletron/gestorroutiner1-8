import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Calendar, Clock, AlertTriangle, X } from "lucide-react";
import { format, isToday, isTomorrow, startOfDay, endOfDay, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: string;
  start_date: string;
  end_date: string | null;
  all_day: boolean;
  priority: string;
  status: string;
  color: string;
  company_id: string | null;
  assigned_to: string | null;
}

const AgendaAlert = () => {
  const { user, isAdmin, profile } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [openedEvents, setOpenedEvents] = useState<CalendarEvent[]>([]);

  const { data: upcomingEvents } = useQuery({
    queryKey: ["agenda-alert-events", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const today = startOfDay(new Date());
      const dayAfterTomorrow = endOfDay(addDays(today, 1));

      let query = supabase
        .from("calendar_events")
        .select("*")
        .gte("start_date", today.toISOString())
        .lte("start_date", dayAfterTomorrow.toISOString())
        .neq("status", "concluido")
        .order("start_date", { ascending: true });

      if (!isAdmin) {
        query = query.or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as CalendarEvent[];
    },
    enabled: !!user?.id && profile?.user_type === "internal",
  });

  useEffect(() => {
    const sessionKey = `agenda-alert-dismissed-${new Date().toDateString()}`;
    const wasDismissed = sessionStorage.getItem(sessionKey);

    if (!wasDismissed && upcomingEvents && upcomingEvents.length > 0 && !dismissed) {
      const timer = setTimeout(() => setOpen(true), 1000);
      return () => clearTimeout(timer);
    }
  }, [upcomingEvents, dismissed]);

  const handleDismiss = () => {
    const sessionKey = `agenda-alert-dismissed-${new Date().toDateString()}`;
    sessionStorage.setItem(sessionKey, "true");
    setDismissed(true);
    setOpen(false);
    setOpenedEvents([]);
  };

  const handleGoToAgenda = () => {
    setOpen(false);
    setOpenedEvents([]);
    navigate("/app/agenda");
  };

  const toggleEvent = (event: CalendarEvent) => {
    setOpenedEvents((prev) =>
      prev.some((e) => e.id === event.id)
        ? prev.filter((e) => e.id !== event.id)
        : [...prev, event]
    );
  };

  const closeFloating = (id: string) => {
    setOpenedEvents((prev) => prev.filter((e) => e.id !== id));
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "alta":
        return (
          <Badge className="bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/20 text-[10px] px-1.5 py-0 h-5">
            Alta
          </Badge>
        );
      case "media":
        return (
          <Badge className="bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 text-[10px] px-1.5 py-0 h-5">
            Média
          </Badge>
        );
      case "baixa":
        return (
          <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 text-[10px] px-1.5 py-0 h-5">
            Baixa
          </Badge>
        );
      default:
        return null;
    }
  };

  const getEventTypeLabel = (type: string) => {
    const types: Record<string, string> = {
      tarefa: "Tarefa",
      reuniao: "Reunião",
      prazo: "Prazo",
      lembrete: "Lembrete",
      outro: "Outro",
    };
    return types[type] || type;
  };

  const todayEvents = upcomingEvents?.filter((e) => isToday(new Date(e.start_date))) || [];
  const tomorrowEvents = upcomingEvents?.filter((e) => isTomorrow(new Date(e.start_date))) || [];

  if (!upcomingEvents || upcomingEvents.length === 0) return null;

  const renderEventRow = (event: CalendarEvent) => {
    const isOpen = openedEvents.some((e) => e.id === event.id);
    return (
      <button
        key={event.id}
        type="button"
        onClick={() => toggleEvent(event)}
        className={`group w-full text-left p-3 rounded-lg border border-border/60 bg-card/40 hover:bg-card/80 hover:border-border transition-all ${
          isOpen ? "ring-1 ring-primary/50 bg-card/80" : ""
        }`}
        style={{ borderLeftColor: event.color, borderLeftWidth: 3 }}
      >
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <p className="font-medium text-sm leading-snug line-clamp-2 flex-1">
            {event.title}
          </p>
          {getPriorityBadge(event.priority)}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span>
            {event.all_day
              ? "Dia todo"
              : format(new Date(event.start_date), "HH:mm", { locale: ptBR })}
          </span>
          <span className="opacity-50">•</span>
          <span className="px-1.5 py-0.5 rounded bg-muted/50 text-[10px] uppercase tracking-wide">
            {getEventTypeLabel(event.event_type)}
          </span>
        </div>
      </button>
    );
  };

  const total = (todayEvents.length || 0) + (tomorrowEvents.length || 0);

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg p-0 overflow-hidden border-border/60">
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-border/60 bg-gradient-to-br from-primary/10 via-transparent to-transparent">
            <DialogTitle className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/15 border border-primary/20 flex items-center justify-center">
                <Calendar className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1">
                <div className="text-base font-semibold leading-tight">Sua Agenda</div>
                <p className="text-xs text-muted-foreground font-normal mt-0.5">
                  {total} {total === 1 ? "evento próximo" : "eventos próximos"}
                </p>
              </div>
            </DialogTitle>
          </DialogHeader>

          <ScrollArea className="max-h-[55vh] px-5 py-4">
            <div className="space-y-4">
              {todayEvents.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-foreground/80">
                      Hoje
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      ({todayEvents.length})
                    </span>
                  </div>
                  <div className="space-y-2">{todayEvents.map(renderEventRow)}</div>
                </div>
              )}

              {tomorrowEvents.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-foreground/80">
                      Amanhã
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      ({tomorrowEvents.length})
                    </span>
                  </div>
                  <div className="space-y-2">{tomorrowEvents.map(renderEventRow)}</div>
                </div>
              )}
            </div>
          </ScrollArea>

          <div className="flex gap-2 px-5 py-3 border-t border-border/60 bg-muted/20">
            <Button variant="ghost" size="sm" onClick={handleDismiss} className="flex-1">
              <X className="h-4 w-4 mr-1.5" />
              Dispensar
            </Button>
            <Button size="sm" onClick={handleGoToAgenda} className="flex-1">
              <Calendar className="h-4 w-4 mr-1.5" />
              Ver Agenda
            </Button>
          </div>
        </DialogContent>
      </Dialog>


      {open && openedEvents.length > 0 && (
        <div className="fixed top-20 right-6 z-[60] flex flex-col gap-3 pointer-events-none">
          {openedEvents.map((event, idx) => (
            <div
              key={event.id}
              className="pointer-events-auto w-80 rounded-lg border bg-popover text-popover-foreground shadow-xl p-4 animate-in slide-in-from-right"
              style={{
                borderLeftColor: event.color,
                borderLeftWidth: 4,
                marginTop: idx === 0 ? 0 : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold">{event.title}</p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {isToday(new Date(event.start_date))
                      ? "Hoje"
                      : isTomorrow(new Date(event.start_date))
                      ? "Amanhã"
                      : format(new Date(event.start_date), "dd/MM", { locale: ptBR })}
                    {!event.all_day && (
                      <>
                        <span>•</span>
                        <span>{format(new Date(event.start_date), "HH:mm", { locale: ptBR })}</span>
                      </>
                    )}
                    <span>•</span>
                    <span>{getEventTypeLabel(event.event_type)}</span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0"
                  onClick={() => closeFloating(event.id)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2 mb-2">
                {getPriorityBadge(event.priority)}
              </div>
              {event.description ? (
                <ScrollArea className="max-h-60">
                  <p className="text-sm whitespace-pre-wrap">{event.description}</p>
                </ScrollArea>
              ) : (
                <p className="text-sm text-muted-foreground italic">Sem descrição</p>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default AgendaAlert;
