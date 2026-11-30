// Builds tools/out/contact-sheet.html from tools/out/pregen-result.json (before photo + AI render, labelled with the key you can reject).
import fs from "node:fs";
const rows = JSON.parse(fs.readFileSync(new URL("./out/pregen-result.json", import.meta.url), "utf8"));
const base = "https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/style-renders/_src/";
const cells = rows.map((r) => {
  const id = "b0000000-0000-4000-8000-000000000" + r.key.slice(0, 3);
  return `<figure><div class="pair"><img loading="lazy" src="${base}${id}/living.jpg"><img loading="lazy" src="${r.url}"></div><figcaption><b>${r.key}</b> · ${r.mode}<br>${r.title}</figcaption></figure>`;
}).join("\n");
fs.writeFileSync(new URL("./out/contact-sheet.html", import.meta.url), `<!doctype html><meta charset="utf-8"><title>Aangan visualizer: contact sheet</title>
<style>body{font:14px system-ui;margin:16px;background:#faf8f5}h1{font-size:20px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:14px}figure{margin:0;background:#fff;border:1px solid #e8e4dc;border-radius:10px;padding:8px}.pair{display:grid;grid-template-columns:1fr 2fr;gap:6px}.pair img{width:100%;height:100%;object-fit:cover;border-radius:6px}figcaption{margin-top:6px}</style>
<h1>Pre-made renders (left: original photo, right: AI concept). Tell me the keys to redo, e.g. 203:living:minimal:none</h1><main>${cells}</main>`);
console.log("contact sheet:", rows.length, "renders");
