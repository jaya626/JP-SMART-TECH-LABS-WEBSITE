import "./BrandMark.css";

// The JP SMART TECH LABS mark: "JP" inside an orange and blue orbit.
// Two versions are cut from the brand artwork:
//   /brand/jp-logo-v3-mark.webp       navy JP, for light backgrounds
//   /brand/jp-logo-v3-mark-dark.webp  white JP, for dark backgrounds
// variant "auto" follows the site theme; "dark" is for surfaces that are
// always dark (the footer), "light" for ones that are always light.
// File names carry a version: /brand/ files are cached for 30 days, so a
// new logo needs new names (bump v3 to v4 and so on).
const MARK_RATIO = 721 / 365;

export function ThemedImage({ base, ratio, size, className = "", variant = "auto", title }) {
  const classes = ["brand-mark", `brand-mark--${variant}`, className].filter(Boolean).join(" ");
  const label = title || undefined;

  return (
    <span
      className={classes}
      style={{ height: size, width: Math.round(size * ratio) }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
    >
      {variant !== "dark" && (
        <img className="brand-mark-img brand-mark-on-light" src={`${base}.webp`} alt="" draggable="false" />
      )}
      {variant !== "light" && (
        <img className="brand-mark-img brand-mark-on-dark" src={`${base}-dark.webp`} alt="" draggable="false" />
      )}
    </span>
  );
}

function BrandMark({ size = 40, className = "", title, variant = "auto" }) {
  return (
    <ThemedImage
      base="/brand/jp-logo-v3-mark"
      ratio={MARK_RATIO}
      size={size}
      className={className}
      variant={variant}
      title={title}
    />
  );
}

export default BrandMark;
