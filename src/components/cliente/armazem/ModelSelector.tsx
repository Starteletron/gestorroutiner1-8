import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Check, ChevronsUpDown, Package } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModelSelectorProps {
  companyId: string;
  value: string; // model_id
  onChange: (modelId: string, modelName: string) => void;
  placeholder?: string;
  className?: string;
}

export function ModelSelector({ companyId, value, onChange, placeholder = "Vincular a um modelo...", className }: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { isDark } = useClientThemeClasses();

  const { data: models = [], isLoading } = useQuery({
    queryKey: ["product-models-selector", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("product_models" as any)
        .select("id, name, category")
        .eq("company_id", companyId)
        .order("name");
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!companyId,
  });

  const selectedModel = (models as any[]).find((m: any) => m.id === value);
  const displayLabel = selectedModel ? selectedModel.name : placeholder;

  const filteredModels = models.filter((m: any) => 
    m.name.toLowerCase().includes(search.toLowerCase()) || 
    (m.category || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between font-normal text-xs h-9",
            isDark && "bg-[#111111] border-white/10 text-white hover:bg-white/5",
            !value && "text-muted-foreground",
            className
          )}
        >
          <span className="truncate flex items-center gap-2">
            <Package className="h-3.5 w-3.5 opacity-50" />
            {displayLabel}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("w-[300px] p-0", isDark && "bg-[#161b22] border-white/10")} align="start">
        <Command className={isDark ? "bg-[#161b22]" : ""}>
          <CommandInput 
            placeholder="Buscar modelo..." 
            value={search} 
            onValueChange={setSearch}
            className={cn(isDark && "text-white border-white/10")}
          />
          <CommandList className={cn("max-h-60", isDark && "text-white")}>
            <CommandEmpty className={isDark ? "text-white/60" : ""}>
              {isLoading ? "Carregando..." : "Nenhum modelo encontrado."}
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="__none__"
                onSelect={() => {
                  onChange("", "");
                  setOpen(false);
                  setSearch("");
                }}
                className={isDark ? "text-white data-[selected='true']:bg-white/10 cursor-pointer" : "cursor-pointer"}
              >
                <Check className={cn("mr-2 h-4 w-4", !value ? "opacity-100" : "opacity-0")} />
                Nenhum (Remover vínculo)
              </CommandItem>
              {filteredModels.map((m: any) => (
                <CommandItem
                  key={m.id}
                  value={m.id}
                  onSelect={() => {
                    onChange(m.id, m.name);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={isDark ? "text-white data-[selected='true']:bg-white/10 cursor-pointer" : "cursor-pointer"}
                >
                  <Check className={cn("mr-2 h-4 w-4", value === m.id ? "opacity-100" : "opacity-0")} />
                  <div className="flex flex-col">
                    <span>{m.name}</span>
                    {m.category && <span className="text-[10px] opacity-50">{m.category}</span>}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
