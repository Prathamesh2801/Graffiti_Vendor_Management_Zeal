import { useEffect } from "react";

// Auto-update after a production deploy. The browser only looks for a new sw.js on a page load,
// and an installed app can stay open for days (always, on iPhone), so we also check whenever the
// app comes back to the screen, when it goes online, and every 30 minutes.
//
// The new service worker takes over by itself; the page then needs one reload to run the new
// code. That reload waits until it can't cost anyone their work: see canReload().

const CHECK_EVERY = 30 * 60 * 1000;
const IDLE = 60 * 1000; // on screen: only reload if untouched this long
const TYPING = 10 * 60 * 1000; // half-filled form / waiting for an SMS code

const holds = new Set();
let updateReady = false;
let lastTouch = -Infinity;
let lastTyped = -Infinity;
let typedOn = "";

function canReload() {
  const now = performance.now();
  if (holds.size) return false;
  if (typedOn === location.hash && now - lastTyped < TYPING) return false;
  return document.hidden || now - lastTouch > IDLE;
}

function reloadIfReady() {
  if (!updateReady || !canReload()) return;
  updateReady = false;
  location.reload();
}

/** Block the update reload (unsaved photos, upload in progress…). Returns the release function. */
export function holdUpdates() {
  const hold = {};
  holds.add(hold);
  return () => holds.delete(hold);
}

export function useHoldUpdates(active = true) {
  useEffect(() => (active ? holdUpdates() : undefined), [active]);
}

export async function initAutoUpdate() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  const touched = () => (lastTouch = performance.now());
  addEventListener("pointerdown", touched, { capture: true, passive: true });
  addEventListener("keydown", touched, true);
  addEventListener(
    "input",
    () => {
      lastTyped = performance.now();
      typedOn = location.hash;
    },
    true,
  );

  // A page opened before the deploy asks for an old chunk that is no longer on the server.
  addEventListener("vite:preloadError", (e) => {
    if (!navigator.onLine || holds.size) return;
    const last = Number(sessionStorage.getItem("chunk_reload") || 0);
    if (Date.now() - last < 30_000) return; // already tried: let the error show, don't loop
    sessionStorage.setItem("chunk_reload", Date.now());
    e.preventDefault();
    location.reload();
  });

  // The very first install also "takes over" the page, but there is nothing to update then.
  let hadWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadWorker) updateReady = true;
    hadWorker = true;
    reloadIfReady();
  });

  try {
    // updateViaCache "none": the host sends no Cache-Control, so never trust a cached sw.js.
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const check = () => {
      reloadIfReady();
      if (navigator.onLine) reg.update().catch(() => {}); // offline or mid-upload deploy: next check retries
    };
    document.addEventListener("visibilitychange", () => (document.hidden ? reloadIfReady() : check()));
    addEventListener("pageshow", (e) => e.persisted && check()); // iOS back/forward cache
    addEventListener("online", check);
    setInterval(check, CHECK_EVERY);
    setInterval(reloadIfReady, 15_000);
  } catch (err) {
    console.error("Service worker registration failed:", err);
  }
}
