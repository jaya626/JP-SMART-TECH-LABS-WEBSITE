import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { prefetchProduct } from "../queries/catalog";

const PRODUCT_LINK = /^\/product\/([0-9a-f-]{36})$/i;

// Pointing at or touching a product link already loads that product, so it is
// usually there when the page opens.
export default function usePrefetch() {
  const client = useQueryClient();

  useEffect(() => {
    let timer = 0;
    const onPoint = (event) => {
      window.clearTimeout(timer);
      const id = event.target.closest?.("a[href^='/product/']")?.pathname.match(PRODUCT_LINK)?.[1];
      if (!id) return;
      // A mouse only passing over the cards should not load them all.
      const wait = event.type === "pointerdown" ? 0 : 80;
      timer = window.setTimeout(() => prefetchProduct(client, id), wait);
    };
    document.addEventListener("pointerover", onPoint, { passive: true });
    document.addEventListener("pointerdown", onPoint, { passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", onPoint);
      document.removeEventListener("pointerdown", onPoint);
    };
  }, [client]);
}
