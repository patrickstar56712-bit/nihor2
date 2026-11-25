/* ARAM Arena API: one function for all its routes (Vercel Hobby allows 12 functions); the code is in api/_aram/.
   /api/aram/<route> is rewritten here as ?r=<route>, e.g. /api/aram/admin/matches -> ?r=admin/matches. */
const routes = {
  "auth": () => import("./_aram/routes/auth.js"),
  "excluded-items": () => import("./_aram/routes/excluded-items.js"),
  "leaderboard": () => import("./_aram/routes/leaderboard.js"),
  "matches": () => import("./_aram/routes/matches.js"),
  "pending-matches": () => import("./_aram/routes/pending-matches.js"),
  "players": () => import("./_aram/routes/players.js"),
  "upload": () => import("./_aram/routes/upload.js"),
  "admin/matches": () => import("./_aram/routes/admin/matches.js"),
  "admin/pending-matches": () => import("./_aram/routes/admin/pending-matches.js"),
  "admin/players": () => import("./_aram/routes/admin/players.js"),
  "admin/upload": () => import("./_aram/routes/admin/upload.js")
};

const run = method => async request => {
  const r = new URL(request.url).searchParams.get("r") || "";
  const load = Object.hasOwn(routes, r) ? routes[r] : null;
  const fn = load && (await load())[method];
  if (!fn) return Response.json({ error: "Not found." }, { status: load ? 405 : 404 });
  return fn(request);
};

export const GET = run("GET"), POST = run("POST"), PUT = run("PUT"), PATCH = run("PATCH"), DELETE = run("DELETE");
