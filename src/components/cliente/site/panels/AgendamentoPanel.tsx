import { GenericSitePanel } from "./GenericSitePanel";

const AgendamentoPanel = () => (
  <GenericSitePanel
    submoduleKey="site_agendamento"
    pathPrefix="/site/agendamento/"
    title="Agendamento Online"
    description="Configure serviços, profissionais e horários para receber agendamentos."
    customFields={[
      { key: "servicos", label: "Serviços oferecidos (um por linha)", type: "textarea", placeholder: "Corte de Cabelo — 30min — R$ 50\nBarba — 20min — R$ 30" },
      { key: "profissionais", label: "Profissionais (um por linha)", type: "textarea", placeholder: "Ana\nCarlos" },
      { key: "horario_semana", label: "Horário de atendimento (seg-sex)", placeholder: "09:00 - 18:00" },
      { key: "horario_sabado", label: "Horário sábado", placeholder: "09:00 - 13:00" },
      { key: "horario_domingo", label: "Horário domingo", placeholder: "Fechado" },
      { key: "duracao_slot_min", label: "Duração do slot (min)", type: "number", placeholder: "30" },
      { key: "antecedencia_min_horas", label: "Antecedência mínima (h)", type: "number", placeholder: "2" },
      { key: "politica_cancelamento", label: "Política de cancelamento", type: "textarea" },
    ]}
  />
);

export default AgendamentoPanel;
