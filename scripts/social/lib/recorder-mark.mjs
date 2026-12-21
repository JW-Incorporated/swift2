/* global localStorage */
// Marks every browser context our recorders open as "ours", so the site's
// analytics (apps/web/components/SiteAnalytics.tsx) does not count it as a fan.
// The key must equal RECORDER_FLAG_KEY in apps/web/lib/own-browser.ts (a test pins it).
export const RECORDER_FLAG_KEY = 'll-recorder';

function plant(key) {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // storage blocked: navigator.webdriver still marks the browser
  }
}

/** Call on a fresh context before any page opens. */
export async function markRecorder(context) {
  await context.addInitScript(plant, RECORDER_FLAG_KEY);
}
