// Public business contact details and social profiles shown on the site.
export const CONTACT_EMAIL = "jpsmarttechlabs@gmail.com";

// Calls
export const CONTACT_PHONE = "+91 8600635597";
export const CONTACT_PHONE_LINK = "tel:+918600635597";

// WhatsApp (support, quotes)
export const WHATSAPP_NUMBER = "+91 8300635597";
export const CONTACT_WHATSAPP = "https://wa.me/918300635597";
export const whatsappLink = (message) =>
  message ? `${CONTACT_WHATSAPP}?text=${encodeURIComponent(message)}` : CONTACT_WHATSAPP;

export const CONTACT_CITY = "Coimbatore, Tamil Nadu, India";

// Social profiles, in the order they appear in the footer
export const SOCIAL_LINKS = [
  { id: "instagram", label: "Instagram", href: "https://www.instagram.com/jpsmarttechlabs" },
  { id: "youtube", label: "YouTube", href: "https://www.youtube.com/@JayapradeepM" },
  { id: "facebook", label: "Facebook", href: "https://www.facebook.com/share/152QDW4ASiD/" },
  { id: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/in/jayapradeep-m-430358456" },
  { id: "telegram", label: "Telegram", href: "https://t.me/JP_Smart_Tech_Labs" },
  { id: "whatsapp", label: "WhatsApp", href: CONTACT_WHATSAPP },
];
