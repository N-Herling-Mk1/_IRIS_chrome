# IRIS

A Chrome side-panel tab organizer and locator. Manifest V3, no build step.

## Features

- Lists open tabs for the current window or all windows (THIS / ALL)
- Search bar that ranks tabs by text similarity
- Current tab highlighted and pinned on top, except while searching
- CRT look with 7-segment readouts

## Install (unpacked)

1. Clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the repo folder.
4. Click the IRIS toolbar icon to open or close the panel.

After changing any file, press reload on the IRIS card in `chrome://extensions`.

## Permissions

| Permission | Used for |
|---|---|
| `tabs`, `tabGroups` | Reading and switching between open tabs |
| `sidePanel` | Hosting the panel |
| `favicon` | Site icons on the tiles |
| `storage` | Remembering the THIS / ALL setting |

## Files

| Path | Role |
|---|---|
| `manifest.json` | Extension manifest; its `key` is a public key that fixes the extension ID |
| `background.js` | Service worker; opens the panel from the toolbar icon |
| `panel.html`, `panel.css`, `panel.js` | The side panel |
| `fonts/`, `icons/` | Bundled assets |
