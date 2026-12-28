import { useEffect } from "react";
import { useLocation } from "react-router-dom";

import { updateAnalytics } from "../../lib/analytics";
import { CONSENT_EVENT } from "../../lib/consent";

// Turns visit statistics on or off as the page or cookie choice changes.
export default function Analytics() {
  const { pathname } = useLocation();

  useEffect(() => {
    const update = () => updateAnalytics(pathname);
    update();
    window.addEventListener(CONSENT_EVENT, update);
    return () => window.removeEventListener(CONSENT_EVENT, update);
  }, [pathname]);

  return null;
}
