import { useCallback, useEffect, useRef, useState } from "react";

import { getDeviceKey, removeDevice, saveDevice } from "../services/sellerService";
import { getApiErrorMessage } from "../services/api";
import { currentSubscription, deviceSupport, registerWorker, toKeyBytes } from "../lib/devicePush";

const CHANGE_EVENT = "jp-device-push-change";

// The browser's own push service can be blocked by a network or a browser
// setting; then it never answers.
const PUSH_TIMEOUT_MS = 45000;
const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error("Your browser's notification service did not answer. Try again, or use another network.")),
        PUSH_TIMEOUT_MS
      );
    }),
  ]);

/**
 * Notifications on this device.
 * state: loading, on, off, blocked (refused in the browser), install
 * (iPhone: add to the Home Screen first) or unsupported.
 * turnOn() and turnOff() throw an Error with a message to show.
 */
export default function useDevicePush() {
  const [state, setState] = useState("loading");
  const [busy, setBusy] = useState(false);
  // Made ready in advance: browsers only ask for permission, and Safari
  // only subscribes, straight after a tap.
  const ready = useRef(null);

  const prepare = useCallback(() => {
    ready.current ||= Promise.all([registerWorker(), getDeviceKey()]).catch((error) => {
      ready.current = null;
      throw error;
    });
    return ready.current;
  }, []);

  useEffect(() => {
    let active = true;

    const check = async () => {
      const support = deviceSupport();
      if (support !== "ok") return support;
      if (Notification.permission === "denied") return "blocked";
      prepare().catch(() => {});
      if (Notification.permission !== "granted") return "off";
      const subscription = await currentSubscription();
      if (!subscription) return "off";
      // Tells the server again, in case it dropped this device.
      await saveDevice(subscription.toJSON());
      return "on";
    };
    const update = () =>
      check()
        .catch(() => "off")
        .then((value) => active && setState(value));

    update();
    window.addEventListener(CHANGE_EVENT, update);
    return () => {
      active = false;
      window.removeEventListener(CHANGE_EVENT, update);
    };
  }, [prepare]);

  const run = async (action, fallback) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      throw new Error(getApiErrorMessage(error, fallback));
    } finally {
      setBusy(false);
      // Every place that shows the state checks it again.
      window.dispatchEvent(new Event(CHANGE_EVENT));
    }
  };

  const turnOn = () =>
    run(async () => {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Notifications were not allowed. Allow them for this site in your browser settings.");
      }

      const [registration, { key }] = await prepare();
      const options = { userVisibleOnly: true, applicationServerKey: toKeyBytes(key) };
      const subscribe = () => withTimeout(registration.pushManager.subscribe(options));
      const subscription = await subscribe().catch(async (error) => {
        // Left over from an older key: replace it.
        const old = await registration.pushManager.getSubscription();
        if (!old) throw error;
        await old.unsubscribe();
        return subscribe();
      });
      await saveDevice(subscription.toJSON());
    }, "Unable to switch on notifications for this device.");

  const turnOff = () =>
    run(async () => {
      const subscription = await currentSubscription();
      if (!subscription) return;
      await subscription.unsubscribe();
      await removeDevice(subscription.endpoint);
    }, "Unable to switch off notifications for this device.");

  return { state, busy, turnOn, turnOff };
}
