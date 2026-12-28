import { useEffect } from "react";

// Asks search engines not to list this page (used where there is nothing to
// show, such as an old product link).
export default function useNoIndex(active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const tag = document.createElement("meta");
    tag.name = "robots";
    tag.content = "noindex";
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [active]);
}
