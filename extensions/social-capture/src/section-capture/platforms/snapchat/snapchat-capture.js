registerCapture("snapchat", {
  sections: {
    profile_default: [
      { id: "public_profile", label: "Public" },
      { id: "private_profile", label: "Private" }
    ]
  },

  run: async (ctx) => {
    const region = await Engine.measure(ctx);
    const slice = await Engine.chooseSlice(ctx, region);
    const shot = await Engine.screenshot(ctx, slice);
    return Engine.finish(ctx, slice, shot);
  }
});
