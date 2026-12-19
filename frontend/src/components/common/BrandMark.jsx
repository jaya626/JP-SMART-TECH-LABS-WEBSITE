// The JP SMART TECH LABS mark: "JP" rising from two 3D-print layers, with
// the nozzle still laying down the top one. Drawn inline so it stays sharp
// at every size and needs no image download. The same drawing is saved as
// /brand/jp-mark.svg for the favicon, app icons and PDFs.
function BrandMark({ size = 40, className = "", title }) {
  return (
    <svg
      className={`brand-mark ${className}`.trim()}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : "true"}
      focusable="false"
    >
      <rect width="64" height="64" rx="15" fill="#CC4400" />
      <g
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M24.5 11V29a7 7 0 0 1-7 7H15.5" />
        <path d="M33 36V11h8.75a8.25 8.25 0 0 1 0 16.5H33" />
      </g>
      <path d="M40 34.5h10l-3 4.5h-4z" fill="#FFFFFF" />
      <rect x="44" y="39" width="2" height="2.5" fill="#FFFFFF" />
      <rect x="12" y="43.5" width="33" height="4" rx="2" fill="#FFFFFF" />
      <rect x="12" y="50" width="40" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.45" />
    </svg>
  );
}

export default BrandMark;
