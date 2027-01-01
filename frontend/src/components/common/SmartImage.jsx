import { useState } from "react";

// Uploaded photos can be several megabytes. On the live site Vercel sends
// them in the size the screen needs, as WebP, from a server near the visitor
// ("images" in vercel.json lists the allowed widths and addresses).
const WIDTHS = [320, 640, 1080, 1600];
const UPLOADS = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/[^?]+$/;

export const isResizable = (src, hostname = globalThis.window?.location?.hostname || "") =>
  /(^|\.)(jpsmarttechlabs\.com|vercel\.app)$/.test(hostname) &&
  UPLOADS.test(src || "") && !/\.(svg|gif)$/i.test(src);

export const resizedUrl = (src, width) =>
  `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=75`;

/**
 * An <img> for uploaded photos. sizes: how wide it is shown, as in HTML.
 * If resizing is not available, the original photo is used.
 */
export default function SmartImage({ src, sizes = "100vw", alt = "", onError, ...rest }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const resize = isResizable(src) && failedSrc !== src;

  return (
    <img
      decoding="async"
      {...rest}
      {...(resize ? { sizes, srcSet: WIDTHS.map((w) => `${resizedUrl(src, w)} ${w}w`).join(", ") } : {})}
      src={resize ? resizedUrl(src, 640) : src}
      alt={alt}
      onError={(event) => {
        if (resize) setFailedSrc(src);
        else onError?.(event);
      }}
    />
  );
}
