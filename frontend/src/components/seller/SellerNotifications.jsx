import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Boxes, MessageSquare, Package, Printer, Settings, X } from "lucide-react";

import { getSellerNotifications, markNotificationsRead } from "../../services/sellerService";
import { timeAgo } from "../../utils/timeAgo";
import "../../styles/seller/seller-notifications.css";

const POLL_MS = 60 * 1000;
const TOAST_MS = 8000;

const CATEGORIES = {
  orders: { icon: Package, path: "/seller/orders" },
  inbox: { icon: MessageSquare, path: "/seller/inbox" },
  inventory: { icon: Boxes, path: "/seller/inventory" },
  custom: { icon: Printer, path: "/seller/custom-studio" },
};

const categoryOf = (item) => CATEGORIES[item.category] || CATEGORIES.orders;

/** The bell in the seller bar: unread count, list, and a pop-up for new ones. */
export default function SellerNotifications() {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  // Newest notification already seen by this page; null until the first load.
  const newestRef = useRef(null);

  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await getSellerNotifications();
      const list = data?.items || [];
      const newest = list[0];

      if (newestRef.current !== null && newest && !newest.is_read && newest.created_at > newestRef.current) {
        setToast(newest);
      }
      newestRef.current = newest?.created_at || "";
      setItems(list);
      setUnread(data?.unread || 0);
    } catch {
      // Keep what is shown; the next check tries again.
    }
  }, []);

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

  const openItem = (item) => {
    setOpen(false);
    setToast(null);
    if (!item.is_read) {
      setItems((list) => list.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)));
      setUnread((count) => Math.max(0, count - 1));
      markNotificationsRead(item.id).catch(load);
    }
    navigate(categoryOf(item).path);
  };

  const readAll = () => {
    setItems((list) => list.map((row) => ({ ...row, is_read: true })));
    setUnread(0);
    markNotificationsRead().catch(load);
  };

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div className="seller-notify" ref={rootRef}>
      <button
        type="button"
        className="seller-notification-btn"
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
        {unread > 0 && <span className="seller-notify-count">{unread > 99 ? "99+" : unread}</span>}
      </button>

      {open && (
        <section className="seller-notify-panel" aria-label="Notifications">
          <header>
            <h2>Notifications</h2>
            {unread > 0 && <button type="button" onClick={readAll}>Mark all as read</button>}
          </header>

          {items.length === 0 ? (
            <p className="seller-notify-empty">
              New orders, messages, low stock and custom requests will show here.
            </p>
          ) : (
            <ul>
              {items.map((item) => {
                const Icon = categoryOf(item).icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`seller-notify-item${item.is_read ? "" : " unread"}`}
                      onClick={() => openItem(item)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>
                        <strong>{item.title}</strong>
                        <span className="seller-notify-text">{item.message.replace(/\n{2,}/g, "\n")}</span>
                        <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
                      </span>
                      {!item.is_read && <i className="seller-notify-dot" aria-label="Unread" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <Link to="/seller/settings?tab=notifications" onClick={() => setOpen(false)}>
            <Settings size={15} /> Notification settings
          </Link>
        </section>
      )}

      <div role="status" className="seller-notify-live">
        {toast && !open && (
          <div className="seller-notify-toast">
            <button type="button" className="seller-notify-toast-open" onClick={() => openItem(toast)}>
              <Bell size={18} aria-hidden="true" />
              <span>
                <strong>{toast.title}</strong>
                <span>Click to open</span>
              </span>
            </button>
            <button type="button" className="seller-notify-toast-close" aria-label="Dismiss" onClick={() => setToast(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
