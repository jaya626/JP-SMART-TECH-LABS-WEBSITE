// Which parts of the customise page's guide this visitor has already seen.
// Kept in this browser only with their consent to preferences; otherwise
// remembered until the page is closed.
import { GUIDE_KEY, hasConsent, onConsent } from "./consent";

const seen = new Set();
let waiting = false;

const save = () => {
  try {
    window.localStorage.setItem(GUIDE_KEY, JSON.stringify([...seen]));
  } catch {
    // Storage unavailable: remembered for this visit only.
  }
};

export const hasSeenGuide = (part) => {
  if (seen.has(part)) return true;
  if (!hasConsent("preferences")) return false;
  try {
    return JSON.parse(window.localStorage.getItem(GUIDE_KEY) || "[]").includes(part);
  } catch {
    return false;
  }
};

export const markGuideSeen = (part) => {
  if (hasSeenGuide(part)) return;
  ["start", "files"].filter(hasSeenGuide).forEach((known) => seen.add(known));
  seen.add(part);
  if (hasConsent("preferences")) save();
  else if (!waiting) {
    waiting = true;
    onConsent("preferences", save);
  }
};
