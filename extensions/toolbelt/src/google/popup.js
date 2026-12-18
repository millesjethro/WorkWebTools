(() => {
  const button = document.getElementById("mapsReviewToggle");
  const status = document.getElementById("mapsReviewStatus");
  let enabled = false;

  function render() {
    button.setAttribute("aria-pressed", String(enabled));
    button.classList.toggle("btn-on", enabled);
    button.textContent = enabled ? "Maps Review Dates: On" : "Maps Review Dates: Off";
  }

  chrome.storage.local.get({ toolbeltMapsReviewDates: true }, (settings) => {
    enabled = settings.toolbeltMapsReviewDates;
    render();
    button.disabled = false;
  });

  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "";
    try {
      await chrome.storage.local.set({ toolbeltMapsReviewDates: !enabled });
      enabled = !enabled;
      render();
    } catch {
      status.textContent = "Could not save the Maps Review Dates setting.";
    } finally {
      button.disabled = false;
    }
  });
})();
