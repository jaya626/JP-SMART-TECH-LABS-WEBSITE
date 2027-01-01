import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Settings, X } from "lucide-react";

import { timeAgo } from "../../utils/timeAgo";
import "../../styles/notification-bell.css";

const POLL_MS = 60 * 1000;
const TOAST_MS = 8000;

// What each person's bell last showed, so moving to another page does not
// blink, and a notification that arrives meanwhile still pops up.
const lastShown = new Map();

/**
 * A bell with the unread count, the list, and a pop-up for new ones.
 * userId: whose notifications. fetchList() -> { unread, items }.
 * markRead(id) marks one, markRead() all. categories: { name: { icon, path } }.
 * children: shown under the list.
 */
export default function NotificationBell({
  userId,
  fetchList,
  markRead,
  categories,
  emptyText,
  settingsPath,
  buttonClassName,
  children,
}) {
  const navigate = useNavigate();
  const rootRef = useRef(null);

  const [{ items, unread }, setList] = useState(() => lastShown.get(userId) || { items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const show = useCallback((list) => {
    lastShown.set(userId, list);
    setList(list);
  }, [userId]);

  const load = useCallback(async () => {
    try {
      const data = await fetchList();
      const list = { items: data?.items || [], unread: data?.unread || 0 };
      const before = lastShown.get(userId);
      const newest = list.items[0];

      if (before && newest && !newest.is_read && newest.created_at > (before.items[0]?.created_at || "")) {
        setToast(newest);
      }
      show(list);
    } catch {
      // Keep what is shown; the next check tries again.
    }
  }, [fetchList, show, userId]);

  // Checks every minute while the page is visible, and when it is opened again.
  useEffect(() => {
    const check = () => {
      if (!document.hidden) load();
    };
    check();
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [load]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Closes on a click outside, Escape, or when the page scrolls.
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) close();
    };
    const onKey = (event) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
  }, [open]);

  const categoryOf = (item) => categories[item.category] || Object.values(categories)[0];

  const openItem = (item) => {
    setOpen(false);
    setToast(null);
    if (!item.is_read) {
      show({
        items: items.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)),
        unread: Math.max(0, unread - 1),
      });
      markRead(item.id).catch(load);
    }
    navigate(item.path || categoryOf(item).path);
  };

  const readAll = () => {
    show({ items: items.map((row) => ({ ...row, is_read: true })), unread: 0 });
    markRead().catch(load);
  };

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div className="notify-bell" ref={rootRef}>
      <button
        type="button"
        className={buttonClassName}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setToast(null);
          if (!open) load();
        }}
      >
        <Bell size={21} />
        {unread > 0 && <span className="notify-bell-count">{unread > 99 ? "99+" : unread}</span>}
      </button>

      {open && (
        <section className="notify-bell-panel" aria-label="Notifications">
          <header>
            <h2>Notifications</h2>
            {unread > 0 && <button type="button" onClick={readAll}>Mark all as read</button>}
          </header>

          {items.length === 0 ? (
            <p className="notify-bell-empty">{emptyText}</p>
          ) : (
            <ul>
              {items.map((item) => {
                const Icon = categoryOf(item).icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`notify-bell-item${item.is_read ? "" : " unread"}`}
                      onClick={() => openItem(item)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>
                        <strong>{item.title}</strong>
                        <span className="notify-bell-text">{item.message.replace(/\n{2,}/g, "\n")}</span>
                        <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
                      </span>
                      {!item.is_read && <i className="notify-bell-dot" aria-label="Unread" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {children}

          <Link to={settingsPath} onClick={() => setOpen(false)}>
            <Settings size={15} /> Notification settings
          </Link>
        </section>
      )}

      <div role="status">
        {toast && !open && (
          <div className="notify-bell-toast">
            <button type="button" className="notify-bell-toast-open" onClick={() => openItem(toast)}>
              <Bell size={18} aria-hidden="true" />
              <span>
                <strong>{toast.title}</strong>
                <span>Click to open</span>
              </span>
            </button>
            <button type="button" className="notify-bell-toast-close" aria-label="Dismiss" onClick={() => setToast(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
