// A tiny stand-in for multer: the multipart form was already read in express-lite.js (req._parts); this applies the same
// limits and file filters, and fills req.files / req.file like multer does.
export default function multer({ limits = {}, fileFilter } = {}) {
  const run = (field, max, single) => (req, _res, cb) => {
    const parts = (req._parts || []).filter((p) => p.field === field);
    if (single ? parts.length > 1 : parts.length > (max || limits.files || 20)) return cb({ code: "LIMIT_FILE_COUNT", message: "Too many files." });
    for (const p of parts) {
      if (limits.fileSize && p.size > limits.fileSize) return cb({ code: "LIMIT_FILE_SIZE", message: "File too large." });
      let bad = null; if (fileFilter) fileFilter(req, p, (err) => { bad = err; });
      if (bad) return cb(bad);
    }
    if (single) req.file = parts[0]; else req.files = parts;
    cb();
  };
  return { array: (field, max) => run(field, max, false), single: (field) => run(field, 1, true), memoryStorage: () => null };
}
multer.memoryStorage = () => null;
