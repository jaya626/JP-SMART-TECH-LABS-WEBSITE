import { useMemo, useSyncExternalStore } from "react";
import {
  AUTH_CHANGE_EVENT,
  AUTH_STORAGE_KEY,
  getStoredAuthSnapshot,
  isUsableSession,
} from "../services/api";

const subscribe = (onChange) => {
  const onStorage = (event) => {
    if (event.key === null || event.key === AUTH_STORAGE_KEY) onChange();
  };

  window.addEventListener(AUTH_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);

  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
};

// The stored session, re-rendering on login, logout and token refresh
// (in this tab and others). Returns null when signed out.
export default function useAuthSession() {
  const snapshot = useSyncExternalStore(subscribe, getStoredAuthSnapshot);

  return useMemo(() => {
    if (!snapshot) return null;

    try {
      const session = JSON.parse(snapshot);
      return isUsableSession(session) ? session : null;
    } catch {
      return null;
    }
  }, [snapshot]);
}
