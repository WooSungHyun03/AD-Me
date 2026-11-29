import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const demoEnd = Date.parse("2026-12-24T00:00:00+09:00");
const app = "http://127.0.0.1:3102";
const port = 3173;
const pages = new Set([
  "/", "/creators", "/creators/youtube", "/jobs", "/campaigns", "/about",
  "/privacy", "/terms", "/licenses",
]);
const assets = /^(?:\/_next\/static\/[\w./-]+|\/brand\/[\w./-]+|\/favicon\.ico|\/apple-touch-icon\.png|\/site\.webmanifest)$/;
const details = /^(?:\/creators\/youtube\/UC[\w-]{22}|\/(?:jobs|campaigns)\/[a-f0-9-]{36})$/;

function guide(req, res, status, title, description) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'",
  });
  res.end(req.method === "HEAD" ? undefined : `<!doctype html><html lang="ko"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} | AD Me</title><link rel="icon" href="/favicon.ico">
    <style>
      *{box-sizing:border-box}body{margin:0;background:#f4efff;color:#252333;font:16px/1.65 system-ui,sans-serif}
      main{max-width:760px;margin:auto;padding:clamp(28px,8vw,90px) 24px}
      img{width:150px;height:auto}h1{font-size:clamp(32px,7vw,60px);line-height:1.15;margin:28px 0 16px}
      p{max-width:36em}nav{display:flex;flex-wrap:wrap;gap:12px;margin:28px 0}
      a{border:1px solid #5e38ba;color:#442487;padding:10px 16px;border-radius:10px;font-weight:700}
      a:first-child{background:#5e38ba;color:white}a:focus-visible{outline:3px solid #252333;outline-offset:3px}
    </style>
    <main><img src="/brand/ad-me-logo.png" alt="AD Me"><h1>${title}</h1><p>${description}</p>
    <nav aria-label="시연 둘러보기"><a href="/creators">YouTube 채널 탐색</a>
    <a href="/jobs">시연 캠페인</a><a href="/">서비스 홈</a></nav>
    <p>채널에는 YouTube 공식 공개 자료가 표시됩니다. 시연 캠페인은 가상 예시입니다.
    로그인, AI 추천 실행, 지원, 채팅, 결제는 발표자가 별도 화면에서 보여드립니다.</p></main></html>`);
}

function visible(path, params) {
  if (pages.has(path) || details.test(path) || assets.test(path)) return true;
  if (path === "/api/creators/youtube") return true;
  if (path !== "/_next/image") return false;
  const image = params.get("url");
  return image !== null && /^\/brand\/[\w./-]+$/.test(image)
    && image.split("/").every((part) => part !== ".." && part !== ".")
    && params.getAll("url").length === 1;
}

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (Date.now() >= demoEnd) {
    res.writeHead(410, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("AD Me 공개 시연이 종료되었습니다.");
    return;
  }
  if (!["GET", "HEAD"].includes(req.method) || req.headers["next-action"]) {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const raw = req.url ?? "";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.length > 2500) {
    res.writeHead(400).end();
    return;
  }
  const url = new URL(raw, app);
  if (url.origin !== app || /[%\\]/.test(url.pathname)) {
    res.writeHead(400).end();
    return;
  }
  if (url.pathname === "/demo") {
    guide(req, res, 200, "AD Me 공개 시연", "YouTube 크리에이터를 탐색하고 브랜드 협업 캠페인을 둘러보세요.");
    return;
  }
  if (!visible(url.pathname, url.searchParams)) {
    guide(req, res, 404, "발표자 화면입니다", "공개 시연에서는 읽기 전용 화면을 둘러볼 수 있습니다.");
    return;
  }
  try {
    // Upstream is loopback only. Visitor cookies, authorization, body and routing overrides are never forwarded.
    const headers = { accept: req.headers.accept ?? "*/*" };
    // Serve full documents so Next navigates normally without forwarding router state.
    url.searchParams.delete("_rsc");
    const upstream = await fetch(url, {
      method: req.method, headers, redirect: "manual", signal: AbortSignal.timeout(15_000),
    });
    const location = upstream.headers.get("location");
    if (upstream.status >= 300 && upstream.status < 400 && location) {
      const target = new URL(location, app);
      res.writeHead(302, { Location: target.origin === app &&
        visible(target.pathname, target.searchParams) ? target.pathname + target.search : "/demo" }).end();
      return;
    }
    for (const name of ["content-type", "content-security-policy", "x-frame-options"]) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    res.writeHead(upstream.status);
    if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
    else res.end();
  } catch {
    if (res.headersSent) res.destroy();
    else guide(req, res, 503, "시연 연결 대기 중", "잠시 뒤 새로고침해 주세요.");
  }
});
server.listen(port, "127.0.0.1", () => console.log(`Public demo gateway on loopback port ${port}`));
