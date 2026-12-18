// Run from repository root in a browser via Vite to refresh Blender textures.
export async function mosqueTextures() {
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = 512;
  c.height = 512;
  g.fillStyle = "#c49d85";
  g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 16; r++)
    for (let i = -1; i < 8; i++) {
      const x = i * 64 + (r % 2) * 32,
        y = r * 32;
      g.fillStyle = "#793d33";
      g.fillRect(x, y, 62, 30);
      g.fillStyle = ["#ab5947", "#b96b52", "#a85842", "#aa604b", "#b5634a"][
        (r * 17 + ((i + 8) % 8) * 13 + r * r) % 5
      ];
      g.fillRect(x + 1, y, 61, 27);
      g.fillStyle = "#d89171";
      g.fillRect(x + 1, y, 61, 2);
    }
  const brick = c.toDataURL();
  c.width = 1536;
  c.height = 256;
  const grd = g.createLinearGradient(0, 0, 1536, 0);
  grd.addColorStop(0, "#21598a");
  grd.addColorStop(1, "#39aca5");
  g.fillStyle = grd;
  g.fillRect(0, 0, 1536, 256);
  g.fillStyle = "#19486b";
  for (let i = 0; i < 76; i++) {
    const y = 220 + Math.sin(i * 13) * 11;
    g.fillRect(i * 21, y, 22, 55);
    if (i % 7 === 0) {
      g.beginPath();
      g.arc(i * 21, y, 19, Math.PI, 2 * Math.PI);
      g.fill();
      g.fillRect(i * 21 - 2, y - 32, 4, 17);
    }
  }
  g.lineWidth = 4;
  g.strokeStyle = g.fillStyle = "#fff8e3";
  g.strokeRect(5, 5, 1526, 246);
  g.textAlign = "center";
  g.font = "bold 94px Georgia";
  g.fillText("MASJID AL-FALAH SEOUL", 760, 119, 962);
  g.fillRect(280, 129, 960, 4);
  g.font = "bold 33px Arial";
  g.fillText("MERAJUT UKHUWAH ISLAMIYAH MENUJU JANNAH", 760, 172, 956);
  g.font = "100px serif";
  g.fillText("الفلاح", 134, 150, 175);
  const logo = new Image();
  logo.src = "/assets/ikmi.png";
  await logo.decode();
  g.beginPath();
  g.arc(1386, 115, 87, 0, Math.PI * 2);
  g.clip();
  g.fill();
  g.drawImage(logo, 1299, 28, 174, 174);
  return { brick, sign: c.toDataURL() };
}

// Original KAF artwork based on the white entrance on Singil-ro 60da-gil.
export async function annexTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1536;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fafaff";
  g.fillRect(0,0,1024,1536);
  const logo = new Image();
  logo.src = "/assets/ciss.jpg";
  await logo.decode();
  g.drawImage(logo,775,60,224,224);
  const ink = "#18354e";
  g.textAlign = "center";
  g.fillStyle = ink;
  g.font = "italic 98px Georgia";
  g.fillText("Masjid Al-Falah",428,168,650);
  g.font = "24px Georgia";
  g.fillText("My success is only by Allah. (Qur’an 11:88)",428,225,560);
  g.font = "21px sans-serif";
  g.fillText("나의 성공은 오직 하나님으로부터 온 것입니다",428,262,548);
  g.strokeStyle = "#42638c";
  g.lineWidth = 3;
  for (const sign of [1,-1]) {
    g.save();
    if (sign < 0) { g.translate(1024,0); g.scale(-1,1); }
    g.beginPath();
    g.moveTo(0,0); g.lineTo(105,0); g.lineTo(0,290);
    g.moveTo(0,440); g.lineTo(335,440);
    g.bezierCurveTo(235,570,55,590,0,834);
    g.moveTo(0,1310); g.lineTo(0,1536); g.lineTo(160,1536);
    g.clip();
    for (let x=0;x<360;x+=44) for(let y=0;y<1580;y+=44) {
      g.strokeRect(x-16,y-16,32,32);
      g.save(); g.translate(x,y); g.rotate(Math.PI/4);
      g.strokeRect(-16,-16,32,32); g.restore();
    }
    g.restore();
  }
  g.font = "bold 92px serif";
  for (const x of [166,858]) {
    g.save();
    g.translate(x,990);
    g.rotate(-.42);
    g.fillText("اقرأ",0,24,124);
    g.strokeStyle = ink;
    g.lineWidth = 8;
    g.beginPath();
    g.ellipse(0,0,91,60,0,0,Math.PI*1.64);
    g.stroke();
    g.restore();
  }
  g.fillStyle = ink;
  g.fillRect(326,446,372,94);
  g.fillStyle = "white";
  g.font = "28px serif";
  g.fillText("입구 / Entrance / Pintu Masuk",512,507,343);
  return canvas.toDataURL();
}
