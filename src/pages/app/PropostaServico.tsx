import { FileSignature } from "lucide-react";
import ServiceProposalGenerator from "@/components/app/propostas/ServiceProposalGenerator";

const PropostaServico = () => (
  <div className="space-y-6">
    <div className="flex items-center gap-3">
      <FileSignature className="h-8 w-8 text-accent" />
      <div>
        <h1 className="text-2xl font-bold">Gerador de Propostas de Serviço</h1>
        <p className="text-sm text-muted-foreground">
          Monte propostas para uso do sistema ou para serviços contábeis e exporte em PDF.
        </p>
      </div>
    </div>
    <ServiceProposalGenerator />
  </div>
);

export default PropostaServico;
