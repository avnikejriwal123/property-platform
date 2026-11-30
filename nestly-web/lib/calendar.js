// "Add to calendar": builds a small .ics file in the browser and downloads it (nothing is sent anywhere).
export function downloadIcs({ title, startIso, minutes = 30, location = "", description = "" }) {
  const z = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), esc = (t) => String(t).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const s = new Date(startIso), e = new Date(s.getTime() + minutes * 60000);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aangan//Visit//EN", "BEGIN:VEVENT", `UID:${z(s)}-${Math.random().toString(36).slice(2)}@aangan`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(s)}`, `DTEND:${z(e)}`,
    `SUMMARY:${esc(title)}`, `LOCATION:${esc(location)}`, `DESCRIPTION:${esc(description)}`, "BEGIN:VALARM", "TRIGGER:-PT60M", "ACTION:DISPLAY", "DESCRIPTION:Home visit in 1 hour", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "aangan-visit.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
