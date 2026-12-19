import { createContext, useContext, useEffect, useState, ReactNode, useMemo, useRef } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  user_type: "internal" | "external";
  must_change_password: boolean;
  company_id: string | null;
  tenant_id: string | null;
}

interface UserRole {
  role: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: string[];
  loading: boolean;
  /** Restauração da sessão; não inclui o carregamento do perfil e das permissões. */
  sessionLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isInternalUser: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const defaultAuthValue: AuthContextType = {
  user: null,
  session: null,
  profile: null,
  roles: [],
  loading: true,
  sessionLoading: true,
  signIn: async () => ({ error: new Error("AuthProvider not ready") }),
  signUp: async () => ({ error: new Error("AuthProvider not ready") }),
  signOut: async () => {},
  isAdmin: false,
  isSuperAdmin: false,
  isInternalUser: false,
  refreshProfile: async () => {},
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    if (typeof window !== "undefined") {
      console.warn("useAuth called outside AuthProvider - returning defaults");
    }
    return defaultAuthValue;
  }
  return context;
};

/**
 * Limpa todos os dados relacionados ao Supabase no localStorage.
 * Melhora a detecção de chaves para garantir que nenhuma sessão antiga persista.
 */
const clearStaleSupabaseStorage = () => {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key.startsWith("sb-") || 
        key.includes("supabase.auth") || 
        key.includes("-auth-token")
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    console.log("Supabase storage cleared successfully");
  } catch (err) {
    console.error("Failed to clear Supabase storage:", err);
  }
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionLoading, setSessionLoading] = useState(true);
  const currentUserIdRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const profileRef = useRef<Profile | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const fetchProfile = async (userId: string) => {
    const safety = setTimeout(() => {
      console.warn("fetchProfile safety timeout");
    }, 5000);

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("Error fetching profile:", error);
      }
      
      setProfile(data ? {
        ...data,
        tenant_id: (data as any).tenant_id || null,
      } as Profile : null);
    } catch (err) {
      console.error("fetchProfile failed:", err);
      setProfile(null);
    } finally {
      clearTimeout(safety);
    }
  };

  const fetchRoles = async (userId: string) => {
    const safety = setTimeout(() => {
      console.warn("fetchRoles safety timeout");
    }, 5000);

    try {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);

      if (error) {
        console.error("Error fetching roles:", error);
      }
      
      setRoles(data ? data.map((r: UserRole) => r.role) : []);
    } catch (err) {
      console.error("fetchRoles failed:", err);
      setRoles([]);
    } finally {
      clearTimeout(safety);
    }
  };

  const loadUserData = async (userId: string) => {
    console.log("Loading user data for:", userId);
    try {
      await Promise.allSettled([fetchProfile(userId), fetchRoles(userId)]);
    } catch (err) {
      console.error("loadUserData error:", err);
    }
  };

  const refreshProfile = async () => {
    if (user?.id) {
      await loadUserData(user.id);
    }
  };

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;

    const clearAuthState = () => {
      currentUserIdRef.current = null;
      setSession(null);
      setUser(null);
      setProfile(null);
      setRoles([]);
    };

    const finishAuthBoot = () => {
      initializedRef.current = true;
      if (mounted) {
        setSessionLoading(false);
        setLoading(false);
      }
    };

    const syncUserData = async (nextUser: User, options?: { blockUi?: boolean }) => {
      const blockUi = options?.blockUi ?? false;

      if (blockUi && mounted) {
        setLoading(true);
      }

      const safety = setTimeout(() => {
        if (mounted) {
          console.warn("Auth loadUserData safety timeout reached");
          if (blockUi) {
            setLoading(false);
          }
        }
      }, 8000);

      try {
        await loadUserData(nextUser.id);
      } catch (err) {
        console.error("syncUserData error:", err);
      } finally {
        clearTimeout(safety);
        currentUserIdRef.current = nextUser.id;
        finishAuthBoot();
      }
    };

    const initAuth = async () => {
      const safety = setTimeout(() => {
        if (mounted) {
          console.warn("initAuth safety timeout reached");
          finishAuthBoot();
        }
      }, 10000);

      try {
        const { data: { session: initialSession } } = await supabase.auth.getSession();

        if (!mounted) return;

        // A sessão já responde se a rota pode mostrar seu shell; perfil e permissões seguem em paralelo.
        setSessionLoading(false);

        if (initialSession?.user) {
          currentUserIdRef.current = initialSession.user.id;
          setSession(initialSession);
          setUser(initialSession.user);
          await loadUserData(initialSession.user.id);
        } else {
          clearAuthState();
        }
      } catch (err) {
        console.error("Initial auth check failed:", err);
        clearAuthState();
      } finally {
        clearTimeout(safety);
        finishAuthBoot();
      }

      const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
        if (!mounted) return;

        console.log("Auth event:", event, "User:", newSession?.user?.email);

        if (!newSession?.user) {
          clearAuthState();
          finishAuthBoot();

          if (event === "SIGNED_OUT") {
            clearStaleSupabaseStorage();
          }
          return;
        }

        const sameUser = currentUserIdRef.current === newSession.user.id;

        setSession(newSession);
        setUser(newSession.user);

        if (event === "TOKEN_REFRESHED" && sameUser) {
          return;
        }

        if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && sameUser && initializedRef.current && profileRef.current) {
          return;
        }

        if (!sameUser) {
          setProfile(null);
          setRoles([]);
        }

        void syncUserData(newSession.user, {
          blockUi: !sameUser || !initializedRef.current || !profileRef.current,
        });
      });

      subscription = data.subscription;
    };

    void initAuth();

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const redirectUrl = `${window.location.origin}/`;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: fullName,
        },
      },
    });
    return { error };
  };

  const signOut = async () => {
    try {
      clearStaleSupabaseStorage();
      setUser(null);
      setSession(null);
      setProfile(null);
      setRoles([]);
      await supabase.auth.signOut();
    } catch (error) {
      console.error("Error during signOut:", error);
    } finally {
      setLoading(false);
    }
  };

  const isAdmin = useMemo(() => roles.includes("socio_admin") || roles.includes("super_admin"), [roles]);
  const isSuperAdmin = useMemo(() => roles.includes("super_admin"), [roles]);
  const isInternalUser = useMemo(() => profile?.user_type === "internal", [profile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        roles,
        loading,
        sessionLoading,
        signIn,
        signUp,
        signOut,
        isAdmin,
        isSuperAdmin,
        isInternalUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};