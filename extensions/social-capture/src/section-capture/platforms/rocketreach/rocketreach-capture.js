// rocketreach-capture.js
// HOW RocketReach is captured. Which selectors are used is in rocketreach-selectors.js.
//
// Steps:
//   click "see more" buttons -> measure -> shoot. The profile card is one
//   screen of content, so nothing is scrolled to load.
registerCapture("rocketreach", {
  sections: { rocketreach_default: Engine.SECTIONS.TIMELINE },

  run: async (ctx) => {
    await Engine.clickButtons(ctx);
    await Engine.removeBefore(ctx);
    await Engine.hideStickyForContinue(ctx);
    const region = await Engine.measure(ctx);

    const slice = await Engine.chooseSlice(ctx, region);
    if (slice.nothingLeft) return slice;
    const shot = await Engine.screenshot(ctx, slice);
    return Engine.finish(ctx, slice, shot);
  }
});
