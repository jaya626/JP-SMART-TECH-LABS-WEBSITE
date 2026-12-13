import "./BrandLogo.css";

// The "JP" mark with the company name as text, so it stays sharp and
// readable on both light and dark backgrounds (the full logo's white
// tagline disappears on white).
function BrandLogo({ compact = false, className = "" }) {
  return (
    <span className={`brand-lockup ${compact ? "compact" : ""} ${className}`.trim()}>
      <img
        className="brand-lockup-mark"
        src="/brand/jp-mark.webp"
        srcSet="/brand/jp-mark.webp 160w, /brand/jp-mark@2x.webp 320w"
        sizes="64px"
        width="64"
        height="46"
        alt=""
        decoding="async"
      />
      {!compact && (
        <span className="brand-lockup-text">
          <span className="brand-lockup-name">
            <span>JP SMART</span>
            <span>TECH LABS</span>
          </span>
          <span className="brand-lockup-tagline">Innovate • Build • Automate</span>
        </span>
      )}
    </span>
  );
}

export default BrandLogo;
