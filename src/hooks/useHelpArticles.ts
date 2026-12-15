import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Tutorial, TutorialCategoryId, TutorialStep } from "@/data/tutorials";

export type HelpVisibility = "interno" | "cliente" | "ambos";
export type HelpStatus = "rascunho" | "publicado";

export interface HelpArticleStepInput {
  title: string;
  body: string;
  bullets: string[];
  tip?: string | null;
  warning?: string | null;
  image_url?: string | null;
  image_alt?: string | null;
}

export interface HelpArticleInput {
  id?: string;
  slug?: string;
  title: string;
  summary: string;
  category: TutorialCategoryId;
  keywords: string[];
  reading_minutes: number;
  status: HelpStatus;
  visibility: HelpVisibility;
  steps: HelpArticleStepInput[];
}

export interface HelpArticle extends Tutorial {
  id: string;
  source: "db";
  status: HelpStatus;
  visibility: HelpVisibility;
}

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);

const toTutorial = (row: any): HelpArticle => ({
  id: row.id,
  source: "db",
  slug: row.slug,
  category: (row.category ?? "dp") as TutorialCategoryId,
  title: row.title,
  summary: row.summary ?? "",
  keywords: row.keywords ?? [],
  readingMinutes: row.reading_minutes ?? 3,
  updatedAt: row.updated_at,
  status: row.status as HelpStatus,
  visibility: row.visibility as HelpVisibility,
  steps: ((row.help_article_steps ?? []) as any[])
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map<TutorialStep>((s) => ({
      title: s.title ?? "",
      body: s.body ?? "",
      bullets: s.bullets?.length ? s.bullets : undefined,
      tip: s.tip || undefined,
      warning: s.warning || undefined,
      image: s.image_url || undefined,
      imageAlt: s.image_alt || undefined,
    })),
});

/** Permissão para criar/editar tutoriais na Central de Ajuda */
export const useCanEditHelp = () => {
  const { user, isAdmin } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["help-editor", user?.id],
    enabled: !!user?.id && !isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("help_editors")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) return null;
      return data;
    },
  });

  return { canEdit: isAdmin || !!data, isAdmin, loading: !isAdmin && isLoading };
};

export const useHelpArticles = () => {
  return useQuery({
    queryKey: ["help-articles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("help_articles")
        .select("*, help_article_steps(*)")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(toTutorial);
    },
  });
};

export const useSaveHelpArticle = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (input: HelpArticleInput) => {
      const slug = input.slug || `${slugify(input.title)}-${Math.random().toString(36).slice(2, 6)}`;
      const payload = {
        slug,
        title: input.title,
        summary: input.summary,
        category: input.category,
        keywords: input.keywords,
        reading_minutes: input.reading_minutes,
        status: input.status,
        visibility: input.visibility,
      };

      let articleId = input.id;

      if (articleId) {
        const { error } = await supabase.from("help_articles").update(payload).eq("id", articleId);
        if (error) throw error;
        const { error: delErr } = await supabase.from("help_article_steps").delete().eq("article_id", articleId);
        if (delErr) throw delErr;
      } else {
        const { data, error } = await supabase
          .from("help_articles")
          .insert({ ...payload, created_by: user?.id ?? null })
          .select("id")
          .single();
        if (error) throw error;
        articleId = data.id;
      }

      if (input.steps.length) {
        const { error } = await supabase.from("help_article_steps").insert(
          input.steps.map((s, i) => ({
            article_id: articleId!,
            position: i,
            title: s.title,
            body: s.body,
            bullets: s.bullets,
            tip: s.tip || null,
            warning: s.warning || null,
            image_url: s.image_url || null,
            image_alt: s.image_alt || null,
          })),
        );
        if (error) throw error;
      }

      return { id: articleId!, slug };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["help-articles"] });
    },
  });
};

export const useDeleteHelpArticle = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("help_articles").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["help-articles"] }),
  });
};

/** Faz upload da imagem de um passo e devolve uma URL assinada de longa duração */
export const uploadHelpImage = async (file: File) => {
  const ext = file.name.split(".").pop() || "png";
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from("help-tutorials")
    .upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw error;
  const { data, error: signErr } = await supabase.storage
    .from("help-tutorials")
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  if (signErr) throw signErr;
  return data.signedUrl;
};
