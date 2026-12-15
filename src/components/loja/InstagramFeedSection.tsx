import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Instagram, ExternalLink, Heart, MessageCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface InstagramPost {
  id: string;
  caption: string;
  media_type: string;
  media_url: string;
  permalink: string;
  timestamp: string;
}

interface InstagramFeedSectionProps {
  companyId: string;
  primary: string;
  instagramHandle?: string | null;
}

const InstagramFeedSection = ({ companyId, primary, instagramHandle }: InstagramFeedSectionProps) => {
  const { data: posts, isLoading } = useQuery({
    queryKey: ["instagram-feed", companyId],
    queryFn: async () => {
      try {
        const { data } = await supabase.functions.invoke("instagram-feed", {
          body: { company_id: companyId },
        });
        if (!data?.success) return [] as InstagramPost[];
        return (data.posts ?? []) as InstagramPost[];
      } catch {
        // Instagram not configured or temporary failure — render nothing
        return [] as InstagramPost[];
      }
    },
    staleTime: 5 * 60 * 1000, // 5 min cache
    retry: false,
  });

  if (!isLoading && (!posts || posts.length === 0)) return null;

  return (
    <section className="py-12 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center"
              style={{ background: `linear-gradient(135deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)` }}
            >
              <Instagram className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Nosso Instagram</h2>
              {instagramHandle && (
                <a
                  href={`https://instagram.com/${instagramHandle.replace("@", "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-slate-500 hover:underline"
                >
                  @{instagramHandle.replace("@", "")}
                </a>
              )}
            </div>
          </div>
          {instagramHandle && (
            <a
              href={`https://instagram.com/${instagramHandle.replace("@", "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium px-4 py-2 rounded-full border hover:opacity-80 transition-colors flex items-center gap-1.5"
              style={{ borderColor: primary, color: primary }}
            >
              Seguir <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {posts?.slice(0, 12).map((post) => (
              <a
                key={post.id}
                href={post.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative aspect-square rounded-xl overflow-hidden bg-slate-100"
              >
                <img
                  src={post.media_url}
                  alt={post.caption?.slice(0, 60) || "Instagram post"}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                {/* Hover overlay */}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                  <div className="text-white text-center px-3">
                    {post.caption && (
                      <p className="text-xs line-clamp-3 mb-2">{post.caption}</p>
                    )}
                    <div className="flex items-center justify-center gap-3 text-white/80">
                      <Instagram className="h-5 w-5" />
                      <span className="text-xs">Ver no Instagram</span>
                    </div>
                  </div>
                </div>
                {/* Video badge */}
                {post.media_type === "VIDEO" && (
                  <div className="absolute top-2 right-2 bg-black/60 rounded-full px-2 py-0.5 text-[10px] text-white font-medium">
                    ▶ Vídeo
                  </div>
                )}
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default InstagramFeedSection;
