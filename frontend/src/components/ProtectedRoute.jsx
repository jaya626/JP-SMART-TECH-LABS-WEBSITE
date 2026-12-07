
import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import {
  getAuthSession,
  getHomePathForRole,
  isSessionExpired,
  isUsableSession,
  refreshAuthSession,
} from "../services/api";

export default function ProtectedRoute({ allowedRoles }) {
  const location = useLocation();
  // Expiry time of the session we already tried to refresh, so a failed
  // refresh is not retried in a loop but a later expiry still is.
  const [attemptedExpiry, setAttemptedExpiry] = useState(null);

  const stored = getAuthSession();
  const session = isUsableSession(stored) ? stored : null;
  const expired = Boolean(session) && isSessionExpired(session);
  const canRefresh = expired && Boolean(session.refresh_token);
  const expiresAt = session?.expires_at ?? null;
  const refreshAttempted = attemptedExpiry !== null && attemptedExpiry === expiresAt;

  // An expired access token is renewed with the refresh token
  // instead of sending the user back to the login page.
  useEffect(() => {
    if (!canRefresh || refreshAttempted) return;

    let active = true;

    refreshAuthSession().finally(() => {
      if (active) setAttemptedExpiry(expiresAt);
    });

    return () => {
      active = false;
    };
  }, [canRefresh, refreshAttempted, expiresAt]);

  if (canRefresh && !refreshAttempted) {
    return (
      <p
        role="status"
        style={{ padding: "48px 16px", textAlign: "center" }}
      >
        Restoring your session...
      </p>
    );
  }

  // No valid session: redirect to login.
  if (!session || expired) {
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
    const home = getHomePathForRole(session.profile.role);

    return <Navigate to={home === "/" ? "/login" : home} replace />;
  }

  return <Outlet />;
}
