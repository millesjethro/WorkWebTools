registerCapture("onlyfans", {
  run: async (ctx) => {
    ctx.keepFeedProgress = true;
    const { hasImage } = await Engine.sendMessageToTab(ctx.tab.id, {
      action: "hasVisibleImage",
      selector: ONLYFANS_COVER_START
    });
    if (!hasImage) {
      ctx.target = {
        ...ctx.target,
        startSelector: ONLYFANS_NO_COVER_START,
        padding: { ...ctx.target.padding, top: 10 }
      };
      ctx.captureTarget = ctx.target;
    }

    await Engine.hideStickyForContinue(ctx);
    let region = await Engine.measure(ctx);
    region = await Engine.loadAll(ctx, region, { followRegionEnd: true, maxScrolls: 120, waitMs: 750 });
    const slice = await Engine.chooseSlice(ctx, region);
    if (slice.nothingLeft) return slice;
    const shot = await Engine.screenshot(ctx, slice);
    return Engine.finish(ctx, slice, shot);
  }
});
