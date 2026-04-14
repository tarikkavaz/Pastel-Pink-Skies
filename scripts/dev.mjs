import { createReadStream, existsSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { cwd } from "node:process";

const host = "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const root = cwd();

const mimeTypes = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

const tailwind = spawn(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["@tailwindcss/cli", "-i", "./src/input.css", "-o", "./styles.css", "--watch"],
  {
    cwd: root,
    stdio: "inherit",
  },
);

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  const rawPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = normalize(join(root, rawPath));

  if (!filePath.startsWith(root)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }

  const contentType = mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": contentType });
  createReadStream(filePath).pipe(res);
});

server.listen(port, host, () => {
  console.log(`Dev server running at http://${host}:${port}`);
});

server.on("error", (error) => {
  console.error(`Failed to start dev server on http://${host}:${port}`);
  console.error(error.message);
  if (!tailwind.killed) {
    tailwind.kill("SIGTERM");
  }
  process.exit(1);
});

const shutdown = (signal) => {
  console.log(`\nShutting down (${signal})...`);
  server.close(() => {
    if (!tailwind.killed) {
      tailwind.kill("SIGTERM");
    }
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

tailwind.on("exit", (code) => {
  if (code !== 0) {
    console.error(`Tailwind watcher exited with code ${code}`);
    server.close(() => process.exit(code ?? 1));
  }
});
