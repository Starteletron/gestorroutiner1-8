import { MessageCircle } from "lucide-react";

const WhatsAppButton = () => {
  return (
    <a
      href="https://wa.me/5585999999999?text=Olá! Gostaria de saber mais sobre os serviços da ContaFlow."
      target="_blank"
      rel="noopener noreferrer"
      className="whatsapp-button group"
      aria-label="Contato via WhatsApp"
    >
      <MessageCircle className="h-6 w-6 transition-transform group-hover:scale-110" />
    </a>
  );
};

export default WhatsAppButton;
