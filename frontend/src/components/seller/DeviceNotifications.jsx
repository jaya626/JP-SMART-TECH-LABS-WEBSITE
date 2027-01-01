import useDevicePush from "../../hooks/useDevicePush";

const TEXT = {
  loading: "Checking this device...",
  on: "On for this device. Notifications show here even when the site is closed.",
  off: "Off for this device. Turn it on to get notifications here even when the site is closed.",
  blocked:
    "Notifications are blocked for this site. Open the site settings in your browser (or the app's settings on your phone), allow notifications, then reload this page.",
  install:
    "On iPhone and iPad, first add this site to your Home Screen: open it in Safari, tap Share, then Add to Home Screen. Open it from the new icon, log in and come back here.",
  unsupported: "This browser can't show notifications from websites. Try Chrome, Edge, Firefox or Safari.",
};

// Settings > Notifications > Device.
export default function DeviceNotifications({ onTest, testing, showNotice }) {
  const { state, busy, turnOn, turnOff } = useDevicePush();

  const change = async (action, done) => {
    try {
      await action();
      showNotice(done);
    } catch (error) {
      showNotice(error.message, "error");
    }
  };

  return (
    <>
      <p className={state === "blocked" ? "notify-warning" : undefined}>{TEXT[state]}</p>
      {(state === "on" || state === "off") && (
        <div className="notify-buttons">
          {state === "off" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => change(turnOn, "Notifications are on for this device.")}
            >
              {busy ? "Turning on..." : "Turn on for this device"}
            </button>
          ) : (
            <>
              <button type="button" disabled={Boolean(testing) || busy} onClick={onTest}>
                {testing === "device" ? "Sending..." : "Send test notification"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => change(turnOff, "Notifications are off for this device.")}
              >
                Turn off
              </button>
            </>
          )}
        </div>
      )}
      <p>Turn it on once on every phone and computer you use. Logging out turns it off on that device.</p>
    </>
  );
}
