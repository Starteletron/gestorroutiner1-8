import { Loader2 } from "lucide-react";

export const Empty = ({ text }: { text: string }) => <p className="py-10 text-center text-sm text-muted-foreground">{text}</p>;
export const Loading = () => <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
export const LoadError = ({ error }: { error: unknown }) => (
  <p className="py-10 text-center text-sm text-destructive">Não foi possível carregar: {(error as Error)?.message}</p>
);

export interface WhatsAppTemplate {
  id: string; tenant_id: string | null; company_id: string | null; name: string; category: string; content: string;
  variables: unknown; is_default: boolean;
}
export const TEMPLATES_KEY = ["whatsapp-templates"];
