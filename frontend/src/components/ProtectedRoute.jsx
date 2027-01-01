
import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import {
  getAuthSession,
  getHomePathForRole,
  isSessionExpired,
  isUsableSession,
  refreshAuthSession,
} from "../services/api";
import { needsPhone } from "../utils/postLogin";

const RETRY_MS = 4000;

// allowGuests: signed-out visitors may open the page too (the guest cart);
// signed-in accounts still need one of allowedRoles.
// withoutPhone: customers who have not given a phone number may open it too.
export default function ProtectedRoute({ allowedRoles, allowGuests = false, withoutPhone = false }) {
  const location = useLocation();
  // Expiry time of the session we already tried to refresh, so a failed
  // refresh is not retried in a loop but a later expiry still is.
  const [attemptedExpiry, setAttemptedExpiry] = useState(null);

  const stored = getAuthSession();
  const session = isUsableSession(stored) ? stored : null;
  const expired = Boolean(session) && isSessionExpired(session);
  // The refresh token lives in an HttpOnly cookie: always worth one try.
  const canRefresh = expired;
  const expiresAt = session?.expires_at ?? null;
  const refreshAttempted = attemptedExpiry !== null && attemptedExpiry === expiresAt;

  // An expired session is renewed with the refresh cookie instead of
  // sending the user back to the login page.
  useEffect(() => {
    if (!canRefresh || refreshAttempted) return;

    let active = true;

    let timer;

    const renew = async () => {
      const renewed = await refreshAuthSession();
      if (!active) return;
      // No connection or the server is still waking up: the sign-in is
      // still good, so keep trying instead of asking for the password.
      if (!renewed && isUsableSession(getAuthSession())) timer = setTimeout(renew, RETRY_MS);
      else setAttemptedExpiry(expiresAt);
    };
    renew();

    return () => {
      active = false;
      clearTimeout(timer);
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

  if (allowGuests && (!session || expired)) return <Outlet />;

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

  if (!withoutPhone && needsPhone(session.profile)) {
    return <Navigate to="/add-phone" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
