// Makes a quick contact sheet per folder in images/ so each photo can be reviewed. node tools/sheet-mine.cjs
const sharp = require("../nestly-web/node_modules/sharp"), fs = require("fs"), path = require("path");
(async () => {
  const root = path.join(__dirname, "..", "images"), out = path.join(__dirname, "out", "mine"); fs.mkdirSync(out, { recursive: true });
  for (const d of fs.readdirSync(root)) {
    const p = path.join(root, d); if (!fs.statSync(p).isDirectory()) continue;
    const files = fs.readdirSync(p).filter((f) => !f.startsWith("."));
    const W = 400, H = 320, cols = 3, rows = Math.ceil(files.length / cols), comps = [];
    for (let i = 0; i < files.length; i++) {
      const b = await sharp(path.join(p, files[i])).rotate().resize(W - 8, H - 30, { fit: "inside" }).jpeg().toBuffer();
      const x = (i % cols) * W + 4, y = Math.floor(i / cols) * H + 4;
      comps.push({ input: b, left: x, top: y });
      comps.push({ input: Buffer.from(`<svg width="${W}" height="24"><text x="4" y="16" font-size="15" font-family="Arial">${files[i].replace(/&/g, "")}</text></svg>`), left: (i % cols) * W, top: Math.floor(i / cols) * H + H - 26 });
    }
    await sharp({ create: { width: W * cols, height: H * rows, channels: 3, background: "#fff" } }).composite(comps).jpeg({ quality: 80 }).toFile(path.join(out, d.trim().replace(/ /g, "_") + ".jpg"));
  }
})();
