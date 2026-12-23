import BrandMark from "./BrandMark";
import "./BrandLogo.css";

// The JP mark with "SMART / TECH LABS" as live text, so it stays sharp and
// follows the light and dark themes. The tagline is shown only where there
// is room to read it (the footer); `onDark` is for the always-dark footer.
function BrandLogo({ compact = false, tagline = false, onDark = false, className = "" }) {
  const classes = [
    "brand-lockup",
    compact && "compact",
    onDark && "on-dark",
    className,
  ].filter(Boolean).join(" ");

  return (
    <span className={classes}>
      <BrandMark className="brand-lockup-mark" size={44} variant={onDark ? "dark" : "auto"} />
      <span className="sr-only">JP</span>
      {!compact && (
        <span className="brand-lockup-text">
          <span className="brand-lockup-name">
            <span>SMART</span>
            <span>TECH LABS</span>
          </span>
          {tagline && (
            <span className="brand-lockup-tagline">Innovate · Build · Automate</span>
          )}
        </span>
      )}
    </span>
  );
}

export default BrandLogo;
