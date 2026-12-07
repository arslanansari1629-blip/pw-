/**
 * Vercel Serverless Function — AryaVidya ultra-advanced proxy.
 *
 * Replicates the Cloudflare Worker's AryaVidya proxy logic for Vercel
 * deployment. Breaks the bot protection on stream.aryavidya.cc:
 *
 *   1. XOR-encrypted gateway: /arshya/index.php?type=contents&metaData=<base64-xor>
 *      XOR key: "fgsbhv235793853rifjb"
 *   2. Catalog: /v3/batches/{B}/details → subjects
 *               /v1/batches/{B}/subject/{S}/topics → topics
 *               /batch-service/v3/batch-subject-schedules/{B}/subject/{S}/contents → lectures
 *   3. Video resolution: play.php → challenge → PoW → POST → AES-256-CBC → m3u8
 *   4. HLS stream proxy with CORS
 *
 * Routes handled:
 *   GET /api/aryavidya/_diagnose
 *   GET /api/aryavidya/batch/:batchId
 *   GET /api/aryavidya/subject/:batchId/:subjectId/topics
 *   GET /api/aryavidya/subject/:batchId/:subjectId/topic/:topicId/lectures
 *   GET /api/aryavidya/resolve?video_id=...&batch_id=...
 *   GET /api/aryavidya/stream?u=<signed_url>
 */

const ARYAVIDYA_BASE = "https://stream.aryavidya.cc";
const ARYAVIDYA_XOR_KEY = "fgsbhv235793853rifjb";

// ===========================================================================
// MD5 implementation (pure JS — needed for PoW IV)
// ===========================================================================

function md5(str: string): string {
  function rh(n: number): string {
    let s = "", j: number;
    for (j = 0; j <= 3; j++) s += ((n >> (j * 8 + 4)) & 0x0f).toString(16) + ((n >> (j * 8)) & 0x0f).toString(16);
    return s;
  }
  function ad(x: number, y: number): number {
    const l = (x & 0xffff) + (y & 0xffff);
    const m = (x >> 16) + (y >> 16) + (l >> 16);
    return (m << 16) | (l & 0xffff);
  }
  function rl(n: number, c: number): number { return (n << c) | (n >>> (32 - c)); }
  function cm(q: number, a: number, b: number, x: number, s: number, t: number): number {
    return ad(rl(ad(ad(a, q), ad(x, t)), s), b);
  }
  function ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cm((b & c) | (~b & d), a, b, x, s, t); }
  function gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cm((b & d) | (c & ~d), a, b, x, s, t); }
  function hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cm(b ^ c ^ d, a, b, x, s, t); }
  function ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number) { return cm(c ^ (b | ~d), a, b, x, s, t); }

  function cv(s: string): number[] {
    const n = s.length;
    let state: number[] = [1732584193, -271733879, -1732584194, 271733878];
    let i: number;
    for (i = 64; i <= s.length; i += 64) {
      mg(state, s.substring(i - 64, i));
    }
    s = s.substring(i - 64);
    const tail: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (i = 0; i < s.length; i++) tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3);
    tail[i >> 2] |= 0x80 << ((i % 4) << 3);
    if (i > 55) { mg(state, String.fromCharCode(...tail)); for (let j = 0; j < 16; j++) tail[j] = 0; }
    tail[14] = n * 8;
    mg(state, String.fromCharCode(...tail));
    return state;
  }
  function mg(state: number[], s: string): void {
    const x: number[] = [];
    let i: number;
    for (i = 0; i < 64; i += 4) {
      x[i >> 2] = s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) + (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24);
    }
    let a = state[0], b = state[1], c = state[2], d = state[3];
    a = ff(a, b, c, d, x[0], 7, -680876936); d = ff(d, a, b, c, x[1], 12, -389564586);
    c = ff(c, d, a, b, x[2], 17, 606105819); b = ff(b, c, d, a, x[3], 22, -1044525330);
    a = ff(a, b, c, d, x[4], 7, -176418897); d = ff(d, a, b, c, x[5], 12, 1200080426);
    c = ff(c, d, a, b, x[6], 17, -1473231341); b = ff(b, c, d, a, x[7], 22, -45705983);
    a = ff(a, b, c, d, x[8], 7, 1770035416); d = ff(d, a, b, c, x[9], 12, -1958414417);
    c = ff(c, d, a, b, x[10], 17, -42063); b = ff(b, c, d, a, x[11], 22, -1990404162);
    a = ff(a, b, c, d, x[12], 7, 1804603682); d = ff(d, a, b, c, x[13], 12, -40341101);
    c = ff(c, d, a, b, x[14], 17, -1502002290); b = ff(b, c, d, a, x[15], 22, 1236535329);
    a = gg(a, b, c, d, x[1], 5, -165796510); d = gg(d, a, b, c, x[6], 9, -1069501632);
    c = gg(c, d, a, b, x[11], 14, 643717713); b = gg(b, c, d, a, x[0], 20, -373897302);
    a = gg(a, b, c, d, x[5], 5, -701558691); d = gg(d, a, b, c, x[10], 9, 38016083);
    c = gg(c, d, a, b, x[15], 14, -660478335); b = gg(b, c, d, a, x[4], 20, -405537848);
    a = gg(a, b, c, d, x[9], 5, 568446438); d = gg(d, a, b, c, x[14], 9, -1019803690);
    c = gg(c, d, a, b, x[3], 14, -187363961); b = gg(b, c, d, a, x[8], 20, 1163531501);
    a = gg(a, b, c, d, x[13], 5, -1444681467); d = gg(d, a, b, c, x[2], 9, -51403784);
    c = gg(c, d, a, b, x[7], 14, 1735328473); b = gg(b, c, d, a, x[12], 20, -1926607734);
    a = hh(a, b, c, d, x[5], 4, -378558); d = hh(d, a, b, c, x[8], 11, -2022574463);
    c = hh(c, d, a, b, x[11], 16, 1839030562); b = hh(b, c, d, a, x[14], 23, -35309556);
    a = hh(a, b, c, d, x[1], 4, -1530992060); d = hh(d, a, b, c, x[4], 11, 1272893353);
    c = hh(c, d, a, b, x[7], 16, -155497632); b = hh(b, c, d, a, x[10], 23, -1094730640);
    a = hh(a, b, c, d, x[13], 4, 681279174); d = hh(d, a, b, c, x[0], 11, -358537222);
    c = hh(c, d, a, b, x[3], 16, -722521979); b = hh(b, c, d, a, x[6], 23, 76029189);
    a = hh(a, b, c, d, x[9], 4, -640364487); d = hh(d, a, b, c, x[12], 11, -421815835);
    c = hh(c, d, a, b, x[15], 16, 530742520); b = hh(b, c, d, a, x[2], 23, -995338651);
    a = ii(a, b, c, d, x[0], 6, -198630844); d = ii(d, a, b, c, x[7], 10, 1126891415);
    c = ii(c, d, a, b, x[14], 15, -1416354905); b = ii(b, c, d, a, x[5], 21, -57434055);
    a = ii(a, b, c, d, x[12], 6, 1700485571); d = ii(d, a, b, c, x[3], 10, -1894986606);
    c = ii(c, d, a, b, x[10], 15, -1051523); b = ii(b, c, d, a, x[1], 21, -2054922799);
    a = ii(a, b, c, d, x[8], 6, 1873313359); d = ii(d, a, b, c, x[15], 10, -30611744);
    c = ii(c, d, a, b, x[6], 15, -1560198380); b = ii(b, c, d, a, x[13], 21, 1309151649);
    a = ii(a, b, c, d, x[4], 6, -145523070); d = ii(d, a, b, c, x[11], 10, -1120210379);
    c = ii(c, d, a, b, x[2], 15, 718787259); b = ii(b, c, d, a, x[9], 21, -343485551);
    state[0] = ad(state[0], a); state[1] = ad(state[1], b); state[2] = ad(state[2], c); state[3] = ad(state[3], d);
  }
  const st = cv(str);
  return st.map(rh).join("");
}

// ===========================================================================
// XOR gateway encoding (the botprotection)
// ===========================================================================

function xorEncode(path: string): string {
  let result = "";
  for (let i = 0; i < path.length; i++) {
    result += String.fromCharCode(path.charCodeAt(i) ^ ARYAVIDYA_XOR_KEY.charCodeAt(i % ARYAVIDYA_XOR_KEY.length));
  }
  return Buffer.from(result, "binary").toString("base64");
}

async function aryavidyaGatewayGet(path: string): Promise<any> {
  const metaData = xorEncode(path);
  const url = `${ARYAVIDYA_BASE}/arshya/index.php?type=contents&metaData=${encodeURIComponent(metaData)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      "User-Agent": "Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile",
      "Referer": `${ARYAVIDYA_BASE}/`,
      Accept: "application/json",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Gateway HTTP ${res.status} for ${path.slice(0, 60)}`);
  const data = await res.json() as any;
  if (!data.success) throw new Error(`Gateway error: ${data.error ?? "unknown"}`);
  return data.data;
}

// ===========================================================================
// AryaVidya catalog proxy
// ===========================================================================

async function aryavidyaBatchDetails(batchId: string): Promise<Response> {
  try {
    const data = await aryavidyaGatewayGet(`/v3/batches/${batchId}/details`);
    return jsonResponse(200, { ...data });
  } catch (err: any) {
    return jsonResponse(502, { error: "aryavidya_batch_failed", message: err?.message ?? "Batch details fetch failed" });
  }
}

async function aryavidyaSubjectTopics(batchId: string, subjectId: string): Promise<Response> {
  try {
    const allTopics: any[] = [];
    let page = 1;
    while (true) {
      const items = (await aryavidyaGatewayGet(
        `/v1/batches/${batchId}/subject/${subjectId}/topics?page=${page}&limit=50`
      )) ?? [];
      const arr = Array.isArray(items) ? items : (items?.topics ?? items?.list ?? []);
      allTopics.push(...arr);
      if (arr.length < 50) break;
      page++;
    }
    return jsonResponse(200, { topics: allTopics, total: allTopics.length });
  } catch (err: any) {
    return jsonResponse(502, { error: "aryavidya_topics_failed", message: err?.message ?? "Topics fetch failed" });
  }
}

async function aryavidyaTopicLectures(batchId: string, subjectId: string, topicId: string): Promise<Response> {
  try {
    const allLectures: any[] = [];
    let skip = 0;
    while (true) {
      const items = (await aryavidyaGatewayGet(
        `/batch-service/v3/batch-subject-schedules/${batchId}/subject/${subjectId}/contents?skip=${skip}&limit=50&contentType=LECTURES&contentFilter=ALL&tagId=${topicId}`
      )) ?? [];
      allLectures.push(...items);
      if (items.length < 50) break;
      skip += 50;
    }
    return jsonResponse(200, { lectures: allLectures, total: allLectures.length });
  } catch (err: any) {
    return jsonResponse(502, { error: "aryavidya_lectures_failed", message: err?.message ?? "Lectures fetch failed" });
  }
}

// ===========================================================================
// AryaVidya video resolution chain
// ===========================================================================

let _pwCookie = { val: "", exp: 0 };

function getPwCookie(): string {
  if (_pwCookie.val && Date.now() < _pwCookie.exp) return _pwCookie.val;
  return "";
}

function setPwCookie(val: string, ttlMs = 3600 * 1000): void {
  _pwCookie = { val, exp: Date.now() + ttlMs };
}

function solveChallenge(html: string): string {
  const stmts = html.match(/_p(?:\.push\(|\[_p\.length\]\s*=\s*)document\.getElementById\(['"](s_[0-9a-f]+)['"]\)\.(innerHTML|getAttribute\(['"]([^'"]+)['"]\))/g) ?? [];
  const order: string[] = [];
  for (const stmt of stmts) {
    const m = stmt.match(/['"](s_[0-9a-f]+)['"]\)\.(innerHTML|getAttribute\(['"]([^'"]+)['"]\))/);
    if (!m) continue;
    const [, sid, kind, attr] = m;
    if (kind === "innerHTML") {
      const tagMatch = html.match(new RegExp(`<span id=['"]${sid}['"][^>]*>`));
      if (tagMatch) {
        const tagStart = tagMatch.index ?? 0;
        const end = html.indexOf("</span>", tagStart + tagMatch[0].length);
        order.push(html.substring(tagStart + tagMatch[0].length, end));
      }
    } else {
      const tagMatch = html.match(new RegExp(`<span id=['"]${sid}['"][^>]*>`));
      if (tagMatch) {
        const am = tagMatch[0].match(new RegExp(`${attr}=['"]([^'"]*)['"]`));
        if (am) order.push(am[1]);
      }
    }
  }
  const token = order.join("");
  if (token.length !== 32) throw new Error(`Challenge parse failed (token len ${token.length})`);
  return token;
}

function extractPage(html: string): Record<string, string> {
  function input(id: string): string {
    let m = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*value="([^"]*)"`));
    if (!m) m = html.match(new RegExp(`<input[^>]*value="([^"]*)"[^>]*id="${id}"`));
    return m?.[1] ?? "";
  }
  const token = input("data-jwt-token");
  if (!token) throw new Error("no data-jwt-token on page (challenge not cleared?)");
  return {
    token,
    xfunc: input("sys-x-func"),
    trc: input("sys-trc-id"),
    auth: input("sys-auth-lvl") || "0000",
    video_id: input("data-video-id"),
    batch_id: input("data-batch-id"),
    subject_id: input("data-subject-id"),
    topic_id: input("data-topic-id"),
    title: input("data-title"),
    poster: input("data-poster"),
    is_live: input("data-is-live"),
  };
}

async function solvePow(xfuncB64: string, trc: string, auth: string): Promise<string> {
  let src: string;
  try {
    src = Buffer.from(xfuncB64, "base64").toString("utf8");
  } catch {
    throw new Error("sys-x-func not decodable");
  }
  const m = src.match(/CryptoJS\.(MD5|SHA1|SHA256|SHA512)/);
  if (!m) throw new Error("unexpected sys-x-func payload");
  const alg = m[1];
  const seed = `${trc}_env_1_ok`;
  const seedBytes = new TextEncoder().encode(seed);
  let n = 0;
  const maxIter = 5_000_000;
  while (n <= maxIter) {
    const input = new Uint8Array(seedBytes.length + String(n).length + seedBytes.length);
    input.set(seedBytes, 0);
    input.set(new TextEncoder().encode(String(n)), seedBytes.length);
    input.set(seedBytes, seedBytes.length + String(n).length);

    let hash: string;
    if (alg === "MD5") {
      hash = md5(new TextDecoder().decode(input));
    } else {
      const buf = await crypto.subtle.digest(alg, input);
      hash = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    if (hash.startsWith(auth)) return String(n);
    n++;
  }
  throw new Error("PoW did not converge");
}

async function decryptPayload(encB64: string, vStamp: string, chk: string): Promise<any> {
  const keyData = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${vStamp}${chk}pw_secure_resp`));
  const ivData = await crypto.subtle.digest("MD5", new TextEncoder().encode(`${chk}${vStamp}pw_secure_iv`));
  const key = await crypto.subtle.importKey("raw", keyData, { name: "AES-CBC" }, false, ["decrypt"]);
  const ct = Uint8Array.from(Buffer.from(encB64, "base64"));
  const pt = await crypto.subtle.decrypt({ name: "AES-CBC", iv: ivData }, key, ct);
  return JSON.parse(new TextDecoder().decode(pt));
}

async function aryavidyaResolve(videoId: string, batchId: string): Promise<Response> {
  try {
    const started = Date.now();
    const playUrl = `${ARYAVIDYA_BASE}/play.php?video_url=&video_id=${videoId}&batch_id=${batchId}`;
    const sessionHeaders: Record<string, string> = {
      "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Referer": `${ARYAVIDYA_BASE}/`,
      "Accept": "text/html, application/json, */*",
    };
    const chk = getPwCookie();
    if (chk) sessionHeaders["Cookie"] = `_pw_sec_chk=${chk}`;

    let res = await fetch(playUrl, { method: "GET", headers: sessionHeaders, redirect: "follow" });
    let html = await res.text();

    if (html.includes("Securing Player")) {
      const challengeToken = solveChallenge(html);
      setPwCookie(challengeToken);
      sessionHeaders["Cookie"] = `_pw_sec_chk=${challengeToken}`;
      res = await fetch(playUrl, { method: "GET", headers: sessionHeaders, redirect: "follow" });
      html = await res.text();
    }

    const page = extractPage(html);
    const chkVal = sessionHeaders["Cookie"]?.replace("_pw_sec_chk=", "") ?? "";
    if (!chkVal) throw new Error("missing _pw_sec_chk after challenge");

    const vStamp = await solvePow(page.xfunc, page.trc, page.auth);

    const postRes = await fetch(`${ARYAVIDYA_BASE}/api/video-url-details.php`, {
      method: "POST",
      headers: {
        "Origin": ARYAVIDYA_BASE,
        "Referer": `${ARYAVIDYA_BASE}/`,
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "Cookie": sessionHeaders["Cookie"],
      },
      body: JSON.stringify({ token: page.token, v_stamp: vStamp, env_sig: "env_1_ok" }),
    });

    if (!postRes.ok) throw new Error(`video-url-details HTTP ${postRes.status}`);
    const resp = await postRes.json() as any;
    if (!resp.success) throw new Error(resp.error ?? resp.message ?? "resolve failed");

    const plain = await decryptPayload(resp.enc_payload, vStamp, chkVal);
    const videoUrl = plain.video_url ?? "";
    if (!videoUrl.startsWith("http")) throw new Error(`no video_url in payload: ${Object.keys(plain).join(",")}`);

    return jsonResponse(200, {
      ok: true,
      video_id: page.video_id || videoId,
      batch_id: page.batch_id || batchId,
      subject_id: page.subject_id,
      topic_id: page.topic_id,
      title: page.title,
      poster: page.poster,
      is_live: page.is_live === "1",
      stream_url: videoUrl,
      expires_at: null,
      resolved_in_ms: Date.now() - started,
    });
  } catch (err: any) {
    return jsonResponse(502, { error: "aryavidya_resolve_failed", message: err?.message ?? "Video resolve failed" });
  }
}

async function aryavidyaStream(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const upstreamUrl = url.searchParams.get("u");
  if (!upstreamUrl) return jsonResponse(400, { error: "missing_upstream_url" });

  try {
    const host = new URL(upstreamUrl).hostname.toLowerCase();
    const allowed = ["testwave.cc", "de5.net", "pw.live", "aryavidya.cc"];
    if (!allowed.some(h => host === h || host.endsWith("." + h))) {
      return jsonResponse(403, { error: "stream_host_not_allowed" });
    }
  } catch {
    return jsonResponse(400, { error: "invalid_upstream_url" });
  }

  const upstream = await fetch(upstreamUrl, {
    method: "GET",
    headers: {
      "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Referer": `${ARYAVIDYA_BASE}/`,
      "Origin": ARYAVIDYA_BASE,
      "Accept": "*/*",
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "cross-site",
      Range: request.headers.get("Range") ?? "",
    },
    redirect: "follow",
  });

  const headers = new Headers();
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Range");
  const forwardHeaders = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "cache-control"];
  for (const h of forwardHeaders) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}

async function diagnoseAryaVidya(): Promise<Response> {
  const BID = "6acc6da838f6f1f44a229f61";
  const report: Record<string, any> = { timestamp: new Date().toISOString() };

  try {
    const data = await aryavidyaGatewayGet(`/v3/batches/${BID}/details`);
    report.gatewayBatch = {
      status: "ok",
      subjects: data?.subjects?.length ?? 0,
      sampleSubject: data?.subjects?.[0] ?? null,
    };
  } catch (err: any) {
    report.gatewayBatch = { error: err?.message ?? "fetch failed" };
  }

  try {
    const res = await fetch(`${ARYAVIDYA_BASE}/play.php?video_id=test&batch_id=${BID}`, {
      method: "GET",
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile", "Referer": `${ARYAVIDYA_BASE}/` },
      redirect: "follow",
    });
    const html = await res.text();
    report.playPage = {
      status: res.status,
      hasChallenge: html.includes("Securing Player"),
      hasJwtToken: html.includes("data-jwt-token"),
      bodySnippet: html.slice(0, 300),
    };
  } catch (err: any) {
    report.playPage = { error: err?.message ?? "fetch failed" };
  }

  return jsonResponse(200, report);
}

// ===========================================================================
// Helpers
// ===========================================================================

function jsonResponse(status: number, body: any): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept",
      "Access-Control-Max-Age": "86400",
    },
  });
}

// ===========================================================================
// Route handler
// ===========================================================================

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const parts = pathname.split("/").filter(Boolean);
  // parts: ["api", "aryavidya", ...rest]

  if (parts[2] === "_diagnose") {
    try { return await diagnoseAryaVidya(); }
    catch (err: any) { return jsonResponse(502, { error: "diagnose_failed", message: err?.message ?? "failed" }); }
  }

  if (parts[2] === "batch" && parts[3]) {
    return await aryavidyaBatchDetails(parts[3]);
  }

  if (parts[2] === "subject" && parts[3] && parts[4]) {
    if (parts[5] === "topic" && parts[6] === "lectures") {
      return await aryavidyaTopicLectures(parts[3], parts[4], parts[5]);
    }
    return await aryavidyaSubjectTopics(parts[3], parts[4]);
  }

  if (parts[2] === "resolve") {
    const videoId = url.searchParams.get("video_id") ?? "";
    const batchId = url.searchParams.get("batch_id") ?? "";
    return await aryavidyaResolve(videoId, batchId);
  }

  if (parts[2] === "stream") {
    try { return await aryavidyaStream(request); }
    catch (err: any) { return jsonResponse(502, { error: "aryavidya_stream_failed", message: err?.message ?? "stream failed" }); }
  }

  return jsonResponse(404, { error: "not_found", message: `Unknown aryavidya route: ${pathname}` });
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept",
      "Access-Control-Max-Age": "86400",
    },
  });
}
