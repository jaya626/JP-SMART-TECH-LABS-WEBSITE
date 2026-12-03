
import { Navigate, Outlet, useLocation } from "react-router-dom";

const AUTH_STORAGE_KEY = "jp_auth_session";

function getStoredSession() {
  try {
    const stored =
      localStorage.getItem(AUTH_STORAGE_KEY) ||
      sessionStorage.getItem(AUTH_STORAGE_KEY);

    if (!stored) return null;

    const session = JSON.parse(stored);

    if (
      !session?.access_token ||
      !session?.user?.id ||
      !session?.profile?.role
    ) {
      return null;
    }

    // Check session expiry.
    if (
      session.expires_at &&
      session.expires_at <= Math.floor(Date.now() / 1000)
    ) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    if (session.profile.is_active !== true) {
      return null;
    }

    return session;
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export default function ProtectedRoute({ allowedRoles }) {
  const location = useLocation();
  const session = getStoredSession();

  // No valid session: redirect to login.
  if (!session) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  // Authenticated, but wrong account role.
  if (!allowedRoles.includes(session.profile.role)) {
    if (session.profile.role === "customer") {
      return <Navigate to="/customer-account" replace />;
    }

    if (session.profile.role === "seller") {
      return <Navigate to="/seller/dashboard" replace />;
    }

    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
