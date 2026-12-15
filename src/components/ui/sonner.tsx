import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

// Avisos de erro/alerta ficam na tela até o usuário clicar em OK.
// Mensagens de sucesso/informação continuam fechando sozinhas.
type ToastFn = (message: unknown, data?: Record<string, unknown>) => string | number;

const makePersistent = (fn: ToastFn): ToastFn =>
  ((message: unknown, data?: Record<string, unknown>) =>
    fn(message, { duration: Infinity, ...(data ?? {}) })) as ToastFn;

const patched = toast as unknown as Record<string, ToastFn> & { __persistentPatched?: boolean };
if (!patched.__persistentPatched) {
  patched.error = makePersistent(patched.error);
  patched.warning = makePersistent(patched.warning);
  patched.__persistentPatched = true;
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="top-center"
      duration={4000}
      closeButton
      expand
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg group-[.toaster]:pointer-events-auto",
          description: "group-[.toast]:text-muted-foreground group-[.toast]:whitespace-pre-wrap group-[.toast]:break-words",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          closeButton: "sonner-ok-button",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
