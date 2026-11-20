// Keep cards mounted so CSS can animate both entry and exit.
export function setLabelVisible(element, visible) {
  if (element.dataset.labelVisible === String(visible)) return;
  element.dataset.labelVisible = String(visible);
  element.setAttribute("aria-hidden", String(!visible));
  element.tabIndex = visible ? 0 : -1;
}

// Hysteresis prevents flickering between icon and card near the zoom boundary.
export function setLabelCompact(element, zoom) {
  const previous = element.dataset.labelCompact;
  const compact = element.dataset.selected === "true" ? false :
    previous == null ? zoom < 17 : zoom < (previous === "true" ? 17.1 : 16.7);
  element.dataset.labelCompact = String(compact);
  return compact;
}
