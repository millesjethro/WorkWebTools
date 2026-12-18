# Toolbelt 1.2.9

Six tools in one Chrome/Chromium Manifest V3 extension: Translate, Delete,
Items, Source, Width, and Link Shower.

[Download Toolbelt 1.2.9 ZIP](https://raw.githubusercontent.com/millesjethro/SDC---TOOLS/main/Toolbelt-1.2.9.zip)

## Credits

- Toolbelt extension — Milles Jethro D Del Rosario
- Google Review Timestamp — Darel Tamayo Miranda

## Install or update

1. Extract this ZIP into a permanent folder.
2. Open chrome://extensions and enable Developer mode.
3. Choose Load unpacked and select the extracted folder containing manifest.json.
   To update an existing unpacked Toolbelt, replace its files in the same folder
   and click Reload on its extension card to retain Toolbelt's saved settings.
4. Refresh existing web tabs so the updated page scripts can load.
5. Disable the standalone Link Shower extension to avoid duplicate tooltips.

Standalone Link Shower settings do not transfer automatically between extension IDs.
Open Toolbelt's Links tab to choose your preferences.

## Tools

- Google: toggle exact Google Maps review dates. Matched reviews show the Created date. When a review was edited, click its date to switch between Created and Edited. The Response date appears beside the owner’s reply. In Gmail, the Maps pin at the bottom of the side panel glows green when Gmail returns a contributor ID and red when Gmail identifies the email without an ID. Click the green pin to open the contact’s Maps reviews. Each new Gmail contact lookup resets the pin to gray for at least one second. The To field does not affect the pin. The last lookup clears after three minutes without a new lookup.
- Google, Search & Photo Tools, and Links appear in the popup on Google, Facebook, and Social Media Report Builder domains, respectively.

- Rocket Grabber: search RocketReach and open the first matching SignalHire profile from a LinkedIn profile. If SignalHire has no match or the lookup fails, open its Candidates page. On RocketReach’s /person page with a link query parameter, the floating Grab and Redirect button opens the profile from the result card.

- Search & Photo Tools: search a Facebook profile across all years or open one result tab per selected year. Copy the current media’s post-view URL or open it in a new tab (Single Post also appears as a floating button, bottom-right).

- Translate: choose a language, translate a page, translate clicked elements,
  or edit text. Escape stops interactive modes.
- Delete: remove single or matching elements, undo the last deletion, or stop.
  These are temporary page changes; reloading restores the original page.
- Items: count Pinterest Pins or Facebook photos, Reels, or posts. Post scanning
  has a configurable cap. Sites can change their markup and break these collectors.
- Source: fetch the current URL's HTML and copy or download it as UTF-8 text.
  If the request fails, Copy uses the loaded page's HTML and reports the fallback.
  Loaded page HTML can include changes made by page scripts.
  Copy removes “Philippines” and “Philippine” and changes “.com.ph” to “.com”.
  A warning flags remaining matches after cleanup. Save keeps the original HTML.
- Width: set a centered maximum width from 200 to 10000 pixels. Reset restores
  the original inline maximum width and side margins, including priorities.
- Links: Link Shower shows destinations on hover with Hold, Tap, or Always mode;
  a configurable trigger key, and page or metadata-card previews for external links.
  Includes link counts and an enable/disable switch.
  Escape dismisses the current tooltip; typing in fields does not activate it.

Toolbelt remembers the last selected tab. Keyboard shortcuts can be changed at
chrome://extensions/shortcuts: Ctrl+Shift+Z (copy source), Ctrl+Shift+Q (save
source), Ctrl+Shift+D (single delete), Ctrl+Shift+S (scan items).

## Permissions and network behavior

Page access supports link tooltips and tools on the sites you visit. Storage
keeps preferences locally, scripting operates on the active page, and downloads
saves source files. Translation sends page text to Google's Translate endpoint.
Link previews contact destination sites; metadata-card fetches omit cookies.
Live page previews may use the browser's normal cookie behavior. Use preview
settings to choose a preview style, or disable Link Shower with its switch.

As in the supplied Link Shower, declarativeNetRequest removes frame-blocking
response headers only for subframes initiated by this extension's preview page.
Embedded previews are sandboxed. Some sites still cannot be previewed, especially
sites requiring sign-in or blocking embedded views. Chrome internal pages, the
Chrome Web Store, and other restricted pages cannot run these page tools.
File URLs require Chrome's separate Allow access to file URLs setting.

## Changes in 1.1.0

- Integrated Link Shower as the sixth hub tab, with namespaced messages, settings,
  and scoped styles to avoid conflicts with other Toolbelt tools.
- Added enable switch, Escape dismissal, reliable preview timeout handling,
  bounded image loading, request deduplication, and safer metadata decoding.
- Fixed source saving for Manifest V3 service workers (removed FileReader).
  Copy/save now report success or failure instead of optimistic confirmation.
- Width reset restores original styles rather than deleting them. Width values
  are checked both in the popup and service worker.
- Added visible keyboard focus and remembered hub-tab selection.

## Validation

JavaScript syntax and manifest resource references checked. Automated Chromium
checks with mocked extension APIs cover all six popup tabs, preferences, trigger
key capture, counts, layout, width validation, copy/save error feedback, hover
activation, Escape, and unrelated storage updates. Regression checks cover width
style restoration and UTF-8 download generation. Full unpacked-extension loading
was blocked by this environment's browser policy, so real extension permissions,
live translation, third-party previews, and current Pinterest/Facebook collectors
still need a check in your browser after installation.
