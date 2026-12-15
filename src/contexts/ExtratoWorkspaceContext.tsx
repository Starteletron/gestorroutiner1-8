import React, { createContext, useContext, useState, useCallback, useEffect } from "react";

const STORAGE_KEY = "extrato-workspaces-state";

export interface ExtratoWorkspaceState {
  id: string; // unique key: companyId-competencia
  companyId: string;
  companyName: string;
  competencia: string;
  competences: { id: string; ano_mes: string; status: string }[];
  selectedCompetenceId: string;
}

interface ExtratoWorkspaceContextType {
  workspaces: ExtratoWorkspaceState[];
  activeWorkspaceId: string | null;
  openWorkspace: (params: Omit<ExtratoWorkspaceState, "id">) => void;
  closeWorkspace: (id: string) => void;
  setActiveWorkspace: (id: string | null) => void;
  minimizeWorkspace: () => void;
  updateCompetenceId: (id: string, competenceId: string) => void;
  resetWorkspaceData: (id: string) => void;
}

const ExtratoWorkspaceContext = createContext<ExtratoWorkspaceContextType | null>(null);

function makeWorkspaceId(companyId: string, competencia: string) {
  return `${companyId}-${competencia}`;
}

function loadPersistedState(): ExtratoWorkspaceState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ExtratoWorkspaceState[];
    if (Array.isArray(parsed)) {
      return parsed.filter(w => w && w.companyId && w.competencia && w.id);
    }
    return [];
  } catch {
    return [];
  }
}

function persistState(workspaces: ExtratoWorkspaceState[]) {
  try {
    if (workspaces.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaces));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {}
}

export function ExtratoWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<ExtratoWorkspaceState[]>(() => loadPersistedState());
  // null means all minimized; string means that workspace is maximized
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);

  useEffect(() => {
    persistState(workspaces);
  }, [workspaces]);

  // Migrate old single-workspace format
  useEffect(() => {
    try {
      const oldRaw = localStorage.getItem("extrato-workspace-state");
      if (oldRaw) {
        const old = JSON.parse(oldRaw);
        if (old && old.companyId && old.competencia) {
          const id = makeWorkspaceId(old.companyId, old.competencia);
          setWorkspaces(prev => {
            if (prev.some(w => w.id === id)) return prev;
            return [...prev, { id, companyId: old.companyId, companyName: old.companyName, competencia: old.competencia, competences: old.competences || [], selectedCompetenceId: old.selectedCompetenceId || "" }];
          });
        }
        localStorage.removeItem("extrato-workspace-state");
      }
    } catch {}
  }, []);

  const openWorkspace = useCallback((params: Omit<ExtratoWorkspaceState, "id">) => {
    const id = makeWorkspaceId(params.companyId, params.competencia);
    setWorkspaces(prev => {
      const exists = prev.find(w => w.id === id);
      if (exists) return prev; // already open
      return [...prev, { ...params, id }];
    });
    setActiveWorkspaceId(id);
  }, []);

  const closeWorkspace = useCallback((id: string) => {
    setWorkspaces(prev => {
      const ws = prev.find(w => w.id === id);
      if (ws) {
        try { localStorage.removeItem(`extrato-workspace-data-${ws.companyId}-${ws.competencia}`); } catch {}
      }
      return prev.filter(w => w.id !== id);
    });
    setActiveWorkspaceId(prev => prev === id ? null : prev);
  }, []);

  const minimizeWorkspace = useCallback(() => {
    setActiveWorkspaceId(null);
  }, []);

  const updateCompetenceId = useCallback((id: string, competenceId: string) => {
    setWorkspaces(prev => prev.map(w => w.id === id ? { ...w, selectedCompetenceId: competenceId } : w));
  }, []);

  const resetWorkspaceData = useCallback((id: string) => {
    setWorkspaces(prev => {
      const ws = prev.find(w => w.id === id);
      if (ws) {
        try { localStorage.removeItem(`extrato-workspace-data-${ws.companyId}-${ws.competencia}`); } catch {}
      }
      return prev;
    });
  }, []);

  return (
    <ExtratoWorkspaceContext.Provider value={{ workspaces, activeWorkspaceId, openWorkspace, closeWorkspace, setActiveWorkspace: setActiveWorkspaceId, minimizeWorkspace, updateCompetenceId, resetWorkspaceData }}>
      {children}
    </ExtratoWorkspaceContext.Provider>
  );
}

export function useExtratoWorkspace() {
  const ctx = useContext(ExtratoWorkspaceContext);
  if (!ctx) throw new Error("useExtratoWorkspace must be used within ExtratoWorkspaceProvider");
  return ctx;
}
