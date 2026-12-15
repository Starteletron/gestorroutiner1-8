import { useAccessLogger } from "@/hooks/useAccessLogger";

/**
 * Mounted once inside AuthProvider to log an access on each successful login session.
 */
export function AccessLogger() {
  useAccessLogger();
  return null;
}
