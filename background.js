// IRIS v2.0 - service worker: toolbar icon opens the side panel.
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    .catch((e) => console.error("[IRIS] setPanelBehavior failed:", e));
  // v2.0 drops the embedded rail: clear its leftover state from older builds
  chrome.storage.local.remove("railOn");
  chrome.storage.session.clear();
});
