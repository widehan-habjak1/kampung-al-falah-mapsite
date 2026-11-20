import { test } from "node:test";
import assert from "node:assert/strict";
import { createDetailMotion, createSpotJourney } from "./spotMotion.js";

function fixture(reduced = false) {
  const animations = [];
  const element = {
    dataset: {},
    style: { display: "none" },
    inert: false,
    setAttribute(name, value) {
      this[name] = value;
    },
    animate(frames, options) {
      let resolve;
      const finished = new Promise((done) => {
        resolve = done;
      });
      const animation = {
        finished,
        cancel() {
          this.cancelled = true;
        },
        complete: resolve,
        frames,
        options,
      };
      animations.push(animation);
      return animation;
    },
  };
  return {
    element,
    animations,
    motion: createDetailMotion(element, {
      reduced: () => reduced,
      style: () => ({ opacity: "0.5", transform: "translateY(5px)" }),
    }),
  };
}
test("switching spots retains the original return camera, stored independently", () => {
  const journey = createSpotJourney();
  const original = { center: [126.91, 37.51], zoom: 15, bearing: -25 };
  journey.enter("three", () => original);
  original.center[0] = 0;
  journey.enter("three", () => ({ zoom: 18 }));
  assert.deepEqual(journey.exit("three"), {
    center: [126.91, 37.51],
    zoom: 15,
    bearing: -25,
  });
  assert.equal(journey.exit("three"), null);
  journey.enter("three", () => ({ zoom: 15 }));
  assert.equal(journey.exit("kakao"), null);
});
test("rapid open-close-open cannot let the old close hide a new spot", async () => {
  const { element, animations, motion } = fixture();
  motion.open();
  motion.close();
  assert.equal(element.dataset.motion, "closing");
  assert.equal(element.inert, true);
  motion.open();
  assert.equal(element.dataset.motion, "opening");
  assert.equal(element.inert, false);
  animations[1].complete();
  await Promise.resolve();
  assert.equal(element.style.display, "block");
  animations[2].complete();
  await Promise.resolve();
  assert.equal(element.dataset.motion, "open");
  assert.equal(element["aria-hidden"], "false");
  motion.close();
  animations[3].complete();
  await Promise.resolve();
  assert.equal(element.style.display, "none");
  assert.equal(element["aria-hidden"], "true");
});
test("clicking the same spot during entrance does not restart its card animation", () => {
  const { animations, motion } = fixture();
  motion.open();
  motion.open();
  assert.equal(animations.length, 1);
  motion.open({ switching: true });
  assert.equal(animations.length, 2);
  motion.destroy();
});
test("reduced motion opens and closes immediately without animations", () => {
  const { element, animations, motion } = fixture(true);
  motion.open();
  assert.equal(element.dataset.motion, "open");
  motion.close();
  assert.equal(element.dataset.motion, "closed");
  assert.equal(animations.length, 0);
});
