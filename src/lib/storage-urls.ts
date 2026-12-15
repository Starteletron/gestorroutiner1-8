import { supabase } from "@/integrations/supabase/client";

/**
 * Create a signed URL for a private bucket object.
 * Returns an empty string on error (caller decides how to surface it).
 */
export async function getSignedUrl(
  bucket: string,
  path: string,
  expiresInSeconds = 60 * 60
): Promise<string> {
  if (!path) return "";
  // Strip a leading slash if the path was stored that way
  const clean = path.replace(/^\/+/, "");
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(clean, expiresInSeconds);
  if (error) {
    console.error(`Failed to sign URL for ${bucket}/${clean}:`, error);
    return "";
  }
  return data?.signedUrl ?? "";
}

/**
 * Sync wrapper kept for places that previously used getPublicUrl().publicUrl.
 * NOTE: Storage signing is async. Prefer `getSignedUrl()` everywhere.
 */
export async function getCompanyDocumentSignedUrl(path: string) {
  return getSignedUrl("company-documents", path);
}

export async function getFiscalDocumentSignedUrl(path: string) {
  return getSignedUrl("fiscal-documents", path);
}

const LOCAL_STORAGE_BUCKETS = new Set([
  "lavajato-photos",
  "avatars",
  "chat-attachments",
  "company-documents",
  "contract-documents",
  "damage-photos",
  "dp-documents",
  "fiscal-documents",
  "installment-files",
  "office-assets",
  "order-receipts",
  "partner-logos",
  "product-images",
]);

const normalizeObjectPath = (bucket: string, path: string) => {
  const cleanPath = decodeURIComponent(path).replace(/^\/+/, "");
  return cleanPath.startsWith(`${bucket}/`) ? cleanPath.slice(bucket.length + 1) : cleanPath;
};

const getSignedTokenPath = (urlOrPath: string, bucket: string) => {
  try {
    const token = new URL(urlOrPath).searchParams.get("token");
    const payload = token?.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return typeof decoded?.url === "string" ? normalizeObjectPath(bucket, decoded.url) : null;
  } catch {
    return null;
  }
};

/**
 * Given an arbitrary URL (or storage path) that may point to a Supabase Storage
 * object, return a working URL. If the URL is a Supabase Storage URL (public
 * or signed) for a private bucket, this re-signs it so the link works even if
 * the bucket is private or the original signature expired.
 *
 * Falls back to the original URL if it isn't a recognised storage URL.
 */
export async function resolveStorageUrl(
  urlOrPath: string,
  fallbackBucket?: string
): Promise<string> {
  if (!urlOrPath) return "";

  // Only attempt to re-sign URLs that belong to THIS Supabase project.
  // External links (e.g. prefeitura NFS-e portals, other projects' storage)
  // must pass through untouched — trying to sign them against the current
  // project returns 404 "Bucket not found".
  const projectUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const storageMatch = urlOrPath.match(
    /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+?)(?:\?|$)/
  );
  const bucketFromUrl = storageMatch?.[1];
  const shouldTrySigning =
    !!storageMatch &&
    ((!!projectUrl && urlOrPath.startsWith(projectUrl)) ||
      (!!bucketFromUrl && LOCAL_STORAGE_BUCKETS.has(bucketFromUrl)));

  if (shouldTrySigning && storageMatch) {
    const bucket = storageMatch[1];
    const path = getSignedTokenPath(urlOrPath, bucket) ?? normalizeObjectPath(bucket, storageMatch[2]);
    if (LOCAL_STORAGE_BUCKETS.has(bucket)) {
      const signed = await getSignedUrl(bucket, path);
      if (signed) return signed;
    }
  }

  if (!/^https?:\/\//i.test(urlOrPath)) {
    const cleanPath = urlOrPath.replace(/^\/+/, "");
    const [bucket, ...pathParts] = cleanPath.split("/");
    if (bucket && pathParts.length > 0 && LOCAL_STORAGE_BUCKETS.has(bucket)) {
      const signed = await getSignedUrl(bucket, pathParts.join("/"));
      if (signed) return signed;
    }
  }

  if (fallbackBucket && !/^https?:\/\//i.test(urlOrPath)) {
    const signed = await getSignedUrl(fallbackBucket, urlOrPath);
    if (signed) return signed;
  }

  return urlOrPath;
}

/** Resolve an object path that may have been stored without its bucket name. */
export async function resolveStorageUrlFromBuckets(
  urlOrPath: string,
  fallbackBuckets: string[]
): Promise<string> {
  if (!urlOrPath) return "";
  if (/^https?:\/\//i.test(urlOrPath)) return resolveStorageUrl(urlOrPath);

  const resolved = await resolveStorageUrl(urlOrPath);
  if (resolved !== urlOrPath) return resolved;

  for (const bucket of fallbackBuckets) {
    const signed = await getSignedUrl(bucket, urlOrPath);
    if (signed) return signed;
  }
  return urlOrPath;
}

