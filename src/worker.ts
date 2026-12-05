/**
 * Cloudflare Worker entry for the EduVibe clone.
 *
 * Serves two roles:
 *   1. API proxy — forwards /api/pimaxer/* requests to the PiMaxer API
 *      (https://api.pimaxer.in/v2/*) server-side from Cloudflare's edge.
 *      This sidesteps browser CORS restrictions and reaches the API from
 *      Cloudflare's network, which may be able to connect when other
 *      networks cannot.
 *   2. Static SPA assets — everything else is served from the built
 *      dist/ output via the ASSETS binding, with index.html fallback for
 *      client-side routing.
 *
 * The browser always calls the same-origin /api/pimaxer/* path, so no
 * cross-origin requests are made and no CORS preflight is needed.
 */

const PIMEXER_BASE = "https://api.pimaxer.in/v2";

interface WorkerEnv {
  ASSETS: { fetch(request: Request, ctx?: any): Promise<Response> };
}

/** CORS headers allowing the SPA (served from the same Worker) to read responses. */
const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Max-Age": "86400",
};

function corsResponse(status: number, body: string): Response {
  return new Response(body, { status, headers: CORS_HEADERS });
}

/** Proxy a request to the PiMaxer API, returning the upstream JSON response. */
async function proxyToPimaxer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  // Strip the /api/pimaxer prefix and append to the PiMaxer base.
  // e.g. /api/pimaxer/batches/<id>/details -> {PIMEXER_BASE}/batches/<id>/details
  const apiPath = url.pathname.replace(/^\/api\/pimaxer/, "");
  const upstreamUrl = `${PIMEXER_BASE}${apiPath}${url.search}`;

  const upstream = await fetch(upstreamUrl, {
    method: "GET",
    headers: { Accept: "application/json" },
    // Cloudflare Workers fetch respects redirects automatically.
    redirect: "follow",
  });

  // Forward the response body and content type.
  const body = await upstream.text();
  const headers = new Headers(CORS_HEADERS);
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  return new Response(body, {
    status: upstream.status,
    headers,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: any): Promise<Response> {
    const url = new URL(request.url);

    // CORS preflight (should rarely fire for simple GETs, but handle it).
    if (request.method === "OPTIONS") {
      return corsResponse(204, "");
    }

    // --- API proxy routes ---------------------------------------------------
    if (url.pathname.startsWith("/api/pimaxer/")) {
      try {
        return await proxyToPimaxer(request);
      } catch (err: any) {
        // Upstream unreachable — return a structured error so the client
        // falls back to sample content.
        return corsResponse(
          502,
          JSON.stringify({
            error: "pimaxer_unreachable",
            message: err?.message ?? "Upstream API request failed",
          })
        );
      }
    }

    // --- Static assets with SPA fallback -----------------------------------
    // Let the ASSETS binding serve the built dist/ output. If the path
    // doesn't match a real file, it returns index.html (SPA fallback)
    // for client-side routing.
    return env.ASSETS.fetch(request, ctx);
  },
};
