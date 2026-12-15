import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const FOOD_AUTH_RETURN_KEY = "food-auth-return-path";

const getSafeReturnPath = () => {
  let stored = "/";
  try {
    stored = sessionStorage.getItem(FOOD_AUTH_RETURN_KEY) || "/";
    sessionStorage.removeItem(FOOD_AUTH_RETURN_KEY);
  } catch {
    stored = "/";
  }

  return stored.startsWith("/food/") ? stored : "/";
};

export default function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const finish = () => {
      if (!active) return;
      navigate(getSafeReturnPath(), { replace: true });
    };

    const timeout = window.setTimeout(finish, 2500);

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        window.clearTimeout(timeout);
        finish();
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        window.clearTimeout(timeout);
        finish();
      }
    });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      data.subscription.unsubscribe();
    };
  }, [navigate]);

  return (
    <div className="min-h-screen grid place-items-center bg-background text-foreground">
      <div className="text-center space-y-2">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Concluindo login…</p>
      </div>
    </div>
  );
}