import { test } from "node:test";
import assert from "node:assert/strict";
import { createMapLoading } from "./mapLoading.js";
function fixture() {
  const nodes = new Map(
    [
      "map-loading",
      "root",
      "map-loading-actions",
      "map-loading-hint",
      "map-loading-retry",
      "map-loading-continue",
    ].map((id) => [
      id,
      {
        hidden: false,
        inert: false,
        attributes: {},
        events: new Map(),
        classes: new Set(),
        classList: {
          add(c) {
            nodes.get(id).classes.add(c);
          },
          remove(c) {
            nodes.get(id).classes.delete(c);
          },
        },
        setAttribute(k, v) {
          this.attributes[k] = v;
        },
        addEventListener(k, f) {
          this.events.set(k, f);
        },
        removeEventListener(k, f) {
          if (this.events.get(k) === f) this.events.delete(k);
        },
      },
    ]),
  );
  return { nodes, doc: { getElementById: (id) => nodes.get(id) } };
}
test("every mount covers the app until ready, then releases interactions and fades out", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { nodes, doc } = fixture();
  const loading = createMapLoading(doc);
  assert.equal(nodes.get("root").inert, true);
  assert.equal(nodes.get("map-loading").hidden, false);
  loading.ready();
  t.mock.timers.tick(900);
  assert.equal(nodes.get("root").inert, false);
  assert.ok(nodes.get("map-loading").classes.has("is-leaving"));
  t.mock.timers.tick(600);
  assert.equal(nodes.get("map-loading").hidden, true);
  loading.destroy();
});
test("strict-mode cleanup prevents an old mount from hiding the new loader", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { nodes, doc } = fixture();
  const old = createMapLoading(doc);
  old.ready();
  old.destroy();
  const current = createMapLoading(doc);
  t.mock.timers.tick(2000);
  assert.equal(nodes.get("root").inert, true);
  assert.equal(nodes.get("map-loading").hidden, false);
  current.ready();
  t.mock.timers.tick(1600);
  assert.equal(nodes.get("root").inert, false);
  current.destroy();
});
test("a slow/failed load offers recovery without pretending the map is ready", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { nodes, doc } = fixture();
  const loading = createMapLoading(doc);
  t.mock.timers.tick(45000);
  assert.equal(nodes.get("map-loading-actions").hidden, false);
  assert.equal(nodes.get("root").inert, true);
  nodes.get("map-loading-continue").events.get("click")();
  assert.equal(nodes.get("root").inert, false);
  loading.destroy();
});

test("mode switches reuse the cover and cancel a previous fade-out", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { nodes, doc } = fixture();
  const loading = createMapLoading(doc);
  loading.ready();
  t.mock.timers.tick(900);
  assert.equal(nodes.get("root").inert, false);
  const current = loading.start();
  t.mock.timers.tick(600);
  assert.equal(nodes.get("map-loading").hidden, false);
  assert.equal(nodes.get("root").inert, true);
  assert.equal(nodes.get("root").attributes["aria-busy"], "true");
  assert.equal(nodes.get("map-loading").classes.has("is-leaving"), false);
  loading.ready(current);
  t.mock.timers.tick(900);
  t.mock.timers.tick(600);
  assert.equal(nodes.get("map-loading").hidden, true);
  assert.equal(nodes.get("root").inert, false);
  loading.destroy();
});
test("late completion from a previous mode cannot uncover the next renderer", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { nodes, doc } = fixture();
  const loading = createMapLoading(doc);
  const old = loading.generation;
  loading.ready(old);
  const current = loading.start();
  loading.ready(old);
  t.mock.timers.tick(2000);
  assert.equal(loading.active, true);
  assert.equal(nodes.get("root").inert, true);
  assert.equal(nodes.get("map-loading").hidden, false);
  loading.ready(current);
  t.mock.timers.tick(900);
  t.mock.timers.tick(600);
  assert.equal(loading.active, false);
  loading.start();
  assert.equal(nodes.get("map-loading-actions").hidden, true);
  loading.failed();
  assert.equal(nodes.get("map-loading-actions").hidden, false);
  nodes.get("map-loading-continue").events.get("click")();
  assert.equal(nodes.get("root").inert, false);
  loading.destroy();
});
