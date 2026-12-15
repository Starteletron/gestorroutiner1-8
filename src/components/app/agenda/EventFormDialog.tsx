import { useState, useEffect, useMemo } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { format, addMonths } from "date-fns";

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: string;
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
}

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: CalendarEvent | null;
  selectedDate?: Date;
}

const EVENT_COLORS = [
  { value: "#3b82f6", label: "Azul" },
  { value: "#10b981", label: "Verde" },
  { value: "#f59e0b", label: "Amarelo" },
  { value: "#ef4444", label: "Vermelho" },
  { value: "#8b5cf6", label: "Roxo" },
  { value: "#ec4899", label: "Rosa" },
  { value: "#6b7280", label: "Cinza" },
];

const EventFormDialog = ({ open, onOpenChange, event, selectedDate }: EventFormDialogProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState("tarefa");
  const [subject, setSubject] = useState("Geral");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("10:00");
  const [allDay, setAllDay] = useState(false);
  const [priority, setPriority] = useState("media");
  const [color, setColor] = useState("#3b82f6");
  const [companyId, setCompanyId] = useState<string>("");
  const [assignedTo, setAssignedTo] = useState<string>("");
  const [reminderMinutes, setReminderMinutes] = useState("30");
  const [recurrence, setRecurrence] = useState("none");
  const [recurrenceMonths, setRecurrenceMonths] = useState("12");

  const DEFAULT_TITLES = [
    "Novo cliente",
    "Reunião com cliente",
    "Reunião interna",
    "Entrega de documentos",
    "Prazo fiscal",
    "Prazo contábil",
    "Cobrança",
    "Ligar para cliente",
    "Enviar proposta",
    "Abertura de empresa",
    "Baixa de empresa",
    "Alteração contratual",
    "Certidão negativa",
    "Folha de pagamento",
    "Férias funcionário",
    "Rescisão",
    "FGTS Digital",
    "DCTF",
    "EFD Contribuições",
  ];

  const DEFAULT_SUBJECTS = [
    "Geral",
    "Fiscal",
    "Contábil",
    "Departamento Pessoal",
    "Financeiro",
    "Processual",
    "Reunião Interna",
    "Reunião com Cliente",
    "Prazo Legal",
    "Entrega",
    "Cobrança",
    "Administrativo",
  ];

  // Fetch custom options from database
  const { data: customOptions, refetch: refetchOptions } = useQuery({
    queryKey: ["agenda-custom-options"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agenda_custom_options")
        .select("*")
        .order("valor");
      if (error) throw error;
      return data;
    },
  });

  const customTitles = useMemo(() => 
    customOptions?.filter(o => o.tipo === "titulo").map(o => o.valor) || [],
    [customOptions]
  );

  const customSubjects = useMemo(() => 
    customOptions?.filter(o => o.tipo === "assunto").map(o => o.valor) || [],
    [customOptions]
  );

  const allTitles = useMemo(() => {
    const combined = [...DEFAULT_TITLES, ...customTitles];
    return [...new Set(combined)].sort();
  }, [customTitles]);

  const allSubjects = useMemo(() => {
    const combined = [...DEFAULT_SUBJECTS, ...customSubjects];
    return [...new Set(combined)].sort();
  }, [customSubjects]);

  const saveCustomOption = async (tipo: "titulo" | "assunto", valor: string) => {
    if (!valor.trim()) return;
    
    const allOptions = tipo === "titulo" ? allTitles : allSubjects;
    if (allOptions.includes(valor)) {
      toast({ title: "Opção já existe", variant: "destructive" });
      return;
    }

    try {
      const { error } = await supabase
        .from("agenda_custom_options")
        .insert({ tipo, valor: valor.trim(), created_by: user?.id });
      
      if (error) throw error;
      
      toast({ title: `${tipo === "titulo" ? "Título" : "Assunto"} salvo!` });
      refetchOptions();
    } catch (error: any) {
      toast({ 
        title: "Erro ao salvar", 
        description: error.message, 
        variant: "destructive" 
      });
    }
  };

  // Fetch companies for selection
  const { data: companies } = useQuery({
    queryKey: ["companies-for-agenda"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data;
    },
  });

  // Fetch internal users for assignment
  const { data: internalUsers } = useQuery({
    queryKey: ["internal-users-for-agenda"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, tenant_id")
        .eq("user_type", "internal")
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  // Fetch the tenant admin id - used as default assignee when none provided
  const { data: adminUserId } = useQuery({
    queryKey: ["tenant-admin-id"],
    queryFn: async () => {
      const { data: roleRows } = await supabase
        .from("user_roles")
        .select("user_id")
        .in("role", ["socio_admin", "super_admin"]);
      const ids = (roleRows || []).map((r: any) => r.user_id);
      if (!ids.length) return null;
      const { data } = await supabase
        .from("profiles")
        .select("id")
        .in("id", ids)
        .eq("user_type", "internal")
        .limit(1)
        .maybeSingle();
      return data?.id || null;
    },
  });

  useEffect(() => {
    if (event) {
      setTitle(event.title);
      setDescription(event.description || "");
      setEventType(event.event_type);
      setSubject((event as any).subject || "Geral");
      setAllDay(event.all_day);
      setPriority(event.priority);
      setColor(event.color);
      setCompanyId(event.company_id || "");
      setAssignedTo(event.assigned_to || "");
      setReminderMinutes(String(event.reminder_minutes));
      setRecurrence((event as any).recurrence || "none");

      const start = new Date(event.start_date);
      setStartDate(format(start, "yyyy-MM-dd"));
      setStartTime(format(start, "HH:mm"));

      if (event.end_date) {
        const end = new Date(event.end_date);
        setEndDate(format(end, "yyyy-MM-dd"));
        setEndTime(format(end, "HH:mm"));
      }
    } else {
      // Reset form
      setTitle("");
      setDescription("");
      setEventType("tarefa");
      setSubject("Geral");
      setAllDay(false);
      setPriority("media");
      setColor("#3b82f6");
      setCompanyId("");
      setAssignedTo("");
      setReminderMinutes("30");
      setRecurrence("none");
      setRecurrenceMonths("12");

      const dateToUse = selectedDate || new Date();
      setStartDate(format(dateToUse, "yyyy-MM-dd"));
      setStartTime("09:00");
      setEndDate(format(dateToUse, "yyyy-MM-dd"));
      setEndTime("10:00");
    }
  }, [event, selectedDate, open]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Usuário não autenticado");

      const startDateTime = allDay
        ? `${startDate}T00:00:00`
        : `${startDate}T${startTime}:00`;
      
      const endDateTime = endDate
        ? allDay
          ? `${endDate}T23:59:59`
          : `${endDate}T${endTime}:00`
        : null;

      // Resolve assignment: "all" → fan out to every internal user.
      // Empty → default to admin. Specific id → that user.
      const isAll = assignedTo === "all";
      const targetUserIds: (string | null)[] = isAll
        ? (internalUsers || []).map((u: any) => u.id)
        : [assignedTo || adminUserId || null];

      const basePayload = {
        title,
        description: description || null,
        event_type: eventType,
        subject,
        all_day: allDay,
        priority,
        color,
        company_id: companyId || null,
        reminder_minutes: parseInt(reminderMinutes),
        recurrence: recurrence !== "none" ? recurrence : null,
        created_by: user.id,
      };

      if (event?.id) {
        // Update existing event (single assignee only on edit)
        const { error } = await supabase
          .from("calendar_events")
          .update({
            ...basePayload,
            assigned_to: targetUserIds[0],
            start_date: startDateTime,
            end_date: endDateTime,
          })
          .eq("id", event.id);
        if (error) throw error;
      } else {
        const buildOccurrences = (assignee: string | null) => {
          if (recurrence === "mensal") {
            const monthsToCreate = parseInt(recurrenceMonths) || 12;
            const rows: any[] = [];
            for (let i = 0; i < monthsToCreate; i++) {
              const ns = addMonths(new Date(startDateTime), i);
              const ne = endDateTime ? addMonths(new Date(endDateTime), i) : null;
              rows.push({
                ...basePayload,
                assigned_to: assignee,
                start_date: ns.toISOString(),
                end_date: ne ? ne.toISOString() : null,
              });
            }
            return rows;
          }
          return [{
            ...basePayload,
            assigned_to: assignee,
            start_date: startDateTime,
            end_date: endDateTime,
          }];
        };

        const allRows = targetUserIds.flatMap((uid) => buildOccurrences(uid));
        const { error } = await supabase.from("calendar_events").insert(allRows);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      queryClient.invalidateQueries({ queryKey: ["agenda-alert-events"] });
      const message = recurrence === "mensal" && !event 
        ? `${recurrenceMonths} eventos criados!` 
        : event ? "Evento atualizado!" : "Evento criado!";
      toast({ title: message });
      onOpenChange(false);
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao salvar",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ title: "Título é obrigatório", variant: "destructive" });
      return;
    }
    saveMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{event ? "Editar Evento" : "Novo Evento"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Título *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className="w-full justify-between font-normal"
                >
                  {title || "Selecione ou digite um título"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[400px] p-0" align="start">
                <div className="p-2 border-b flex gap-2">
                  <Input
                    placeholder="Digite um título personalizado..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="flex-1"
                  />
                  {title && !allTitles.includes(title) && (
                    <Button 
                      type="button" 
                      size="sm" 
                      variant="secondary"
                      onClick={() => saveCustomOption("titulo", title)}
                    >
                      Salvar
                    </Button>
                  )}
                </div>
                <div className="max-h-[200px] overflow-y-auto p-1">
                  {allTitles.map((t) => (
                    <div
                      key={t}
                      onClick={() => setTitle(t)}
                      className={cn(
                        "flex items-center gap-2 px-2 py-1.5 text-sm rounded cursor-pointer hover:bg-accent",
                        title === t && "bg-accent"
                      )}
                    >
                      <Check
                        className={cn(
                          "h-4 w-4",
                          title === t ? "opacity-100" : "opacity-0"
                        )}
                      />
                      {t}
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Assunto *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className="w-full justify-between font-normal"
                >
                  {subject || "Selecione ou digite um assunto"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[400px] p-0" align="start">
                <div className="p-2 border-b flex gap-2">
                  <Input
                    placeholder="Digite um assunto personalizado..."
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="flex-1"
                  />
                  {subject && !allSubjects.includes(subject) && (
                    <Button 
                      type="button" 
                      size="sm" 
                      variant="secondary"
                      onClick={() => saveCustomOption("assunto", subject)}
                    >
                      Salvar
                    </Button>
                  )}
                </div>
                <div className="max-h-[200px] overflow-y-auto p-1">
                  {allSubjects.map((s) => (
                    <div
                      key={s}
                      onClick={() => setSubject(s)}
                      className={cn(
                        "flex items-center gap-2 px-2 py-1.5 text-sm rounded cursor-pointer hover:bg-accent",
                        subject === s && "bg-accent"
                      )}
                    >
                      <Check
                        className={cn(
                          "h-4 w-4",
                          subject === s ? "opacity-100" : "opacity-0"
                        )}
                      />
                      {s}
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select value={eventType} onValueChange={setEventType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="tarefa">Tarefa</SelectItem>
                  <SelectItem value="reuniao">Reunião</SelectItem>
                  <SelectItem value="prazo">Prazo</SelectItem>
                  <SelectItem value="lembrete">Lembrete</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Prioridade</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">Baixa</SelectItem>
                  <SelectItem value="media">Média</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Switch checked={allDay} onCheckedChange={setAllDay} />
            <Label>Dia inteiro</Label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Data Início *</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            {!allDay && (
              <div className="space-y-2">
                <Label>Hora Início</Label>
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Data Fim</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            {!allDay && (
              <div className="space-y-2">
                <Label>Hora Fim</Label>
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Cor</Label>
            <div className="flex gap-2">
              {EVENT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${
                    color === c.value ? "border-foreground scale-110" : "border-transparent"
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Empresa (opcional)</Label>
            <Select value={companyId || "none"} onValueChange={(v) => setCompanyId(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione uma empresa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhuma</SelectItem>
                {companies?.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.razao_social}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Atribuir a (opcional)</Label>
            <Select value={assignedTo || "none"} onValueChange={(v) => setAssignedTo(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um responsável" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Ninguém (atribuir ao admin)</SelectItem>
                <SelectItem value="all">👥 Todos os usuários internos</SelectItem>
                {internalUsers?.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.full_name || u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Lembrete</Label>
            <Select value={reminderMinutes} onValueChange={setReminderMinutes}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Sem lembrete</SelectItem>
                <SelectItem value="5">5 minutos antes</SelectItem>
                <SelectItem value="15">15 minutos antes</SelectItem>
                <SelectItem value="30">30 minutos antes</SelectItem>
                <SelectItem value="60">1 hora antes</SelectItem>
                <SelectItem value="1440">1 dia antes</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Recurrence Section - only for new events */}
          {!event && (
            <div className="space-y-3 p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2">
                <Switch 
                  checked={recurrence === "mensal"} 
                  onCheckedChange={(checked) => setRecurrence(checked ? "mensal" : "none")} 
                />
                <Label>Repetir mensalmente</Label>
              </div>
              
              {recurrence === "mensal" && (
                <div className="space-y-2">
                  <Label className="text-sm text-muted-foreground">
                    Criar evento para quantos meses?
                  </Label>
                  <Select value={recurrenceMonths} onValueChange={setRecurrenceMonths}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 meses</SelectItem>
                      <SelectItem value="6">6 meses</SelectItem>
                      <SelectItem value="12">12 meses (1 ano)</SelectItem>
                      <SelectItem value="24">24 meses (2 anos)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Será criado um evento para cada mês, mantendo o mesmo dia.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>Descrição</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes do evento..."
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EventFormDialog;
