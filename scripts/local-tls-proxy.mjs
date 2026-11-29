// Local-only TLS adapters keep production origin validation intact during QA.
import https from "node:https";
import http from "node:http";
import { readFileSync } from "node:fs";
export function startLocalTls(apiPort = 54321) {
  const tls = {
    key: readFileSync("output/dev-a-db/tls.local.key"),
    cert: readFileSync("output/dev-a-db/tls.local.crt"),
  };
  const servers = [];
  for (const [port, target, isApi] of [
    [3143, 3102, false],
    [54325, apiPort, true],
  ]) {
    const server = https.createServer(tls, (request, response) => {
      const upstream = http.request(
        {
          hostname: "127.0.0.1",
          port: target,
          path: request.url,
          method: request.method,
          headers: { ...request.headers, "x-forwarded-proto": "https" },
        },
        (result) => {
          response.writeHead(result.statusCode ?? 502, result.headers);
          result.pipe(response);
        },
      );
      upstream.on("error", () => {
        if (response.destroyed) return;
        if (response.headersSent) {
          response.destroy();
          return;
        }
        response.writeHead(502);
        response.end("Local QA upstream not ready");
      });
      request.pipe(upstream);
    });
    // Supabase Realtime uses a WebSocket upgrade. The ordinary HTTPS proxy above
    // handles HTTP Auth/REST, but without this tunnel a secure local test page
    // cannot subscribe to the loopback HTTP API (mixed-content WebSockets).
    if (isApi) {
      server.on("upgrade", (request, client, head) => {
        const upstream = http.request({
          hostname: "127.0.0.1",
          port: target,
          path: request.url,
          method: request.method,
          headers: { ...request.headers, "x-forwarded-proto": "https" },
        });
        upstream.on("upgrade", (response, serverSocket, serverHead) => {
          const headers = [];
          for (let i = 0; i < response.rawHeaders.length; i += 2)
            headers.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}\r\n`);
          client.write(
            `HTTP/${response.httpVersion} ${response.statusCode} ${response.statusMessage}\r\n${headers.join("")}\r\n`,
          );
          if (serverHead.length) client.write(serverHead);
          if (head.length) serverSocket.write(head);
          serverSocket.pipe(client);
          client.pipe(serverSocket);
          const close = () => {
            serverSocket.destroy();
            client.destroy();
          };
          serverSocket.on("error", close);
          client.on("error", close);
          serverSocket.on("close", () => client.destroy());
          client.on("close", () => serverSocket.destroy());
        });
        upstream.on("response", (response) => {
          client.write(`HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\nConnection: close\r\n\r\n`);
          client.destroy();
        });
        upstream.on("error", () => {
          if (!client.destroyed) {
            client.write("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
            client.destroy();
          }
        });
        upstream.end();
      });
    }
    server.listen(port, "127.0.0.1");
    servers.push(server);
  }
  return servers;
}
