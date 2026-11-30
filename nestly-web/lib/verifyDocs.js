// The visible step-by-step document check (DEMO verification, not a legal check). Runs in the browser.
// Privacy: text read from a PDF is used only inside this function and then dropped. We keep ONLY pass / fail / manual results.
const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
export const OK_TYPES = ["application/pdf", "image/jpeg", "image/png"], MAX = 10 * 1024 * 1024;

function loadPdfJs() {
  return new Promise((res, rej) => {
    if (window.pdfjsLib) return res(window.pdfjsLib);
    const s = document.createElement("script"); s.src = PDFJS; s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER; res(window.pdfjsLib); }; s.onerror = () => rej(new Error("pdf.js")); document.head.appendChild(s);
  });
}
async function pdfText(file) {
  const lib = await loadPdfJs(), doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  let t = ""; for (let i = 1; i <= Math.min(doc.numPages, 3); i++) { const p = await doc.getPage(i), c = await p.getTextContent(); t += c.items.map((x) => x.str).join(" ") + " "; }
  return t;
}
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const has = (text, phrase) => { const p = norm(phrase); return !!p && p.split(" ").every((w) => text.includes(w)); };

// docs: [{ type, file }], owner: profile name, listing: { city, locality, address }
// onStep(index, "pass"|"fail"|"manual") is called as each check finishes, so the screen can tick them off one by one.
export async function runChecks(docs, owner, listing, onStep) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
  const done = async (i, key, v) => { out[key] = v; onStep(i, v); await sleep(450); };

  // 1) file type and size
  await done(0, "file_ok", docs.every((d) => OK_TYPES.includes(d.file.type) && d.file.size <= MAX && d.file.size > 0) ? "pass" : "fail");

  // 2) opens and is readable (PDF text is extracted in the browser; pictures go to manual review)
  const texts = {}; let readable = "pass";
  for (const d of docs) {
    if (d.file.type === "application/pdf") { try { texts[d.type] = norm(await pdfText(d.file)); if (texts[d.type].length < 20) readable = readable === "pass" ? "fail" : readable; } catch { readable = "fail"; } }
    else readable = readable === "fail" ? "fail" : "manual";
  }
  await done(1, "readable", readable);

  // 3) owner name matches the profile (both documents)
  const nameRes = docs.every((d) => d.type in texts ? has(texts[d.type], owner) : true) ? (docs.some((d) => !(d.type in texts)) ? "manual" : "pass") : "fail";
  await done(2, "name_match", readable === "fail" ? "fail" : nameRes);

  // 4) city / address matches the listing (ownership document)
  const own = texts.ownership;
  const addr = own === undefined ? "manual" : has(own, listing.city) && (!listing.locality || has(own, listing.locality)) ? "pass" : "fail";
  await done(3, "address_match", addr);

  // 5) no ID numbers stored: we never save document text or numbers, only these results
  await done(4, "no_id_stored", "pass");
  for (const k of Object.keys(texts)) delete texts[k];                                   // drop the extracted text
  return out;
}
export const CHECK_LABELS = ["File type and size are OK", "Document opens and is readable", "Owner name matches your profile", "City / address matches the listing", "No ID numbers stored (only pass/fail results)"];
