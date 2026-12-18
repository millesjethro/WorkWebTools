const SNAPCHAT_PROFILE = "html > body > div:nth-of-type(2) > div:nth-of-type(1) > main > section";
const SNAPCHAT_PRIVATE_CARD = SNAPCHAT_PROFILE + " > div > div:nth-of-type(1)";

registerPlatform({
  id: "snapchat",
  label: "Snapchat",
  match: hostname => /(^|\.)snapchat\.com$/.test(hostname),
  targets: [{
    id: "profile_default",
    label: "Profile",
    startSelector: {
      public_profile: SNAPCHAT_PROFILE + " > header",
      private_profile: SNAPCHAT_PRIVATE_CARD
    },
    endSelector: {
      public_profile: SNAPCHAT_PROFILE + " > div",
      private_profile: SNAPCHAT_PRIVATE_CARD
    }
  }],
  verified: false
});
