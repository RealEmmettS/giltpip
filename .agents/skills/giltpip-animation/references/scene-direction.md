# Art direction and the ten-scene score

## What visitors came to see

Giltpip is a fictional software and search studio with a stake in its partners’ growth. The story makes that idea literal. A graft takes hold, fruit changes hands, and another tree grows. Use short editorial copy that can sit still long enough to read while the painting does the explaining. When extending the site, look through the entire scroll and inspect adjacent frames around an exchange. A screenshot of the destination can tell you very little about how the visitor got there.

The initial studio pitch included a hero partnership CTA, a persistent Apply button and chapter jumps. Those were removed once it was clear they led visitors past the animation to a mock form. Keep the masthead quiet, the four chapter marks informational, and the down arrow a scroll cue. Preserve the controls that act on the current scene, native keyboard and touch scrolling, the visible focus treatment, and the static reduced-motion reading layout. The form validates locally and shows a receipt in the browser. Its letterhead belongs in the illustrated application scene. [Navigation change](https://github.com/RealEmmettS/giltpip/commit/82812e3)

## Match the painting and the page

- Start from the neighboring finished plate. Carry over its light direction, surface grain, scale and perspective. The world combines a monumental hammered-gold pear, classical figures in draped cloth, marble, orchard foliage, engraved construction studies and warm paper. Reuse the local art for a changing view of the same subject. The worn marks on the pear are how the eye recognizes it through the exchange.
- Use the existing CSS tokens. Sky blue `#18567c`, ivory `#faf8ee` and ink `#201e18` belong to the frame. Instrument Serif and its italic carry headlines, DM Sans carries supporting text, and compact monospace labels mark chapters and captions. Leave clear space for type, especially beside the cover monument and the astronomer. On a phone, compose for the narrower frame and stack the form.
- Read the journey as four chapters across ten overlapping scenes. The cinema layout uses 5,350vh on desktop and 7,300vh at the mobile breakpoint. The browser’s scroll position drives the story. In `app.js`, `p` is progress through the whole journey and `q` is progress through one scene. Use `intervals` for overlaps and `stops` for inspection positions. Durations differ by scene so an exchange of weight gets more time than a text reveal. [Layout and typography](../../../../styles.css) · [Scene markup](../../../../index.html) · [Scroll renderer](../../../../app.js)

## Where to look in a working checkout

These are sample global `p` values. Some scenes overlap at the same position. Look for the named action on both sides of the sample.

| Scene | Sample | What carries the story |
|---|---|---|
| Cover · `#top` | 0 | The monument anchors the right side. The polisher leans and wipes, the pourer tips her ewer, and the witness dabs with a separate rhythm. Stationary patches of the original hammered texture catch light just after the cloth clears them. |
| Graft · `#model` | .059 | One hand braces while the other pinches the thread. The cord’s endpoints follow the fingers and the knot. Slack diminishes with tension, then the scion and leaves settle. See `graft`. |
| Pick · `#harvest` | .116 | Let the fruit load the painted twig. The harvesting fingers close while fruit and stem still move together. The twig recoils at release. See `registerPickedFruit`. |
| Split · `#share` | .16539 | The receiving palm passes behind the same fruit, the thumbs settle on its rind, then the cut faces turn into view. The pip drops into the opening and the seedling unfolds. The next camera move uses a point on a real leaf’s midrib and its blade contour to reveal the workshop. See `poseHandoff`, `germinate` and `poseLeafPassage`. |
| Workshop · `#work` | .27 to .38 | Descend the tall scaffold plate. Engraving gives way to gilding in patches, the mallet recoils, the hoist wheel turns with the length of rope hauled, and the architect lifts the sheet in both hands. The camera follows that sheet. See `renderWork`, `holdingPose` and `workshopPose`. |
| Drawing · `#terms` | .38 to .475 | Register the close-up to the sheet’s four corners. Hold the miniature workers in their engraved poses while the ink clears. Tip the model toward plan view around a common camera, with the fruit, crown, figures and bed at their own heights. The visitor can tilt the settled study. See `projectPage`, `renderDrawing` and `poseModel`. |
| Pruning · `#fit` | .555 | Both painted hands follow the handles. The blades pivot on one rivet and cross the wood before the cut tip falls. Scrub backward through the cut and check the fibre joins. See `prune`. |
| Canopy and questions · `#questions` | .643 to .739 | Five cards step through the canopy. A card’s leader follows its own fruit, even as the bough settles. The arrows move one question at a time. A foreground cloud crosses into the application. See `canopy` and `renderCards`. |
| Application · `#apply` | .846 | Give the astronomer, constellation and ruled form separate space. The gaze and fingertip follow stars on the chart. Project the target into the actor’s coordinates so a narrow viewport still gives the gesture a subject. See `pointStars`. |
| Finale · `#end` | .968 | Two gardeners frame the tree. Both watering hands stay on the can. Water issues from the moving spout and the last of it falls after the can levels. Across the tree the secateurs close and release on their own beat. Let this small action continue while the visitor rests. See `canPose`, `tend` and `shower`. |

## A transition for a new scene

Choose something for the eye to follow across the boundary. It might be the same pear, the edge of a leaf, a sheet of paper or a bank of cloud. Mark that point in the outgoing art and locate it in the incoming composition at desktop and phone sizes. Build the overlap around it. Grain or dust masks work for atmospheric entries. For the paper zoom, the held sheet itself covers the viewport. Let the hands and page margins travel out of frame before revealing the miniature.

Keep a readable still for first paint. Decode the necessary parts together, then apply the current scroll pose when they are ready. If the visitor reverses while a scene loads, the decoded art should appear at the new position. Use the existing `warm`, `invalidatePaint`, idle-scene gating and `.reading` paths as examples. [Scene renderer](../../../../app.js) · [Puppet loader](../../../../puppets.js)
