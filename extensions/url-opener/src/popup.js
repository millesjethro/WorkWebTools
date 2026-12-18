const enabledEl = document.getElementById("enabled");
const stateText = document.getElementById("stateText");
const group = document.getElementById("group");
const stay = document.getElementById("stay");
const sw = document.getElementById("switch");

function render(s) {
  enabledEl.checked = s.enabled;
  stateText.textContent = s.enabled ? "Extension on" : "Extension off";
  group.classList.toggle("off", !s.enabled);
  stay.checked = !s.switchToTab;
  sw.checked = s.switchToTab;
}

chrome.storage.sync.get({ enabled: true, switchToTab: false }, render);

enabledEl.addEventListener("change", () => {
  chrome.storage.sync.set({ enabled: enabledEl.checked }, () =>
    chrome.storage.sync.get({ enabled: true, switchToTab: false }, render));
});
document.querySelectorAll('input[name="mode"]').forEach((r) =>
  r.addEventListener("change", () =>
    chrome.storage.sync.set({ switchToTab: sw.checked })));
