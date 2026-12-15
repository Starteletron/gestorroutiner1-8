import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { company_id } = await req.json();

    if (!company_id) {
      return new Response(
        JSON.stringify({ success: false, error: "company_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get Instagram token from restricted credentials table
    const { data: config, error: configError } = await supabase
      .from("company_store_instagram_credentials")
      .select("instagram_access_token, instagram_user_id")
      .eq("company_id", company_id)
      .maybeSingle();


    if (configError || !config?.instagram_access_token) {
      return new Response(
        JSON.stringify({ success: false, error: "Instagram not configured", posts: [] }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const token = config.instagram_access_token;
    const userId = config.instagram_user_id || "me";

    // Fetch recent media from Instagram Graph API
    const igUrl = `https://graph.instagram.com/${userId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=12&access_token=${token}`;

    const igResponse = await fetch(igUrl);
    const igData = await igResponse.json();

    if (!igResponse.ok) {
      console.error("Instagram API error:", igData);
      return new Response(
        JSON.stringify({
          success: false,
          error: igData?.error?.message || "Failed to fetch Instagram posts",
        }),
        { status: igResponse.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Filter to only images and carousels (exclude videos for simplicity)
    const posts = (igData.data || []).map((post: any) => ({
      id: post.id,
      caption: post.caption || "",
      media_type: post.media_type,
      media_url: post.media_type === "VIDEO" ? post.thumbnail_url : post.media_url,
      permalink: post.permalink,
      timestamp: post.timestamp,
    }));

    return new Response(
      JSON.stringify({ success: true, posts }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error fetching Instagram feed:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
