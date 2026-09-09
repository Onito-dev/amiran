/**
 * Minimal mock of the Central OTP & SMS Gateway for integration testing.
 *
 *   node scripts/mock-otp-gateway.mjs [port]
 *
 * Behavior:
 *   POST /api/v1/otp/request  -> generates a 5-digit code, "sends" it (logs),
 *                                stores it in memory, returns request metadata.
 *   POST /api/v1/otp/verify   -> single-use verification; business failures
 *                                are HTTP 200 { verified:false, error: CODE }.
 *
 * Special phones for testing specific paths:
 *   +989350000001 -> request returns 429 OTP_RATE_LIMITED
 *   +989360000002 -> request returns 502 no_provider_available
 */
import http from "http";

const PORT = Number(process.argv[2]) || 3900;
const store = new Map(); // request_id -> { phone, code, expiresAt, verified }

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = raw ? JSON.parse(raw) : {};
    const auth =
      req.headers["x-api-key"] === "gw_test_key" && req.headers["x-api-secret"] === "gw_test_secret";
    if (!auth) return json(res, 401, { error: { code: "UNAUTHORIZED", message: "bad credentials" } });

    if (req.url === "/api/v1/otp/request" && req.method === "POST") {
      const phone = body.phone;
      if (phone === "+989350000001") {
        return json(res, 429, { error: { code: "OTP_RATE_LIMITED", message: "Too many OTP requests" } });
      }
      if (phone === "+989360000002") {
        return json(res, 502, { error: { code: "NO_PROVIDER_AVAILABLE", message: "no provider" } });
      }
      const code = String(Math.floor(10000 + Math.random() * 89999));
      const requestId = "req-" + Math.random().toString(36).slice(2, 10);
      store.set(requestId, { phone, code, expiresAt: Date.now() + 120_000, verified: false });
      console.log(`[mock-gateway] SMS to ${phone}: code=${code} request_id=${requestId}`);
      return json(res, 200, { request_id: requestId, expires_in: 120, resend_after: 60 });
    }

    if (req.url === "/api/v1/otp/verify" && req.method === "POST") {
      const rec = store.get(body.request_id);
      if (!rec || rec.phone !== body.phone) {
        return json(res, 200, { verified: false, error: "OTP_EXPIRED" });
      }
      if (Date.now() > rec.expiresAt) {
        store.delete(body.request_id);
        return json(res, 200, { verified: false, error: "OTP_EXPIRED" });
      }
      if (rec.code !== body.code) {
        return json(res, 200, { verified: false, error: "OTP_INVALID" });
      }
      store.delete(body.request_id); // single use
      return json(res, 200, { verified: true });
    }

    json(res, 404, { error: { code: "NOT_FOUND", message: "unknown route" } });
  });
});

server.listen(PORT, () => console.log(`[mock-gateway] listening on http://localhost:${PORT}`));
