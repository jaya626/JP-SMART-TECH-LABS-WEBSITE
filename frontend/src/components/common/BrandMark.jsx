import "./BrandMark.css";

// The JP SMART TECH LABS mark: a robot arm forming the J beside an orange P
// with a print nozzle. Two versions are cut from the brand artwork:
//   /brand/jp-logo-mark.webp       navy J, for light backgrounds
//   /brand/jp-logo-mark-dark.webp  white J, for dark backgrounds
// variant "auto" follows the site theme; "dark" is for surfaces that are
// always dark (the footer), "light" for ones that are always light.
const MARK_RATIO = 213 / 132;

function BrandMark({ size = 40, className = "", title, variant = "auto" }) {
  const classes = ["brand-mark", `brand-mark--${variant}`, className].filter(Boolean).join(" ");
  const label = title || undefined;

  return (
    <span
      className={classes}
      style={{ height: size, width: Math.round(size * MARK_RATIO) }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
    >
      {variant !== "dark" && (
        <img className="brand-mark-img brand-mark-on-light" src="/brand/jp-logo-mark.webp" alt="" draggable="false" />
      )}
      {variant !== "light" && (
        <img className="brand-mark-img brand-mark-on-dark" src="/brand/jp-logo-mark-dark.webp" alt="" draggable="false" />
      )}
    </span>
  );
}

export default BrandMark;
