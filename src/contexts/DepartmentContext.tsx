import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Database } from "@/integrations/supabase/types";

type DepartmentType = Database["public"]["Enums"]["department_type"];

interface DepartmentContextType {
  userDepartments: DepartmentType[];
  selectedDepartment: DepartmentType | null;
  setSelectedDepartment: (dept: DepartmentType) => void;
  loading: boolean;
  hasSingleDepartment: boolean;
  hasMultipleDepartments: boolean;
}

const DepartmentContext = createContext<DepartmentContextType | undefined>(undefined);

export const useDepartment = () => {
  const context = useContext(DepartmentContext);
  if (!context) {
    throw new Error("useDepartment must be used within a DepartmentProvider");
  }
  return context;
};

const DEPARTMENT_LABELS: Record<DepartmentType, string> = {
  processual: "Processual",
  fiscal: "Fiscal",
  contabil: "Contábil",
  dp: "DP",
  financeiro: "Financeiro",
};

export { DEPARTMENT_LABELS };

export const DepartmentProvider = ({ children }: { children: ReactNode }) => {
  const { user, isAdmin, isInternalUser } = useAuth();
  const [userDepartments, setUserDepartments] = useState<DepartmentType[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState<DepartmentType | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const fetchDepartments = async () => {
      if (!user || !isInternalUser) {
        setUserDepartments([]);
        setSelectedDepartment(null);
        if (mounted) setLoading(false);
        return;
      }

      const safety = setTimeout(() => {
        if (mounted) setLoading(false);
      }, 5000);

      // Admin tem acesso a todos os departamentos
      if (isAdmin) {
        const allDepts: DepartmentType[] = ["processual", "fiscal", "contabil", "dp", "financeiro"];
        setUserDepartments(allDepts);
        // Restaurar departamento salvo ou usar primeiro
        const saved = localStorage.getItem("selectedDepartment") as DepartmentType | null;
        if (saved && allDepts.includes(saved)) {
          setSelectedDepartment(saved);
        } else {
          setSelectedDepartment(allDepts[0]);
        }
        clearTimeout(safety);
        if (mounted) setLoading(false);
        return;
      }

      // Buscar departamentos do usuário
      try {
        const { data, error } = await supabase
          .from("user_departments")
          .select("departamento")
          .eq("user_id", user.id);

        if (error) {
          console.error("Error fetching user departments:", error);
          if (mounted) setLoading(false);
          return;
        }

        const depts = (data || []).map(d => d.departamento as DepartmentType);
        setUserDepartments(depts);

        // Restaurar departamento salvo ou usar primeiro
        const saved = localStorage.getItem("selectedDepartment") as DepartmentType | null;
        if (saved && depts.includes(saved)) {
          setSelectedDepartment(saved);
        } else if (depts.length > 0) {
          setSelectedDepartment(depts[0]);
        }
      } catch (err) {
        console.error("fetchDepartments unexpected error:", err);
      } finally {
        clearTimeout(safety);
        if (mounted) setLoading(false);
      }
    };

    fetchDepartments();
    return () => { mounted = false; };
  }, [user, isAdmin, isInternalUser]);

  const handleSetDepartment = (dept: DepartmentType) => {
    setSelectedDepartment(dept);
    localStorage.setItem("selectedDepartment", dept);
  };

  const hasSingleDepartment = userDepartments.length === 1;
  const hasMultipleDepartments = userDepartments.length > 1;

  return (
    <DepartmentContext.Provider
      value={{
        userDepartments,
        selectedDepartment,
        setSelectedDepartment: handleSetDepartment,
        loading,
        hasSingleDepartment,
        hasMultipleDepartments,
      }}
    >
      {children}
    </DepartmentContext.Provider>
  );
};
