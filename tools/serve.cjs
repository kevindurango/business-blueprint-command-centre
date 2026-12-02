// Serves the local Command Centre test copies (127.0.0.1 only).
const http = require("http"), fs = require("fs"), path = require("path");
const dir = __dirname;
http.createServer((req, res) => {
  const name = path.basename(decodeURIComponent(req.url.split("?")[0])) || "zz-owner.html";
  const file = path.join(dir, name);
  if (!name.endsWith(".html") || !fs.existsSync(file)) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
}).listen(Number(process.env.PORT) || 4310, "127.0.0.1", () => console.log("cc-test on port " + (process.env.PORT || 4310)));
