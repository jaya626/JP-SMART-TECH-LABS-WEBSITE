import { useEffect, useState } from "react";

import { getNotificationChannels, sendTestNotification } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import DeviceNotifications from "./DeviceNotifications";
import TelegramConnect from "./TelegramConnect";
import "../../styles/seller/seller-notifications.css";

const CATEGORIES = [
  ["orders", "Orders", "New orders and orders cancelled by customers"],
  ["inbox", "Inbox", "Messages from the contact page"],
  ["inventory", "Inventory", "A product reaches its low stock limit or runs out"],
  ["custom", "Custom Studio", "Custom print quotes and bulk order enquiries"],
];
const CHANNELS = [["web", "Website"], ["device", "Device"], ["email", "Mail"], ["telegram", "Telegram"], ["whatsapp", "WhatsApp"]];

/**
 * Seller > Account Settings > Notifications.
 * value: { whatsappNumber, telegram, channels: { orders: { web, device, email, telegram, whatsapp }, ... } }
 * onSave(value) saves straight away (connecting Telegram).
 */
export default function NotificationSettings({ value, onChange, onSave, showNotice }) {
  // What the server can send through; null while loading.
  const [ready, setReady] = useState(null);
  const [testing, setTesting] = useState("");

  useEffect(() => {
    let active = true;
    getNotificationChannels()
      .then((data) => active && setReady(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isOn = (category, channel) => value.channels?.[category]?.[channel] !== false;

  const toggle = (category, channel, on) =>
    onChange((current) => ({
      ...current,
      channels: {
        ...current.channels,
        [category]: { ...current.channels?.[category], [channel]: on },
      },
    }));

  const test = async (channel) => {
    setTesting(channel);
    try {
      const { sentTo } = await sendTestNotification(channel);
      showNotice(`Test sent to ${sentTo}.`);
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to send the test."), "error");
    } finally {
      setTesting("");
    }
  };

  // WhatsApp appears once the server is set up for it.
  const channels = CHANNELS.filter(([channel]) => channel !== "whatsapp" || ready?.whatsapp);

  return (
    <div className="settings-section notify-settings">
      <div className="settings-section-heading">
        <h3>Where to get notifications</h3>
        <p>Tick where each kind should reach you, then save.</p>
      </div>

      <table className="notify-table">
        <thead>
          <tr>
            <th scope="col">Notify me about</th>
            {channels.map(([channel, label]) => <th scope="col" key={channel}>{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {CATEGORIES.map(([category, label, hint]) => (
            <tr key={category}>
              <th scope="row">
                {label}
                <span>{hint}</span>
              </th>
              {channels.map(([channel, channelLabel]) => (
                <td key={channel}>
                  <label>
                    <input
                      type="checkbox"
                      checked={isOn(category, channel)}
                      aria-label={`${label} by ${channelLabel}`}
                      onChange={(event) => toggle(category, channel, event.target.checked)}
                    />
                  </label>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="notify-channel">
        <h4>Website</h4>
        <p>Shown in the bell at the top of the seller pages. New ones pop up within a minute.</p>
      </div>

      <div className="notify-channel">
        <h4>Device</h4>
        <DeviceNotifications onTest={() => test("device")} testing={testing} showNotice={showNotice} />
      </div>

      <div className="notify-channel">
        <h4>Mail</h4>
        <p>
          {ready?.email === false
            ? "Email is not set up on the server yet, so nothing is sent by mail."
            : "Sent to the sign-in email of every active seller and admin account."}
        </p>
        <button type="button" disabled={Boolean(testing) || ready?.email === false} onClick={() => test("email")}>
          {testing === "email" ? "Sending..." : "Send test mail"}
        </button>
      </div>

      <div className="notify-channel">
        <h4>Telegram</h4>
        {ready?.telegramBot ? (
          <TelegramConnect
            bot={ready.telegramBot}
            chat={value.telegram}
            onSave={(telegram) => onSave({ ...value, telegram })}
            onTest={() => test("telegram")}
            testing={testing}
            showNotice={showNotice}
          />
        ) : ready && (
          <p className="notify-warning">
            {ready.telegram
              ? "Telegram did not answer with the bot token saved on the server. Check the token, then reload this page."
              : "Telegram is not connected on the server yet, so nothing is sent there."}
          </p>
        )}
      </div>

      {ready?.whatsapp && (
        <div className="notify-channel">
          <h4>WhatsApp</h4>
          <div className="settings-field">
            <label htmlFor="notify-whatsapp">WhatsApp number that gets the notifications</label>
            <input
              id="notify-whatsapp"
              type="tel"
              autoComplete="tel"
              placeholder="98765 43210"
              maxLength={20}
              value={value.whatsappNumber || ""}
              onChange={(event) => onChange((current) => ({ ...current, whatsappNumber: event.target.value }))}
            />
          </div>
          <p>Leave it empty to get nothing on WhatsApp. Save before sending a test.</p>
          <button type="button" disabled={Boolean(testing)} onClick={() => test("whatsapp")}>
            {testing === "whatsapp" ? "Sending..." : "Send test WhatsApp"}
          </button>
        </div>
      )}
    </div>
  );
}
