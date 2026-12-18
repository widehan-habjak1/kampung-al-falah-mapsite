// Run in a browser with a canvas to regenerate the two PKAF texture sheets.
export function singilAtlas(mask) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const g = canvas.getContext("2d");
  function rect(x, y, w, h, c, lit = false) {
    g.fillStyle = mask ? (lit ? "#fff" : "#000") : c;
    g.fillRect(x, y, w, h);
  }
  rect(0, 0, 2048, 2048, "#efe5ce");
  ["#b97459", "#985c4b", "#ce9681", "#dfcfb8"].forEach((tone, i) => {
    const x = (i % 2) * 768,
      y = (i >> 1) * 768;
    rect(x, y, 768, 768, tone);
    for (let row = 0; row < 96; row++) {
      rect(x, y + row * 8, 768, 0.75, "#f2e2cb87");
      for (let j = (row % 2) * 10; j < 768; j += 20)
        rect(x + j, y + row * 8, 1, 8, "#f2e2cb70");
    }
  });
  [
    "#729987",
    "#46809a",
    "#919690",
    "#757981",
    "#eedabe",
    "#364959",
    "#e3b344",
    "#b5684b",
    "#6d964f",
    "#98b966",
    "#545c5e",
    "#b2b5aa",
  ].forEach((c, i) => rect(i * 128, 1580, 128, 128, c));
  for (let kind = 0; kind < 3; kind++)
    for (let on = 0; on < 2; on++) {
      const x = 1536 + on * 256,
        y = kind * 256,
        cols = [2, 3, 2][kind];
      rect(x, y, 256, 256, "#e6ddc9");
      rect(x + 5, y + 5, 246, 239, "#344954");
      for (let i = 0; i < cols; i++) {
        const a = x + 10 + (i * 240) / cols,
          w = 240 / cols - 6;
        rect(a, y + 12, w, 224, i % 2 ? "#477283" : "#5f8894", on);
        rect(a, y + 12, w, 61, "#82a7aa", on);
        rect(a, y + 70, w, 6, "#364959");
        rect(a + 3, y + 12, 3, 222, "#acc8bf", on);
        if (kind === 2) {
          rect(a, y + 170, w, 65, "#35505c");
          rect(a + (i ? 6 : w - 10), y + 110, 6, 42, "#e7d5a9");
        }
      }
      rect(x + 5, y + 247, 246, 6, "#b5aa99");
    }
  return canvas.toDataURL();
}
