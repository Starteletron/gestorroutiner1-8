import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClient } from "@/contexts/ClientContext";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users, ChevronDown, Search, User, Briefcase, Phone, Mail, MapPin, Calendar, DollarSign, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface Employee {
  id: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  cargo: string | null;
  departamento: string | null;
  status: string | null;
  email: string | null;
  telefone: string | null;
  data_admissao: string;
  data_demissao: string | null;
  salario_base: number | null;
  tipo_contrato: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_cep: string | null;
}

interface SidebarEmployeesListProps {
  isDark: boolean;
  sidebarCollapsed: boolean;
}

export function SidebarEmployeesList({ isDark, sidebarCollapsed }: SidebarEmployeesListProps) {
  const { user, roles } = useAuth();
  const { selectedCompany, memberModules } = useClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = usePersistentFilter("SidebarEmployeesList:search", "");
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  // Check if user can access employee data (RH or Financeiro)
  const { data: isRH = false } = useQuery({
    queryKey: ["is-rh-member", user?.id, selectedCompany?.id],
    queryFn: async () => {
      if (!user?.id || !selectedCompany?.id) return false;

      // Check funcao or role_cliente in company_members
      const { data } = await supabase
        .from("company_members")
        .select("funcao, role_cliente")
        .eq("user_id", user.id)
        .eq("company_id", selectedCompany.id)
        .eq("status", "ativo")
        .maybeSingle();

      return data?.funcao === "rh" || data?.funcao === "financeiro" || data?.role_cliente === "cliente_rh";
    },
    enabled: !!user?.id && !!selectedCompany?.id,
  });

  // Allow RH/Financeiro, admin (memberModules === null), or users with employee modules
  const RH_MODULES = ["rh", "rh_lista", "rh_dashboard", "rh_salarios", "rh_folha_recibos", "rh_metas", "rh_adiantamentos", "rh_contratos", "rh_rescisao", "funcionarios"];
  const hasAccess =
    isRH ||
    roles.includes("cliente_rh") ||
    roles.includes("cliente_admin") ||
    memberModules === null ||
    (memberModules?.some((m) => RH_MODULES.includes(m)) ?? false);

  // Fetch employees
  const { data: employees = [] } = useQuery({
    queryKey: ["sidebar-employees", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cpf, rg, cargo, departamento, status, email, telefone, data_admissao, data_demissao, salario_base, tipo_contrato, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep")
        .eq("company_id", selectedCompany.id)
        .order("nome");
      if (error) return [];
      return data as Employee[];
    },
    enabled: !!selectedCompany?.id && hasAccess,
  });

  if (!hasAccess) return null;

  const activeCount = employees.filter(e => e.status === "ativo").length;
  const filtered = employees.filter(e =>
    e.nome.toLowerCase().includes(search.toLowerCase())
  );

  const sidebarItemInactive = isDark
    ? "text-slate-400 hover:bg-white/5 hover:text-white"
    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900";

  // Collapsed sidebar: just show icon with tooltip
  if (sidebarCollapsed) {
    return (
      <div className="px-2 py-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => setOpen(!open)}
              className={cn(
                "flex items-center justify-center w-full rounded-lg px-2 py-3 transition-colors relative",
                sidebarItemInactive
              )}
            >
              <Users className="h-5 w-5" />
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1e3a5f] text-[10px] font-bold text-white px-1">
                {activeCount}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right"><p>RH ({activeCount})</p></TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <>
      <div className={cn("px-2 mt-2 border-t pt-2", isDark ? "border-white/10" : "border-slate-200")}>
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger className={cn(
            "flex items-center justify-between w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-colors",
            sidebarItemInactive
          )}>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              <span>RH</span>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">{activeCount}</Badge>
            </div>
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </CollapsibleTrigger>

          <CollapsibleContent className="mt-1">
            {/* Search */}
            <div className="px-2 mb-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Buscar..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>

            {/* Employee list */}
            <ScrollArea className="max-h-[240px]">
              <div className="space-y-0.5 px-1">
                {filtered.map(emp => (
                  <button
                    key={emp.id}
                    onClick={() => setSelectedEmployee(emp)}
                    className={cn(
                      "w-full flex items-center gap-2 px-3 py-2 rounded-md text-left text-xs transition-colors",
                      isDark ? "hover:bg-white/5" : "hover:bg-slate-100"
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <p className={cn("font-medium truncate", isDark ? "text-slate-200" : "text-slate-800")}>{emp.nome}</p>
                      {emp.departamento && (
                        <p className={cn("text-[10px] truncate", isDark ? "text-slate-500" : "text-slate-400")}>{emp.departamento}</p>
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[9px] px-1.5 py-0 h-4 shrink-0",
                        emp.status === "ativo"
                          ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
                          : "border-red-500/30 text-red-400 bg-red-500/10"
                      )}
                    >
                      {emp.status === "ativo" ? "Ativo" : "Inativo"}
                    </Badge>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <p className="text-center text-xs text-muted-foreground py-3">
                    {employees.length === 0 ? "Nenhum funcionário cadastrado" : "Nenhum encontrado"}
                  </p>
                )}
              </div>
            </ScrollArea>
          </CollapsibleContent>
        </Collapsible>
      </div>

      {/* Employee Detail Sheet */}
      <Sheet open={!!selectedEmployee} onOpenChange={o => !o && setSelectedEmployee(null)}>
        <SheetContent side="right" className="w-[380px] sm:max-w-[420px] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              {selectedEmployee?.nome}
            </SheetTitle>
          </SheetHeader>

          {selectedEmployee && (
            <div className="mt-6 space-y-5">
              {/* Personal */}
              <Section icon={User} title="Dados Pessoais">
                <Field label="CPF" value={selectedEmployee.cpf} />
                <Field label="RG" value={selectedEmployee.rg} />
                <Field label="Email" value={selectedEmployee.email} />
                <Field label="Telefone" value={selectedEmployee.telefone} />
              </Section>

              {/* Professional */}
              <Section icon={Briefcase} title="Dados Profissionais">
                <Field label="Cargo" value={selectedEmployee.cargo} />
                <Field label="Departamento" value={selectedEmployee.departamento} />
                <Field label="Tipo de Contrato" value={selectedEmployee.tipo_contrato} />
                <Field label="Status" value={selectedEmployee.status === "ativo" ? "Ativo" : "Inativo"} />
              </Section>

              {/* Dates */}
              <Section icon={Calendar} title="Datas">
                <Field label="Admissão" value={selectedEmployee.data_admissao ? format(new Date(selectedEmployee.data_admissao), "dd/MM/yyyy") : null} />
                <Field label="Demissão" value={selectedEmployee.data_demissao ? format(new Date(selectedEmployee.data_demissao), "dd/MM/yyyy") : null} />
              </Section>

              {/* Financial */}
              <Section icon={DollarSign} title="Financeiro">
                <Field label="Salário Base" value={selectedEmployee.salario_base ? `R$ ${Number(selectedEmployee.salario_base).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : null} />
              </Section>

              {/* Address */}
              {(selectedEmployee.endereco_rua || selectedEmployee.endereco_cidade) && (
                <Section icon={MapPin} title="Endereço">
                  <Field label="Rua" value={selectedEmployee.endereco_rua ? `${selectedEmployee.endereco_rua}${selectedEmployee.endereco_numero ? `, ${selectedEmployee.endereco_numero}` : ""}` : null} />
                  <Field label="Bairro" value={selectedEmployee.endereco_bairro} />
                  <Field label="Cidade" value={selectedEmployee.endereco_cidade ? `${selectedEmployee.endereco_cidade}${selectedEmployee.endereco_uf ? ` - ${selectedEmployee.endereco_uf}` : ""}` : null} />
                  <Field label="CEP" value={selectedEmployee.endereco_cep} />
                </Section>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof User; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <h4 className="text-sm font-semibold">{title}</h4>
      </div>
      <div className="space-y-1.5 pl-6">{children}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex items-baseline justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right max-w-[60%] truncate">{value}</span>
    </div>
  );
}
