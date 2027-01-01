import { useState } from "react";
import { BellRing, Boxes, MessageSquare, Package, Printer } from "lucide-react";

import NotificationBell from "../common/NotificationBell";
import useAuthSession from "../../hooks/useAuthSession";
import useDevicePush from "../../hooks/useDevicePush";
import { getSellerNotifications, markNotificationsRead } from "../../services/sellerService";

const CATEGORIES = {
  orders: { icon: Package, path: "/seller/orders" },
  inbox: { icon: MessageSquare, path: "/seller/inbox" },
  inventory: { icon: Boxes, path: "/seller/inventory" },
  custom: { icon: Printer, path: "/seller/custom-studio" },
};

/** The bell in the seller bar. */
export default function SellerNotifications() {
  const userId = useAuthSession()?.user?.id;
  const device = useDevicePush();
  const [deviceError, setDeviceError] = useState("");

  return (
    <NotificationBell
      key={userId}
      userId={userId}
      fetchList={getSellerNotifications}
      markRead={markNotificationsRead}
      categories={CATEGORIES}
      emptyText="New orders, messages, low stock and custom requests will show here."
      settingsPath="/seller/settings?tab=notifications"
      buttonClassName="seller-notification-btn"
    >
      {device.state === "off" && (
        <div className="notify-bell-device">
          <button
            type="button"
            disabled={device.busy}
            onClick={() => {
              setDeviceError("");
              device.turnOn().catch((error) => setDeviceError(error.message));
            }}
          >
            <BellRing size={15} /> {device.busy ? "Turning on..." : "Turn on for this device"}
          </button>
          {deviceError && <p role="alert">{deviceError}</p>}
        </div>
      )}
    </NotificationBell>
  );
}
