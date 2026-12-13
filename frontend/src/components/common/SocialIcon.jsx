// Simple line/solid glyphs for the social channels (lucide no longer ships
// brand marks). Sized by the parent font size via width/height props.
const PATHS = {
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" />
    </>
  ),
  youtube: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="currentColor" />
      <path d="M10 9.2v5.6l4.8-2.8z" fill="var(--social-cut, #101827)" />
    </>
  ),
  facebook: (
    <path
      fill="currentColor"
      d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.9v3h2.6V21z"
    />
  ),
  linkedin: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" fill="currentColor" />
      <path
        fill="var(--social-cut, #101827)"
        d="M7.2 10h2.2v7H7.2zm1.1-3.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zM11 10h2.1v1c.3-.6 1.1-1.2 2.3-1.2 2.4 0 2.8 1.5 2.8 3.5V17H16v-3.3c0-.8 0-1.8-1.1-1.8s-1.3.9-1.3 1.8V17H11z"
      />
    </>
  ),
  telegram: (
    <path
      fill="currentColor"
      d="M20.7 4.3 3.4 11c-1.2.5-1.2 1.2-.2 1.5l4.4 1.4 1.7 5.2c.2.6.4.8.8.8s.6-.2.9-.5l2.1-2 4.4 3.2c.8.4 1.4.2 1.6-.8l2.9-13.6c.3-1.2-.5-1.7-1.3-1.4zM9.6 14l8-5-6.3 5.9-.3 3z"
    />
  ),
  whatsapp: (
    <path
      fill="currentColor"
      d="M12.04 2a9.94 9.94 0 0 0-8.52 15.05L2 22l5.12-1.35A10 10 0 1 0 12.04 2Zm0 18.1a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.05.8.82-2.97-.2-.32A8.1 8.1 0 1 1 12.04 20.1Zm4.45-6.07c-.24-.12-1.44-.71-1.67-.79-.22-.08-.39-.12-.55.12-.17.25-.64.79-.78.95-.15.17-.29.19-.54.06-.24-.12-1.03-.38-1.96-1.2-.72-.64-1.21-1.43-1.35-1.68-.15-.25-.02-.38.11-.5.11-.11.24-.29.36-.43.12-.14.16-.25.24-.41.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.75-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.66.3-.22.25-.86.84-.86 2.04s.88 2.37 1 2.53c.12.17 1.72 2.62 4.17 3.68.58.25 1.04.41 1.4.52.58.19 1.11.16 1.53.1.47-.07 1.44-.59 1.65-1.16.2-.58.2-1.07.14-1.17-.06-.1-.22-.16-.47-.29Z"
    />
  ),
};

export default function SocialIcon({ id, size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {PATHS[id] || null}
    </svg>
  );
}
