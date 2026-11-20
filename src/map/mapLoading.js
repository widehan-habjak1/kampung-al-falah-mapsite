/** Reusable cover for first load and every renderer transition. */
export function createMapLoading(doc = document) {
  const overlay = doc.getElementById("map-loading");
  const app = doc.getElementById("root");
  if (!overlay || !app)
    return {
      start() {},
      ready() {},
      failed() {},
      destroy() {},
      get active() {
        return false;
      },
    };
  let disposed = false,
    finished = true,
    generation = 0;
  let started, slow, leaving, removed;
  const actions = doc.getElementById("map-loading-actions");
  const hint = doc.getElementById("map-loading-hint");
  function clearTimers() {
    clearTimeout(slow);
    clearTimeout(leaving);
    clearTimeout(removed);
    slow = leaving = removed = undefined;
  }
  function failed() {
    if (disposed || finished) return;
    clearTimeout(leaving);
    leaving = undefined;
    hint.textContent =
      "Peta masih membutuhkan waktu. Kamu bisa mencoba lagi atau membuka tampilan yang sudah tersedia.";
    actions.hidden = false;
  }
  function start() {
    if (disposed) return;
    clearTimers();
    generation++;
    finished = false;
    started = performance.now();
    overlay.hidden = false;
    overlay.classList.remove("is-leaving");
    app.inert = true;
    app.setAttribute("aria-busy", "true");
    actions.hidden = true;
    hint.textContent = "Sebentar lagi, kita sampai di kampung.";
    slow = setTimeout(failed, 30000);
    return generation;
  }
  function reveal() {
    if (disposed || finished) return;
    finished = true;
    clearTimeout(slow);
    app.inert = false;
    app.setAttribute("aria-busy", "false");
    overlay.classList.add("is-leaving");
    const current = generation;
    removed = setTimeout(() => {
      if (!disposed && current === generation) overlay.hidden = true;
    }, 550);
  }
  const retry = () => location.reload();
  doc.getElementById("map-loading-retry").addEventListener("click", retry);
  doc.getElementById("map-loading-continue").addEventListener("click", reveal);
  start();
  return {
    start,
    failed,
    get active() {
      return !disposed && !finished;
    },
    get generation() {
      return generation;
    },
    ready(current = generation) {
      if (disposed || finished || leaving || current !== generation) return;
      leaving = setTimeout(
        () => {
          leaving = undefined;
          if (current === generation) reveal();
        },
        Math.max(0, 850 - (performance.now() - started)),
      );
    },
    destroy() {
      disposed = true;
      clearTimers();
      doc
        .getElementById("map-loading-retry")
        .removeEventListener("click", retry);
      doc
        .getElementById("map-loading-continue")
        .removeEventListener("click", reveal);
    },
  };
}
