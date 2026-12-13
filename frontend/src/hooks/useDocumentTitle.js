import { useEffect } from "react";

const SITE = "JP Smart Tech Labs";

// Sets the browser tab title ("Page | JP Smart Tech Labs") while mounted.
export default function useDocumentTitle(title) {
  useEffect(() => {
    if (title) document.title = `${title} | ${SITE}`;
  }, [title]);
}
