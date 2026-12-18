// linkedin-selectors.js
// WHAT to find on LinkedIn pages (the "needed divs"). HOW it is captured is in
// linkedin-capture.js. Every field is explained in registry.js.

// The middle of this ID varies between renders.
const LINKEDIN_POST_DETAIL = "[id^='expanded'][id$='FeedType_FEED_DETAIL']";
const LINKEDIN_POST_CONTENT = LINKEDIN_POST_DETAIL + " > div > div:nth-of-type(1) > div";
const LINKEDIN_COMMENT_ID = "replaceableComment_urn:li:comment:(";
const LINKEDIN_DISCUSSION = ":is(.comments-comments-list, .comments-comment-list, .comments-comment-list__container, [aria-label='Comments' i], [data-testid='comments-list'], [data-test-id='comments-list'])";
const LINKEDIN_DISCUSSION_SCOPE =
  `:is(${LINKEDIN_POST_DETAIL} ${LINKEDIN_DISCUSSION}, ${LINKEDIN_POST_DETAIL} + ${LINKEDIN_DISCUSSION})`;
const LINKEDIN_COMMENT_ROW =
  `:is([id^='${LINKEDIN_COMMENT_ID}'], .comments-comment-item, .comments-comment-entity, [data-testid='comment-item'], [data-test-id='comment-item'])`;
const LINKEDIN_LOCAL_COMMENTS =
  `:is(${LINKEDIN_POST_DETAIL}, ${LINKEDIN_DISCUSSION_SCOPE}) ${LINKEDIN_COMMENT_ROW}`;
const LINKEDIN_POST_TEXT_BUTTON =
  `${LINKEDIN_POST_CONTENT} :is(button, [role='button'], a[href]):not(:disabled, [aria-disabled='true'], [aria-haspopup]:not([aria-haspopup='false']))`;
const LINKEDIN_EXPAND_POST_TEXT = {
  tag: `${LINKEDIN_POST_TEXT_BUTTON}, ${LINKEDIN_POST_TEXT_BUTTON} *`,
  text: "^(?:(?:…|\\.\\.\\.)\\s*)?(?:see\\s+)?more$",
  match: "regex",
  visibleOnly: true,
  once: true
};
registerPlatform({
  id: "linkedin",
  label: "LinkedIn",
  match: (hostname) => /(^|\.)linkedin\.[a-z.]+$/.test(hostname),
  targets: [
    {
      id: "Profile_default",
      label: "Profile",
      startSelector: "[data-testid='lazy-column']",
      endSelector: "[data-testid='lazy-column']",
      clickBeforeCapture: [{ text: " more" }],
      skipButtonClick: ["[data-testid='carousel-children-container']"],
      removeBeforeCapture: [],
      removeAfterCapture: ["[role='toolbar']"],
      padding: { top: 10, bottom: 0, left: 10, right: 10 },
      itemsInclude: null,
      landingPageItems: null,
      photoSelect: null,
      panelSelector: null,
      unstickSelectors: null
    },
    {
      id: "section_tab_default",
      label: "Sections",
      startSelector: "[aria-label='Primary content']",
      endSelector: "[aria-label='Primary content']",
      clickBeforeCapture: [{ text: " more" }],
      skipButtonClick: null,
      removeBeforeCapture: [],
      removeAfterCapture: ["[role='toolbar']"],
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      itemsInclude: "[data-lazy-mount-id]",
      landingPageItems: null,
      photoSelect: null,
      panelSelector: null,
      unstickSelectors: null
    },
    {
      id: "related_highlights_rh",
      label: "Related Highlights",
      startSelector: LINKEDIN_POST_CONTENT + " > div:nth-of-type(1)",
      endSelector: LINKEDIN_POST_CONTENT + " > div:nth-of-type(3)",
      clickBeforeCapture: [LINKEDIN_EXPAND_POST_TEXT],
      skipButtonClick: [LINKEDIN_LOCAL_COMMENTS],
      removeBeforeCapture: [
        { selector: LINKEDIN_POST_DETAIL + " > div > div:nth-of-type(3) > div", persistent: true }
      ],
      padding: { top: 0, bottom: 0, left: 0, right: 0 }
    }
  ],
  verified: true
});
