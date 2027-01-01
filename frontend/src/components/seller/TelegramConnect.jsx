import { useState } from "react";

import { connectTelegram } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";

// Telegram returns this code with the chat it was opened from.
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Connects the seller's Telegram chat to the store's bot.
 * chat: { chatId, name } or null; onSave(chat) stores it.
 */
export default function TelegramConnect({ bot, chat, onSave, onTest, testing, showNotice }) {
  const [code] = useState(newCode);
  const [busy, setBusy] = useState(false);

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to connect Telegram."), "error");
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    run(async () => {
      const found = await connectTelegram(code);
      await onSave(found);
      showNotice(`Telegram connected to ${found.name}.`);
    });

  const disconnect = () =>
    run(async () => {
      await onSave(null);
      showNotice("Telegram disconnected.");
    });

  if (chat) {
    return (
      <>
        <p>Sent to {chat.name} on Telegram.</p>
        <div className="notify-buttons">
          <button type="button" disabled={Boolean(testing) || busy} onClick={onTest}>
            {testing === "telegram" ? "Sending..." : "Send test Telegram"}
          </button>
          <button type="button" disabled={busy} onClick={disconnect}>Disconnect</button>
        </div>
      </>
    );
  }

  return (
    <>
      <ol>
        <li>Open the bot and press Start in Telegram.</li>
        <li>Come back here and press Finish connecting.</li>
      </ol>
      <div className="notify-buttons">
        <a href={`https://t.me/${bot}?start=${code}`} target="_blank" rel="noreferrer">Open the bot</a>
        <button type="button" disabled={busy} onClick={connect}>
          {busy ? "Connecting..." : "Finish connecting"}
        </button>
      </div>
    </>
  );
}
