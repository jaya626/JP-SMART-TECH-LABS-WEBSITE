import { Package, PenTool, TicketPercent } from "lucide-react";

import NotificationBell from "../common/NotificationBell";
import useAuthSession from "../../hooks/useAuthSession";
import { getNotifications, markNotificationsRead } from "../../services/accountService";

const CATEGORIES = {
  orders: { icon: Package, path: "/customer-account?section=orders" },
  requests: { icon: PenTool, path: "/customer-account?section=requests" },
  offers: { icon: TicketPercent, path: "/shop" },
};

/** The signed-in customer's bell: order and quotation updates, and offers. */
export default function CustomerNotifications({ buttonClassName }) {
  const session = useAuthSession();
  const userId = session?.user?.id;
  if (!userId || session.profile?.role !== "customer") return null;

  return (
    <NotificationBell
      key={userId}
      userId={userId}
      fetchList={getNotifications}
      markRead={markNotificationsRead}
      categories={CATEGORIES}
      emptyText="Updates on your orders and our offers will show here."
      settingsPath="/customer-account?section=notifications"
      buttonClassName={buttonClassName}
    />
  );
}
