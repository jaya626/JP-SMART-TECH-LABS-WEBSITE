import { useEffect } from "react";
import { useLocation } from "react-router-dom";

// Opens every new page at the top (this used to live in the Footer, which
// some pages don't render). Links to an #anchor are left alone.
export default function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, hash]);

  return null;
}
