// Makes the two SAMPLE documents for the live demo, entirely in the browser (no library).
// Clearly fake: plain text layout (NOT a lookalike of any real government document), no ID numbers, and a big diagonal
// "SAMPLE – DEMO ONLY" watermark. The owner name and address come from the seller's profile and listing.
const esc = (s) => String(s).replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7e]/g, (c) => ({ "–": "\\226", "’": "'" }[c] || "?"));

function pdf(lines, title) {
  const body = [];
  // watermark first (light grey, rotated 35 degrees), then the text
  const a = (35 * Math.PI) / 180, c = Math.cos(a).toFixed(4), s = Math.sin(a).toFixed(4);
  body.push(`q 0.88 g ${c} ${s} -${s} ${c} 90 250 cm BT /F2 58 Tf 0 0 Td (SAMPLE \\226 DEMO ONLY) Tj ET Q`);
  body.push("q 0.88 g " + `${c} ${s} -${s} ${c} 60 150 cm BT /F2 58 Tf 0 0 Td (SAMPLE \\226 DEMO ONLY) Tj ET Q`);
  let y = 770;
  body.push(`0 g BT /F2 20 Tf 60 ${y} Td (${esc(title)}) Tj ET`); y -= 34;
  body.push(`0.55 g BT /F1 11 Tf 60 ${y} Td (FOR DEMONSTRATION ONLY. NOT A LEGAL DOCUMENT. ALL DATA IS FICTIONAL.) Tj ET`); y -= 36;
  lines.forEach(([k, v]) => { body.push(`0 g BT /F2 12 Tf 60 ${y} Td (${esc(k)}) Tj ET`); body.push(`0 g BT /F1 12 Tf 230 ${y} Td (${esc(v)}) Tj ET`); y -= 26; });
  const content = body.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  let out = "%PDF-1.4\n"; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new Blob([out], { type: "application/pdf" });
}

// owner: the seller's profile name; listing: { address, locality, city, title }
export function sampleDocs(owner, listing) {
  const place = [listing.address, listing.locality, listing.city].filter(Boolean).join(", ");
  return [
    { type: "ownership", name: "sample-ownership-document.pdf", blob: pdf([["Document", "Sample Property Ownership Document"], ["Registered owner", owner], ["Property", listing.title || "Sample property"], ["Property address", place], ["City", listing.city || ""], ["Reference", "DEMO-OWN-0001 (fictional)"]], "Sample Property Ownership Document") },
    { type: "id_proof", name: "sample-identity-document.pdf", blob: pdf([["Document", "Sample Identity Document"], ["Name", owner], ["City of residence", listing.city || ""], ["Reference", "DEMO-ID-0001 (fictional)"]], "Sample Identity Document") },
  ].map((d) => ({ ...d, file: new File([d.blob], d.name, { type: "application/pdf" }) }));
}
