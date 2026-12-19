import BrandMark from "./BrandMark";
import "./BrandLogo.css";

// The mark with the company name as live text, so it stays sharp and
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
      <BrandMark className="brand-lockup-mark" size={44} />
      {!compact && (
        <span className="brand-lockup-text">
          <span className="brand-lockup-name">
            <span>JP SMART</span>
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
