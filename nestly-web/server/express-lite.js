// A tiny stand-in for Express, so the route files from api-server/ run unchanged inside a Next.js route handler on Vercel.
// Supports: Router().get/post/patch/put/delete(path, ...handlers), ":param" paths, req.query / req.params / req.body / req.headers,
// res.status().json(), res.set(), and multipart uploads (see multer-lite.js).
export function Router() {
  const routes = [];
  const add = (method) => (path, ...handlers) => {
    const keys = [], re = new RegExp("^" + path.replace(/:([A-Za-z]+)/g, (_m, k) => { keys.push(k); return "([^/]+)"; }) + "/?$");
    routes.push({ method, re, keys, handlers });
  };
  return { routes, get: add("GET"), post: add("POST"), patch: add("PATCH"), put: add("PUT"), delete: add("DELETE") };
}

class Res {
  constructor() { this.code = 200; this.body = null; this.headers = { "Content-Type": "application/json", "Cache-Control": "no-store" }; this.done = false; }
  status(c) { this.code = c; return this; }
  set(k, v) { this.headers[k] = v; return this; }
  json(o) { this.body = JSON.stringify(o); this.done = true; return this; }
  toResponse() { return new Response(this.body, { status: this.code, headers: this.headers }); }
}

// Reads the request into an Express-like `req`
async function buildReq(request, url) {
  const req = { method: request.method, headers: Object.fromEntries(request.headers), query: Object.fromEntries(url.searchParams), params: {}, body: {}, files: [], _parts: [] };
  const type = req.headers["content-type"] || "";
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (type.includes("application/json")) { try { req.body = (await request.json()) || {}; } catch { const e = new Error("Bad request."); e.status = 400; throw e; } }
    else if (type.includes("multipart/form-data")) {
      const fd = await request.formData();
      for (const [k, v] of fd.entries()) {
        if (typeof v === "string") req.body[k] = v;
        else req._parts.push({ field: k, originalname: v.name, mimetype: v.type, size: v.size, buffer: Buffer.from(await v.arrayBuffer()) });
      }
    }
  }
  return req;
}

// routes: all Router().routes arrays joined; before(req, res): runs first (login check)
export async function dispatch(request, routes, before) {
  const url = new URL(request.url), path = url.pathname.replace(/^\/api/, "") || "/", res = new Res();
  try {
    const req = await buildReq(request, url);
    await before(req, res);
    if (res.done) return res.toResponse();
    for (const r of routes) {
      if (r.method !== request.method) continue;
      const m = r.re.exec(path); if (!m) continue;
      r.keys.forEach((k, i) => { req.params[k] = decodeURIComponent(m[i + 1]); });
      for (const h of r.handlers) {
        if (h.length >= 3) { await new Promise((ok) => h(req, res, ok)); if (res.done) break; }   // middleware (e.g. the upload wrapper)
        else { await h(req, res); break; }
      }
      return res.done ? res.toResponse() : new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: res.headers });
    }
    return new Response(JSON.stringify({ error: "Not found" }), { status: 404, headers: res.headers });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.status && e.status < 500 ? e.message : "Server error. Please try again." }), { status: e.status || 500, headers: res.headers });
  }
}
