const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const host = process.env.DEV_HOST || "sniperhack.uzc";
const port = Number(process.env.DEV_PORT || "443");
const apiHost = process.env.API_HOST || "127.0.0.1";
const apiPort = Number(process.env.API_PORT || "7172");
const certPath = process.env.TLS_CERT_PATH || "/home/codex/sniperhack.pem";
const keyPath = process.env.TLS_KEY_PATH || "/home/codex/sniperhack.key";
const appRoot = path.resolve(process.env.APP_ROOT || path.join(__dirname, "..", "app"));

const contentTypes = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
};

function sendFile(filePath, res) {
    fs.readFile(filePath, (error, data) => {
        if (error) {
            res.writeHead(error.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
            res.end(error.code === "ENOENT" ? "Not found" : "Internal server error");
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            "Content-Type": contentTypes[ext] || "application/octet-stream",
        });
        res.end(data);
    });
}

function resolveAppPath(urlPath) {
    if (urlPath === "/") {
        return path.join(appRoot, "index.html");
    }

    if (urlPath === "/portal" || urlPath === "/portal/") {
        return path.join(appRoot, "portal", "index.html");
    }

    const normalizedPath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
    return path.join(appRoot, normalizedPath);
}

function proxyApi(req, res) {
    const proxyReq = http.request(
        {
            hostname: apiHost,
            port: apiPort,
            path: req.url,
            method: req.method,
            headers: {
                ...req.headers,
                host: `${apiHost}:${apiPort}`,
                "x-forwarded-proto": "https",
                "x-forwarded-host": host,
            },
        },
        (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res);
        },
    );

    proxyReq.on("error", (error) => {
        res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Local API unavailable", detail: error.message }));
    });

    req.pipe(proxyReq);
}

const server = https.createServer(
    {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
    },
    (req, res) => {
        const url = new URL(req.url, `https://${host}`);

        if (url.pathname.startsWith("/api/")) {
            proxyApi(req, res);
            return;
        }

        let filePath = resolveAppPath(url.pathname);

        if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
            filePath = path.join(filePath, "index.html");
        }

        if (!fs.existsSync(filePath)) {
            filePath = path.join(appRoot, "index.html");
        }

        sendFile(filePath, res);
    },
);

server.listen(port, "0.0.0.0", () => {
    console.log(`HTTPS dev server listening on https://${host}${port === 443 ? "" : `:${port}`}`);
    console.log(`Serving static files from ${appRoot}`);
    console.log(`Proxying /api/* to http://${apiHost}:${apiPort}`);
});
