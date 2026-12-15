import { useToast } from "@/hooks/use-toast";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";

export function Toaster() {
  const { toasts, dismiss } = useToast();

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, variant, ...props }) {
        // Erros permanecem na tela até o usuário clicar em OK.
        const persistent = variant === "destructive";
        return (
          <Toast key={id} variant={variant} duration={persistent ? Infinity : 5000} {...props}>
            <div className="grid gap-1 max-h-[50vh] overflow-y-auto pr-2">
              {title && <ToastTitle className="whitespace-pre-wrap break-words">{title}</ToastTitle>}
              {description && (
                <ToastDescription className="whitespace-pre-wrap break-words">{description}</ToastDescription>
              )}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {action}
              {persistent ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    dismiss(id);
                  }}
                >
                  OK
                </Button>
              ) : (
                <ToastClose />
              )}
            </div>
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
