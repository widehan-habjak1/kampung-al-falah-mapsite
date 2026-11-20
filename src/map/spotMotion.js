// A single return view per selection session, including switches between spots.
export function createSpotJourney() {
  let session = null;
  return {
    enter(mode, readView) {
      if (!session || session.mode !== mode)
        session = { mode, view: structuredClone(readView()) };
    },
    exit(mode) {
      const view = session?.mode === mode ? session.view : null;
      session = null;
      return view;
    },
    clear() {
      session = null;
    },
  };
}

/** Cancelable card motion. An obsolete close can never hide a reopened card. */
export function createDetailMotion(
  element,
  { reduced = () => false, style = (el) => getComputedStyle(el) } = {},
) {
  let animation = null,
    revision = 0;
  element.dataset.motion = "closed";
  element.setAttribute("aria-hidden", "true");
  element.inert = true;
  function cancel() {
    revision++;
    animation?.cancel();
    animation = null;
  }
  function finish(state) {
    element.dataset.motion = state;
    element.style.display = state === "closed" ? "none" : "block";
    element.inert = state === "closed";
    element.setAttribute("aria-hidden", String(state === "closed"));
  }
  function run(frames, state, end, duration) {
    cancel();
    const token = revision;
    element.dataset.motion = state;
    if (reduced() || !element.animate) {
      finish(end);
      return;
    }
    animation = element.animate(frames, {
      duration,
      easing: "cubic-bezier(.22,1,.36,1)",
      fill: "both",
    });
    const current = animation;
    current.finished
      .then(() => {
        if (token !== revision) return;
        finish(end);
        current.cancel();
        animation = null;
      })
      .catch(() => {});
  }
  return {
    open({ switching = false } = {}) {
      const state = element.dataset.motion;
      if (["open", "opening", "switching"].includes(state) && !switching)
        return;
      const start = ["closing", "opening", "switching"].includes(state)
        ? {
            opacity: style(element).opacity,
            transform: style(element).transform,
          }
        : {
            opacity: switching ? 0.65 : 0,
            transform: `translateY(${switching ? 5 : 16}px) scale(${switching ? 1 : 0.985})`,
          };
      element.style.display = "block";
      element.inert = false;
      element.setAttribute("aria-hidden", "false");
      run(
        [start, { opacity: 1, transform: "translateY(0) scale(1)" }],
        switching ? "switching" : "opening",
        "open",
        switching ? 240 : 420,
      );
    },
    close() {
      if (["closed", "closing"].includes(element.dataset.motion)) return;
      element.inert = true;
      element.setAttribute("aria-hidden", "true");
      const current = style(element);
      run(
        [
          { opacity: current.opacity, transform: current.transform },
          { opacity: 0, transform: "translateY(12px) scale(.985)" },
        ],
        "closing",
        "closed",
        240,
      );
    },
    destroy() {
      cancel();
      finish("closed");
    },
  };
}
