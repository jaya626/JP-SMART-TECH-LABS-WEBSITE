/* Runs before the page paints: applies the saved (or system) theme so
   there is no flash, then loads the web fonts without blocking rendering.
   Kept as a file (not inline) so the Content-Security-Policy can forbid inline scripts. */
(function () {
  var root = document.documentElement;
  try {
    var saved = localStorage.getItem("jp-theme");
    var dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", dark ? "dark" : "light");
  } catch (e) {
    root.setAttribute("data-theme", "light");
  }

  // Home page: start loading the printer picture before the app's own files.
  if (location.pathname === "/") {
    var upright = window.matchMedia("(max-width: 820px), (max-aspect-ratio: 1/1)").matches &&
      !window.matchMedia("(max-height: 680px) and (min-aspect-ratio: 5/4)").matches;
    var poster = document.createElement("link");
    poster.rel = "preload";
    poster.as = "image";
    poster.href = "/images/hero-poster-" + root.getAttribute("data-theme") + (upright ? "-phone" : "") + ".webp";
    document.head.appendChild(poster);
  }

  var fonts = document.createElement("link");
  fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap";
  document.head.appendChild(fonts);
})();
