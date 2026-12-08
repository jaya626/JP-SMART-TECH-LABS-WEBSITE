import { useEffect, useState } from "react";
import useAuthSession from "./useAuthSession";
import { AUTH_STORAGE_KEY, getAuthSession, saveAuthSession } from "../services/api";

export const SELLER_PROFILE_EVENT = "jp-seller-profile-updated";

const ROLE_LABELS = {
  seller: "Store Manager",
  admin: "Administrator",
  super_admin: "Administrator",
};

// The signed-in seller's display name, initials and role label.
// Account Settings fires SELLER_PROFILE_EVENT after a name change, so the
// navbar and sidebar update without a reload.
export default function useSellerIdentity() {
  const session = useAuthSession();
  const [savedName, setSavedName] = useState(null);

  useEffect(() => {
    const onUpdate = (event) => {
      const name = event.detail?.full_name?.trim();
      if (!name) return;
      setSavedName(name);

      // Keep the new name in the stored session so it survives a reload.
      const stored = getAuthSession();
      if (stored?.access_token && stored.profile) {
        saveAuthSession(
          {
            session: stored,
            user: stored.user,
            profile: { ...stored.profile, full_name: name, phone: event.detail.phone ?? stored.profile.phone },
          },
          { remember: Boolean(localStorage.getItem(AUTH_STORAGE_KEY)) }
        );
      }
    };

    window.addEventListener(SELLER_PROFILE_EVENT, onUpdate);
    return () => window.removeEventListener(SELLER_PROFILE_EVENT, onUpdate);
  }, []);

  const name =
    savedName ||
    session?.profile?.full_name?.trim() ||
    session?.user?.email?.split("@")[0] ||
    "Seller";

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "S";

  return {
    name,
    initials,
    email: session?.user?.email || session?.profile?.email || "",
    roleLabel: ROLE_LABELS[session?.profile?.role] || "Store Manager",
  };
}
