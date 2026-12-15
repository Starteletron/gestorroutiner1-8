import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Calendar as CalendarIcon,
  Plus,
  ChevronLeft,
  ChevronRight,
  List,
  Grid3X3,
  Clock,
  Building2,
  User,
  Pencil,
  Trash2,
  CheckCircle2,
  Search,
  GripVertical,
  Bell,
  BellOff,
} from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  addMonths,
  subMonths,
  isToday,
  parseISO,
  setDate,
  getDate,
  getHours,
  getMinutes,
  differenceInMinutes,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import EventFormDialog from "@/components/app/agenda/EventFormDialog";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
} from "@dnd-kit/core";

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: string;
  subject: string;
  start_date: string;
  end_date: string | null;
  all_day: boolean;
  company_id: string | null;
  assigned_to: string | null;
  created_by: string;
  priority: string;
  status: string;
  reminder_minutes: number;
  color: string;
  departamento: string | null;
  companies?: { razao_social: string; nome_fantasia: string | null } | null;
  profiles?: { full_name: string | null; email: string } | null;
}

const SUBJECTS = [
  { value: "geral", label: "Geral" },
  { value: "fiscal", label: "Fiscal" },
  { value: "contabil", label: "Contábil" },
  { value: "dp", label: "Departamento Pessoal" },
  { value: "financeiro", label: "Financeiro" },
  { value: "processual", label: "Processual" },
  { value: "reuniao_interna", label: "Reunião Interna" },
  { value: "reuniao_cliente", label: "Reunião com Cliente" },
  { value: "prazo_legal", label: "Prazo Legal" },
  { value: "entrega", label: "Entrega" },
  { value: "cobranca", label: "Cobrança" },
  { value: "administrativo", label: "Administrativo" },
];

// Draggable Event Component
const DraggableEvent = ({ event, onEdit }: { event: CalendarEvent; onEdit: (e: CalendarEvent) => void }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: event.id,
    data: { event },
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: isDragging ? 999 : undefined,
        opacity: isDragging ? 0.5 : 1,
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        backgroundColor: `${event.color}20`,
        borderLeft: `3px solid ${event.color}`,
      }}
      className={`text-xs p-1 rounded truncate cursor-grab active:cursor-grabbing hover:opacity-80 flex items-center gap-1 ${
        event.status === "concluido" ? "line-through opacity-60" : ""
      }`}
      {...listeners}
      {...attributes}
    >
      <GripVertical className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
      <span
        className="truncate flex-1"
        onClick={(e) => {
          e.stopPropagation();
          onEdit(event);
        }}
      >
        {event.title}
      </span>
    </div>
  );
};

// Droppable Day Cell Component
const DroppableDay = ({
  day,
  isSelected,
  isCurrentMonth,
  isTodayDate,
  events,
  onSelect,
  onEditEvent,
}: {
  day: Date;
  isSelected: boolean;
  isCurrentMonth: boolean;
  isTodayDate: boolean;
  events: CalendarEvent[];
  onSelect: () => void;
  onEditEvent: (e: CalendarEvent) => void;
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: format(day, "yyyy-MM-dd"),
    data: { day },
  });

  return (
    <div
      ref={setNodeRef}
      onClick={onSelect}
      className={`min-h-[100px] p-1 border-b border-r cursor-pointer transition-colors ${
        isSelected ? "bg-primary/10" : "hover:bg-muted/50"
      } ${!isCurrentMonth ? "bg-muted/30 text-muted-foreground" : ""} ${
        isOver ? "bg-primary/20 ring-2 ring-primary ring-inset" : ""
      }`}
    >
      <div
        className={`text-sm font-medium p-1 w-7 h-7 flex items-center justify-center rounded-full ${
          isTodayDate ? "bg-primary text-primary-foreground" : ""
        }`}
      >
        {format(day, "d")}
      </div>
      <div className="space-y-1 mt-1">
        {events.slice(0, 3).map((event) => (
          <DraggableEvent key={event.id} event={event} onEdit={onEditEvent} />
        ))}
        {events.length > 3 && (
          <div className="text-xs text-muted-foreground text-center">
            +{events.length - 3} mais
          </div>
        )}
      </div>
    </div>
  );
};

const Agenda = () => {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [searchTerm, setSearchTerm] = usePersistentFilter("Agenda:searchTerm", "");
  const [filterType, setFilterType] = useState("all");
  const [filterSubject, setFilterSubject] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [filterStatus, setFilterStatus] = usePersistentFilter("Agenda:filterStatus", "all");
  const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null);
  const [daySheetOpen, setDaySheetOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notifiedEvents, setNotifiedEvents] = useState<Set<string>>(new Set());

  // Request notification permission
  const requestNotificationPermission = useCallback(async () => {
    if (!("Notification" in window)) {
      toast({ title: "Notificações não suportadas", description: "Seu navegador não suporta notificações.", variant: "destructive" });
      return;
    }

    if (Notification.permission === "granted") {
      setNotificationsEnabled(true);
      toast({ title: "Notificações ativadas!" });
    } else if (Notification.permission !== "denied") {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        setNotificationsEnabled(true);
        toast({ title: "Notificações ativadas!" });
      } else {
        toast({ title: "Permissão negada", description: "Você negou a permissão para notificações.", variant: "destructive" });
      }
    } else {
      toast({ title: "Notificações bloqueadas", description: "As notificações estão bloqueadas no navegador.", variant: "destructive" });
    }
  }, [toast]);

  // Check notification permission on mount
  useEffect(() => {
    if ("Notification" in window && Notification.permission === "granted") {
      setNotificationsEnabled(true);
    }
  }, []);

  // Auto-rollover: move pending events from past months into the current month
  // so unfinished tasks don't get forgotten.
  useEffect(() => {
    if (!user?.id) return;
    const run = async () => {
      const now = new Date();
      const currentMonthStart = startOfMonth(now);
      const { data: overdue, error } = await supabase
        .from("calendar_events")
        .select("id, start_date, end_date, description")
        .eq("status", "pendente")
        .lt("start_date", currentMonthStart.toISOString())
        .or(`created_by.eq.${user.id},assigned_to.eq.${user.id}`);
      if (error || !overdue || overdue.length === 0) return;

      const lastDayOfCurrent = endOfMonth(now).getDate();
      let movedCount = 0;
      for (const ev of overdue) {
        try {
          const original = parseISO(ev.start_date);
          const day = Math.min(getDate(original), lastDayOfCurrent);
          const newStart = new Date(now.getFullYear(), now.getMonth(), day, getHours(original), getMinutes(original), 0, 0);
          let newEnd: string | null = null;
          if (ev.end_date) {
            const originalEnd = parseISO(ev.end_date);
            const diffMs = originalEnd.getTime() - original.getTime();
            newEnd = new Date(newStart.getTime() + diffMs).toISOString();
          }
          const rolloverNote = `\n\n[Reagendado automaticamente de ${format(original, "dd/MM/yyyy")} por não ter sido concluído no mês anterior]`;
          const baseDesc = ev.description || "";
          const newDescription = baseDesc.includes("[Reagendado automaticamente")
            ? baseDesc
            : `${baseDesc}${rolloverNote}`;
          const { error: updErr } = await supabase
            .from("calendar_events")
            .update({
              start_date: newStart.toISOString(),
              end_date: newEnd,
              description: newDescription,
            })
            .eq("id", ev.id);
          if (!updErr) movedCount++;
        } catch (e) {
          // ignore individual failures
        }
      }
      if (movedCount > 0) {
        queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
        queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
        toast({
          title: "Eventos reagendados",
          description: `${movedCount} evento(s) pendente(s) do(s) mês(es) anterior(es) foram movidos para o mês atual.`,
        });
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Drag sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Dialog states
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<CalendarEvent | null>(null);

  // Fetch events for the current month view
  const { data: events, isLoading } = useQuery({
    queryKey: ["calendar-events", format(currentMonth, "yyyy-MM"), isAdmin ? "admin" : user?.id],
    queryFn: async () => {
      const monthStart = startOfMonth(currentMonth);
      const monthEnd = endOfMonth(currentMonth);
      const viewStart = startOfWeek(monthStart, { locale: ptBR });
      const viewEnd = endOfWeek(monthEnd, { locale: ptBR });

      let q = supabase
        .from("calendar_events")
        .select(`
          *,
          companies:company_id (razao_social, nome_fantasia)
        `)
        .gte("start_date", viewStart.toISOString())
        .lte("start_date", viewEnd.toISOString())
        .order("start_date", { ascending: true });

      // Non-admin internal users only see events assigned to them or created by them
      if (!isAdmin && user?.id) {
        q = q.or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`);
      }

      const { data, error } = await q;
      if (error) throw error;

      // Fetch assigned user info separately
      const eventsWithUsers = await Promise.all(
        (data || []).map(async (event) => {
          let profiles = null;
          if (event.assigned_to) {
            const { data: profileData } = await supabase
              .from("profiles")
              .select("full_name, email")
              .eq("id", event.assigned_to)
              .single();
            profiles = profileData;
          }
          return { ...event, profiles } as CalendarEvent;
        })
      );

      return eventsWithUsers;
    },
    enabled: !!user?.id,
  });

  // Notification system - check every minute for upcoming events
  useEffect(() => {
    if (!notificationsEnabled || !events) return;

    const checkUpcomingEvents = () => {
      const now = new Date();
      
      events.forEach((event) => {
        if (event.status === "concluido") return;
        if (notifiedEvents.has(event.id)) return;
        
        const eventTime = parseISO(event.start_date);
        const minutesUntil = differenceInMinutes(eventTime, now);
        
        // Notify 10 minutes before
        if (minutesUntil > 0 && minutesUntil <= 10) {
          const notification = new Notification(`📅 ${event.title}`, {
            body: `Começa em ${minutesUntil} minuto${minutesUntil !== 1 ? 's' : ''}`,
            icon: '/pwa-192x192.png',
            tag: event.id,
            requireInteraction: true,
          });

          notification.onclick = () => {
            window.focus();
            handleEditEvent(event);
          };

          setNotifiedEvents((prev) => new Set(prev).add(event.id));
        }
      });
    };

    // Check immediately and then every minute
    checkUpcomingEvents();
    const interval = setInterval(checkUpcomingEvents, 60000);

    return () => clearInterval(interval);
  }, [notificationsEnabled, events, notifiedEvents]);

  // Reset notified events when month changes
  useEffect(() => {
    setNotifiedEvents(new Set());
  }, [currentMonth]);

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await supabase
        .from("calendar_events")
        .delete()
        .eq("id", eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
      toast({ title: "Evento excluído!" });
      setDeletingEvent(null);
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao excluir",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Mark as completed mutation
  const completeMutation = useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await supabase
        .from("calendar_events")
        .update({ status: "concluido" })
        .eq("id", eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
      toast({ title: "Evento marcado como concluído!" });
    },
  });

  // Move event mutation (for drag & drop)
  const moveEventMutation = useMutation({
    mutationFn: async ({ eventId, newDate }: { eventId: string; newDate: Date }) => {
      const event = events?.find((e) => e.id === eventId);
      if (!event) throw new Error("Evento não encontrado");

      const oldStart = parseISO(event.start_date);
      const newStart = new Date(newDate);
      newStart.setHours(getHours(oldStart), getMinutes(oldStart), 0, 0);

      let newEnd = null;
      if (event.end_date) {
        const oldEnd = parseISO(event.end_date);
        const daysDiff = getDate(newDate) - getDate(oldStart);
        newEnd = new Date(oldEnd);
        newEnd.setDate(newEnd.getDate() + daysDiff);
      }

      const { error } = await supabase
        .from("calendar_events")
        .update({
          start_date: newStart.toISOString(),
          end_date: newEnd ? newEnd.toISOString() : null,
        })
        .eq("id", eventId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
      toast({ title: "Evento reagendado!" });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao mover evento",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Handle drag events
  const handleDragStart = (event: DragStartEvent) => {
    const draggedEvent = event.active.data.current?.event as CalendarEvent;
    setActiveEvent(draggedEvent);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveEvent(null);

    const { active, over } = event;
    if (!over) return;

    const eventId = active.id as string;
    const targetDayStr = over.id as string;

    // Parse target day
    const targetDay = parseISO(targetDayStr);
    const draggedEvent = events?.find((e) => e.id === eventId);

    if (!draggedEvent) return;

    // Check if actually moved to a different day
    const originalDay = parseISO(draggedEvent.start_date);
    if (isSameDay(originalDay, targetDay)) return;

    moveEventMutation.mutate({ eventId, newDate: targetDay });
  };

  // Filter events
  const filteredEvents = useMemo(() => {
    if (!events) return [];
    return events.filter((event) => {
      const matchesSearch =
        event.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        event.description?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = filterType === "all" || event.event_type === filterType;
      const matchesSubject = filterSubject === "all" || (event.subject || "").toLowerCase() === filterSubject.toLowerCase();
      const matchesPriority = filterPriority === "all" || event.priority === filterPriority;
      const matchesStatus = filterStatus === "all" || event.status === filterStatus;
      return matchesSearch && matchesType && matchesSubject && matchesPriority && matchesStatus;
    });
  }, [events, searchTerm, filterType, filterSubject, filterPriority, filterStatus]);

  // Get unique subjects from events
  const uniqueSubjects = useMemo(() => {
    if (!events) return SUBJECTS.map(s => s.label);
    const eventSubjects = events.map(e => e.subject || "Geral");
    const allSubjects = [...SUBJECTS.map(s => s.label), ...eventSubjects];
    return [...new Set(allSubjects)].sort();
  }, [events]);

  const getSubjectLabel = (subject: string) => {
    return subject || "Geral";
  };

  // Get events for a specific day
  const getEventsForDay = (date: Date) => {
    return filteredEvents.filter((event) => isSameDay(parseISO(event.start_date), date));
  };

  // Get events for selected date (list view)
  const selectedDateEvents = selectedDate ? getEventsForDay(selectedDate) : [];

  // Calendar days
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calendarStart = startOfWeek(monthStart, { locale: ptBR });
  const calendarEnd = endOfWeek(monthEnd, { locale: ptBR });
  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  const handlePrevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const handleNextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const handleToday = () => {
    setCurrentMonth(new Date());
    setSelectedDate(new Date());
  };

  const handleNewEvent = () => {
    setEditingEvent(null);
    setEventDialogOpen(true);
  };

  const handleEditEvent = (event: CalendarEvent) => {
    setEditingEvent(event);
    setEventDialogOpen(true);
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

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "alta":
        return <Badge variant="destructive" className="text-xs">Alta</Badge>;
      case "media":
        return <Badge variant="default" className="text-xs">Média</Badge>;
      case "baixa":
        return <Badge variant="secondary" className="text-xs">Baixa</Badge>;
      default:
        return null;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "concluido":
        return <Badge variant="outline" className="text-xs bg-green-100 text-green-800">Concluído</Badge>;
      case "pendente":
        return <Badge variant="outline" className="text-xs">Pendente</Badge>;
      case "em_andamento":
        return <Badge variant="outline" className="text-xs bg-blue-100 text-blue-800">Em Andamento</Badge>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <CalendarIcon className="h-6 w-6" />
            Agenda
          </h1>
          <p className="text-muted-foreground">
            Gerencie seus eventos, tarefas e compromissos
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={notificationsEnabled ? "default" : "outline"}
            size="sm"
            onClick={requestNotificationPermission}
            title={notificationsEnabled ? "Notificações ativadas" : "Ativar notificações"}
          >
            {notificationsEnabled ? (
              <>
                <Bell className="h-4 w-4 mr-2" />
                Notificações On
              </>
            ) : (
              <>
                <BellOff className="h-4 w-4 mr-2" />
                Ativar Notificações
              </>
            )}
          </Button>
          <Button onClick={handleNewEvent}>
            <Plus className="h-4 w-4 mr-2" />
            Novo Evento
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar eventos..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos tipos</SelectItem>
                  <SelectItem value="tarefa">Tarefa</SelectItem>
                  <SelectItem value="reuniao">Reunião</SelectItem>
                  <SelectItem value="prazo">Prazo</SelectItem>
                  <SelectItem value="lembrete">Lembrete</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filterSubject} onValueChange={setFilterSubject}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Assunto" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos assuntos</SelectItem>
                  {uniqueSubjects.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filterPriority} onValueChange={setFilterPriority}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Prioridade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Prioridades</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="media">Média</SelectItem>
                  <SelectItem value="baixa">Baixa</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos status</SelectItem>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="em_andamento">Em Andamento</SelectItem>
                  <SelectItem value="concluido">Concluído</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex border rounded-lg">
                <Button
                  variant={viewMode === "calendar" ? "default" : "ghost"}
                  size="icon"
                  onClick={() => setViewMode("calendar")}
                >
                  <Grid3X3 className="h-4 w-4" />
                </Button>
                <Button
                  variant={viewMode === "list" ? "default" : "ghost"}
                  size="icon"
                  onClick={() => setViewMode("list")}
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6">
        {/* Calendar View - Full Width */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">
                {format(currentMonth, "MMMM yyyy", { locale: ptBR })}
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleToday}>
                  Hoje
                </Button>
                <Button variant="ghost" size="icon" onClick={handlePrevMonth}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={handleNextMonth}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {viewMode === "calendar" ? (
              <DndContext
                sensors={sensors}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
              >
                <div className="border rounded-lg overflow-hidden">
                  {/* Week days header */}
                  <div className="grid grid-cols-7 bg-muted">
                    {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => (
                      <div
                        key={day}
                        className="p-2 text-center text-sm font-medium text-muted-foreground border-b"
                      >
                        {day}
                      </div>
                    ))}
                  </div>

                  {/* Calendar grid */}
                  <div className="grid grid-cols-7">
                    {calendarDays.map((day, idx) => {
                      const dayEvents = getEventsForDay(day);
                      const isSelected = selectedDate && isSameDay(day, selectedDate);
                      const isCurrentMonthDay = isSameMonth(day, currentMonth);
                      const isTodayDate = isToday(day);

                      return (
                        <DroppableDay
                          key={idx}
                          day={day}
                          isSelected={!!isSelected}
                          isCurrentMonth={isCurrentMonthDay}
                          isTodayDate={isTodayDate}
                          events={dayEvents}
                          onSelect={() => {
                            setSelectedDate(day);
                            setDaySheetOpen(true);
                          }}
                          onEditEvent={handleEditEvent}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Drag Overlay */}
                <DragOverlay>
                  {activeEvent ? (
                    <div
                      className="text-xs p-1 rounded truncate cursor-grabbing shadow-lg flex items-center gap-1"
                      style={{
                        backgroundColor: `${activeEvent.color}40`,
                        borderLeft: `3px solid ${activeEvent.color}`,
                        width: "150px",
                      }}
                    >
                      <GripVertical className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                      <span className="truncate">{activeEvent.title}</span>
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            ) : (
              /* List View */
              <div className="space-y-2">
                {isLoading ? (
                  <p className="text-center text-muted-foreground py-8">Carregando...</p>
                ) : filteredEvents.length > 0 ? (
                  filteredEvents.map((event) => (
                    <div
                      key={event.id}
                      className={`p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors ${
                        event.status === "concluido" ? "opacity-60" : ""
                      }`}
                      style={{ borderLeftColor: event.color, borderLeftWidth: 4 }}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className={`font-medium ${event.status === "concluido" ? "line-through" : ""}`}>
                              {event.title}
                            </h3>
                            {getPriorityBadge(event.priority)}
                            {getStatusBadge(event.status)}
                          </div>
                          <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground flex-wrap">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {format(parseISO(event.start_date), "dd/MM/yy HH:mm", { locale: ptBR })}
                            </span>
                            <span>•</span>
                            <span>{getEventTypeLabel(event.event_type)}</span>
                            <span>•</span>
                            <Badge variant="outline" className="text-xs">{getSubjectLabel(event.subject || "geral")}</Badge>
                            {event.companies && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <Building2 className="h-3 w-3" />
                                  {event.companies.razao_social}
                                </span>
                              </>
                            )}
                            {event.profiles && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <User className="h-3 w-3" />
                                  {event.profiles.full_name || event.profiles.email}
                                </span>
                              </>
                            )}
                          </div>
                          {event.description && (
                            <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                              {event.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {event.status !== "concluido" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => completeMutation.mutate(event.id)}
                              title="Marcar como concluído"
                            >
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditEvent(event)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingEvent(event)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhum evento encontrado
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

      </div>

      {/* Selected Day Events Sheet */}
      <Sheet open={daySheetOpen} onOpenChange={setDaySheetOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5" />
              {selectedDate
                ? format(selectedDate, "dd 'de' MMMM, yyyy", { locale: ptBR })
                : "Selecione um dia"}
            </SheetTitle>
            <SheetDescription>
              {selectedDateEvents.length > 0
                ? `${selectedDateEvents.length} evento${selectedDateEvents.length > 1 ? 's' : ''} neste dia`
                : "Nenhum evento agendado"}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6">
            {selectedDateEvents.length > 0 ? (
              <div className="space-y-3">
                {selectedDateEvents.map((event) => (
                  <div
                    key={event.id}
                    className={`p-3 rounded-lg border bg-card ${
                      event.status === "concluido" ? "opacity-60" : ""
                    }`}
                    style={{ borderLeftColor: event.color, borderLeftWidth: 4 }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium ${event.status === "concluido" ? "line-through" : ""}`}>
                          {event.title}
                        </p>
                        {event.description && (
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                            {event.description}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {event.all_day
                            ? "Dia todo"
                            : format(parseISO(event.start_date), "HH:mm", { locale: ptBR })}
                        </div>
                        {event.companies && (
                          <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                            <Building2 className="h-3 w-3" />
                            {event.companies.razao_social}
                          </div>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          {getPriorityBadge(event.priority)}
                          {getStatusBadge(event.status)}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        {event.status !== "concluido" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => completeMutation.mutate(event.id)}
                            title="Marcar como concluído"
                          >
                            <CheckCircle2 className="h-4 w-4 text-green-600" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setDaySheetOpen(false);
                            handleEditEvent(event);
                          }}
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setDaySheetOpen(false);
                            setDeletingEvent(event);
                          }}
                          title="Excluir"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <CalendarIcon className="h-12 w-12 mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">Nenhum evento neste dia</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setDaySheetOpen(false);
                    handleNewEvent();
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Criar Evento
                </Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Event Form Dialog */}
      <EventFormDialog
        open={eventDialogOpen}
        onOpenChange={setEventDialogOpen}
        event={editingEvent}
        selectedDate={selectedDate}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingEvent} onOpenChange={(open) => !open && setDeletingEvent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Evento</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o evento "{deletingEvent?.title}"?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingEvent && deleteMutation.mutate(deletingEvent.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Agenda;
