/**
 * Sample Negar plugin demonstrating the ADR-0004 pure Deck IR contract.
 * Explicitly load with: `negar build slides.md --plugin ./examples/plugins/badge-plugin.mjs`
 * Note: frontmatter `plugins:` is always ignored for security.
 */
export default {
  id: "negar-sample-badge",
  version: "1.0.0",
  directives: {
    badge(ctx) {
      const label = (ctx.body.trim() || ctx.arg.trim() || "Note").slice(0, 120);
      const tone = (ctx.attrs.tone || "primary").toLowerCase();
      const color = tone === "accent" ? "#B45309" : tone === "danger" ? "#DC2626" : "#6D4AFF";
      return {
        elements: [
          {
            id: ctx.makeId("plugin-badge"),
            kind: "text",
            color,
            bold: true,
            fontSizePt: 18,
            paragraphs: [
              {
                id: ctx.makeId("plugin-badge-p"),
                dir: ctx.direction,
                spans: [{ text: `◆ ${label}` }],
              },
            ],
            location: ctx.location,
          },
        ],
      };
    },
  },
};
