const MASTER_ADMIN_EMAIL = "admin@gestorroutiner.com";

export const INTERNAL_HOME_PATH = "/app/dashboard";
export const CLIENT_HOME_PATH = "/cliente";

type AuthRouteProfile = {
  user_type?: string | null;
} | null;

type AuthRouteState = {
  email?: string | null;
  profile?: AuthRouteProfile;
  roles?: string[] | null;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  isInternalUser?: boolean;
};

export const isMasterAccountingUser = ({
  email,
  roles,
  isAdmin,
  isSuperAdmin,
  isInternalUser,
  profile,
}: AuthRouteState) => {
  const normalizedEmail = email?.trim().toLowerCase();
  const userRoles = roles || [];

  return (
    normalizedEmail === MASTER_ADMIN_EMAIL ||
    isSuperAdmin === true ||
    isAdmin === true ||
    isInternalUser === true ||
    profile?.user_type === "internal" ||
    userRoles.includes("super_admin") ||
    userRoles.includes("socio_admin")
  );
};

export const getAuthenticatedHomePath = (state: AuthRouteState) => {
  if (isMasterAccountingUser(state)) {
    return INTERNAL_HOME_PATH;
  }

  if (state.profile?.user_type === "external") {
    return CLIENT_HOME_PATH;
  }

  return null;
};

export const isSavedPathAllowedForUser = (path: string | null, state: AuthRouteState) => {
  if (!path || path === "/" || path === "/auth") return false;

  const homePath = getAuthenticatedHomePath(state);
  if (!homePath) return false;

  const savedIsClient = path.startsWith("/cliente");
  const savedIsInternal = path.startsWith("/app") || path.startsWith("/admin");

  if (homePath.startsWith("/app") || homePath.startsWith("/admin")) {
    return savedIsInternal;
  }

  if (homePath.startsWith("/cliente")) {
    return !savedIsInternal && savedIsClient;
  }

  return false;
};