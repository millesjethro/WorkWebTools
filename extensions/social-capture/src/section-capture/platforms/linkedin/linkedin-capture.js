// linkedin-capture.js
// HOW LinkedIn is captured. Which selectors are used is in linkedin-selectors.js.
//
// Steps:
//   Profile: click "...more" (skipping carousels) -> remove clutter ->
//   measure -> shoot.
//   Sections: remove clutter -> measure -> scroll to load everything
//   (clicking "...more" on the way) -> shoot.
//   Related Highlights: hide comments, expand the post text, and capture the post.

function linkedInPostId(url) {
  const pathname = new URL(url).pathname.replace(/%3a/gi, ":");
  const post = /^\/posts\/[^/]+-(?:ugcPost|activity|share)-(\d+)(?=-|\/?$)/i.exec(pathname);
  const update = /^\/feed\/update\/urn:li:(?:ugcPost|activity|share):(\d+)\/?$/i.exec(pathname);
  return post?.[1] || update?.[1];
}

function linkedInCommentRoots(id) {
  // The first number identifies the post. The second identifies each comment.
  return ["ugcPost", "activity", "share"]
    .map(type => `[id^='${LINKEDIN_COMMENT_ID}${type}:${id},'][id$=')']`).join(", ");
}

registerCapture("linkedin", {
  sections: {
    Profile_default: Engine.SECTIONS.TIMELINE,
    related_highlights_rh: [{ id: "no_comments", label: "Post" }]
  },

  run: async (ctx) => {
    const isPost = ctx.target.id === "related_highlights_rh";
    const loadsEverything = ctx.target.id === "section_tab_default";
    if (isPost) {
      const postId = linkedInPostId(ctx.tab.url);
      ctx.target = {
        ...ctx.target,
        removeBeforeCapture: [
          ...ctx.target.removeBeforeCapture,
          {
            selector: postId ? `${linkedInCommentRoots(postId)}, ${LINKEDIN_LOCAL_COMMENTS}` : LINKEDIN_LOCAL_COMMENTS,
            persistent: true
          }
        ]
      };
      ctx.captureTarget = ctx.target;
    }

    if (!loadsEverything && !isPost) await Engine.clickButtons(ctx);
    await Engine.removeBefore(ctx);
    await Engine.hideStickyForContinue(ctx);
    if (isPost) await Engine.clickButtons(ctx);
    let region = await Engine.measure(ctx);
    if (loadsEverything) region = await Engine.loadAll(ctx, region);
    const slice = await Engine.chooseSlice(ctx, region);
    if (slice.nothingLeft) return slice;
    const shot = await Engine.screenshot(ctx, slice);
    return Engine.finish(ctx, slice, shot);
  }
});
