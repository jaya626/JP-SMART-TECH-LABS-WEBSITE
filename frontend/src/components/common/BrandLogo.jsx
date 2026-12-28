import BrandMark, { ThemedImage } from "./BrandMark";
import "./BrandLogo.css";

// Size of the two-line wordmark image (SMART / TECH LABS)
const WORD_RATIO = 584 / 150;

// The JP mark beside the logo's own lettering, set in two lines so it fits
// the header. The tagline is shown only where there is room to read it
// (the footer); `onDark` is for the always-dark footer.
function BrandLogo({ compact = false, tagline = false, onDark = false, className = "" }) {
  const classes = [
    "brand-lockup",
    compact && "compact",
    onDark && "on-dark",
    className,
  ].filter(Boolean).join(" ");
  const variant = onDark ? "dark" : "auto";

  return (
    <span className={classes}>
      <BrandMark className="brand-lockup-mark" size={44} variant={variant} />
      <span className="sr-only">JP Smart Tech Labs</span>
      {!compact && (
        <span className="brand-lockup-text">
          <ThemedImage
            base="/brand/jp-logo-v3-word"
            ratio={WORD_RATIO}
            size={34}
            className="brand-lockup-word"
            variant={variant}
          />
          {tagline && (
            <span className="brand-lockup-tagline">Innovate · Build · Automate</span>
          )}
        </span>
      )}
    </span>
  );
}

export default BrandLogo;
