import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  ArrowLeft, 
  Plus, 
  Trash2, 
  Save, 
  ChevronRight,
  ShieldCheck,
  Percent,
  Calculator
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

const ConfiguracaoViabilidade = () => {
  const navigate = useNavigate();

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-8 space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center gap-4">
        <Button 
          variant="ghost" 
          size="icon" 
          className="rounded-full hover:bg-gray-100" 
          onClick={() => navigate("/app/viabilidade")}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Configurações de Viabilidade</h1>
          <p className="text-xs text-muted-foreground font-light">
            Gerencie regimes tributários, impostos e regras de cálculo do sistema.
          </p>
        </div>
      </div>

      <Tabs defaultValue="regimes" className="space-y-6">
        <ReorderableTabsList groupKey="ConfiguracaoViabilidade" className="bg-muted/50 p-1">
          <TabsTrigger value="regimes" className="gap-2 text-xs uppercase tracking-widest font-bold">
            <ShieldCheck className="h-4 w-4" />
            Regimes Tributários
          </TabsTrigger>
          <TabsTrigger value="impostos" className="gap-2 text-xs uppercase tracking-widest font-bold">
            <Percent className="h-4 w-4" />
            Impostos & Alíquotas
          </TabsTrigger>
          <TabsTrigger value="formulas" className="gap-2 text-xs uppercase tracking-widest font-bold">
            <Calculator className="h-4 w-4" />
            Fórmulas de Cálculo
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="regimes" className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Regimes Disponíveis</h3>
            <Button size="sm" className="gap-2">
              <Plus className="h-4 w-4" />
              Novo Regime
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {["Simples Nacional", "Lucro Presumido", "Lucro Real", "MEI"].map(regime => (
              <div key={regime} className="p-6 bg-card border border-border/40 rounded-xl space-y-4 shadow-sm">
                <div className="flex justify-between items-start">
                  <h4 className="font-bold">{regime}</h4>
                  <Badge variant="secondary">Ativo</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">Configurações padrão para o regime {regime}.</p>
                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="ghost" size="icon" className="h-8 w-8"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  <Button variant="outline" size="sm">Editar</Button>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="impostos" className="space-y-6">
          <p className="text-sm text-muted-foreground italic">Em desenvolvimento...</p>
        </TabsContent>

        <TabsContent value="formulas" className="space-y-6">
          <p className="text-sm text-muted-foreground italic">Em desenvolvimento...</p>
        </TabsContent>
      </Tabs>
    </div>
  );
};

const Badge = ({ children, variant = "default" }: any) => (
  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${variant === 'default' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
    {children}
  </span>
);

export default ConfiguracaoViabilidade;