const ONLYFANS_PROFILE = "#content > div:nth-of-type(1) > div:nth-of-type(1) > div";
const ONLYFANS_PROFILE_HEADER = ONLYFANS_PROFILE + " > div:nth-of-type(2) > div";
const ONLYFANS_COVER_START = ONLYFANS_PROFILE_HEADER + " > div:nth-of-type(1)";
const ONLYFANS_NO_COVER_START = ONLYFANS_PROFILE_HEADER + " > div:nth-of-type(2)";
const ONLYFANS_FEED = ONLYFANS_PROFILE + " > div:nth-of-type(3) > div:nth-of-type(2)";
const ONLYFANS_POST_LIST = ONLYFANS_FEED + " > div > div:nth-of-type(1) > div:nth-of-type(1)";
const ONLYFANS_POSTS = ONLYFANS_POST_LIST + " > div:nth-of-type(n+2)";

registerPlatform({
  id: "onlyfans",
  label: "OnlyFans",
  match: (hostname) => /(^|\.)onlyfans\.com$/.test(hostname),
  targets: [
    {
      id: "profile_default",
      label: "Profile",
      startSelector: ONLYFANS_COVER_START,
      endSelector: [ONLYFANS_FEED, ONLYFANS_NO_COVER_START, ONLYFANS_COVER_START],
      removeAfterCapture: [
        { selector: ONLYFANS_PROFILE + " > div:nth-of-type(1)", persistent: true }
      ],
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      itemsInclude: ONLYFANS_POSTS
    }
  ],
  verified: false
});
