registerCapture("strava", {
  sections: {
    profile_default: Engine.SECTIONS.TIMELINE,
    related_highlights_rh: [{ id: "default", label: "Activity" }]
  },

  run: async (ctx) => {
    await Engine.removeBefore(ctx);
    let region = await Engine.measure(ctx);
    if (ctx.target.id === "profile_default") {
      region = await Engine.loadAll(ctx, region, { followRegionEnd: true, maxScrolls: 120 });
    }
    const slice = await Engine.chooseSlice(ctx, region);
    if (slice.nothingLeft) return slice;
    const shot = await Engine.screenshot(ctx, slice);
    return Engine.finish(ctx, slice, shot);
  }
});
