const STRAVA_PROFILE_TABLE = "#athlete-profile > div:nth-of-type(3) > div:nth-of-type(2) > div:nth-of-type(3) > div:nth-of-type(1) > table";
const STRAVA_ACTIVITY = "body > div:nth-of-type(2) > div:nth-of-type(3)";

registerPlatform({
  id: "strava",
  label: "Strava",
  match: hostname => /(^|\.)strava\.com$/.test(hostname),
  targets: [
    {
      id: "profile_default",
      label: "Profile",
      startSelector: "#header-photos > div > ul",
      endSelector: "#athlete-profile",
      startAtStartElement: true,
      itemsInclude: "#main > div > div:nth-of-type(n) > #feed-entry-null",
      removeBeforeCapture: [{
        selector: `:is(${STRAVA_PROFILE_TABLE}, ${STRAVA_PROFILE_TABLE} > :is(thead, tbody, tfoot)) > tr > :is(th, td):nth-child(3)`,
        persistent: true
      }]
    },
    {
      id: "related_highlights_rh",
      label: "Related Highlights",
      startSelector: STRAVA_ACTIVITY,
      endSelector: STRAVA_ACTIVITY,
      removeBeforeCapture: [{ selector: '#pagenav, div[aria-label="Actions"]', persistent: true }]
    }
  ],
  verified: false
});
