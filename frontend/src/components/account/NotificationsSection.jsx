import { useEffect, useState } from "react";

import { getNotificationPreferences, saveNotificationPreferences } from "../../services/accountService";
import { getApiErrorMessage } from "../../services/api";
import "../../styles/notification-choices.css";

const CHOICES = [
  ["offersWeb", "Offers on the website", "Coupons and offers in the bell at the top of the page."],
  ["offersEmail", "Offers by mail", "Coupons and offers sent to your email."],
];

// My Account > Notifications: what the customer wants to get.
export default function NotificationsSection() {
  const [choices, setChoices] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let active = true;
    getNotificationPreferences()
      .then((data) => active && setChoices(data))
      .catch((error) =>
        active && setMessage({ error: true, text: getApiErrorMessage(error, "Unable to load your choices.") }));
    return () => {
      active = false;
    };
  }, []);

  // Each switch is saved straight away.
  const change = async (key, on) => {
    const before = choices;
    setChoices({ ...choices, [key]: on });
    setSaving(true);
    setMessage(null);
    try {
      setChoices(await saveNotificationPreferences({ ...choices, [key]: on }));
      setMessage({ text: "Saved." });
    } catch (error) {
      setChoices(before);
      setMessage({ error: true, text: getApiErrorMessage(error, "Unable to save your choice.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="notify-choices">
      <h2>Notifications</h2>
      <p>Updates about your orders and refunds are always sent, on the website and by mail.</p>

      {choices && CHOICES.map(([key, label, hint]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={choices[key]}
            disabled={saving}
            onChange={(event) => change(key, event.target.checked)}
          />
          <span>
            <strong>{label}</strong>
            {hint}
          </span>
        </label>
      ))}

      <p role={message?.error ? "alert" : "status"} className={message?.error ? "error" : "saved"}>
        {message?.text || (!choices && "Loading...")}
      </p>
    </div>
  );
}
