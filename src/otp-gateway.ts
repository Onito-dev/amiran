/**
 * Client for the Central OTP & SMS Gateway (Onito-dev/sms-gateway).
 *
 * When configured, OTP generation, SMS delivery, provider failover and
 * attempt/cooldown limits are delegated to the gateway. This module never
 * sees the OTP code: the gateway sends it directly to the user's phone.
 *
 * Required environment variables (all three must be set to enable):
 *   OTP_GATEWAY_URL       e.g. https://otp-gateway.example.com
 *   OTP_GATEWAY_API_KEY   X-API-Key of the amirant application in the gateway
 *   OTP_GATEWAY_API_SECRET X-API-Secret (only shown once at app creation)
 *
 * Without them the legacy in-app IPPanel pattern flow is used unchanged.
 */
import crypto from "crypto";

const GATEWAY_TIMEOUT_MS = 10_000;

export const OTP_GATEWAY_URL = (process.env.OTP_GATEWAY_URL || "").replace(/\/+$/, "");
export const OTP_GATEWAY_API_KEY = process.env.OTP_GATEWAY_API_KEY || "";
export const OTP_GATEWAY_API_SECRET = process.env.OTP_GATEWAY_API_SECRET || "";
export const OTP_GATEWAY_PURPOSE = process.env.OTP_GATEWAY_PURPOSE || "auth";

/** Gateway mode is active only when every credential is present. */
export function isGatewayConfigured(): boolean {
  return !!(OTP_GATEWAY_URL && OTP_GATEWAY_API_KEY && OTP_GATEWAY_API_SECRET);
}

export interface GatewayRequestResult {
  ok: boolean;
  requestId?: string;
  expiresIn?: number;
  resendAfter?: number;
  /** Gateway business/infrastructure error code, e.g. OTP_RATE_LIMITED. */
  errorCode?: string;
  errorMessage?: string;
  /** HTTP status from the gateway (0 = network failure). */
  status?: number;
  /** When rate-limited: which limit fired (parsed from the gateway message). */
  rateLimitScope?: "cooldown" | "phone" | "ip" | "app" | "unknown";
  /** When rate-limited by cooldown: seconds until the next request is allowed. */
  retryAfterSeconds?: number;
  /** When QUOTA_EXCEEDED: which quota type fired (parsed from the gateway message). */
  quotaType?: "dailySms" | "monthlySms" | "dailyCost" | "monthlyCost" | "unknown";
}

/**
 * Classify a gateway OTP_RATE_LIMITED error. The gateway's messages are:
 *   cooldown: "Please wait Ns before requesting another OTP for this number"
 *   scope:    "Too many OTP requests (phone|ip|application limit)"
 */
function classifyRateLimit(message: string): { scope: GatewayRequestResult["rateLimitScope"]; waitSeconds?: number } {
  const wait = message.match(/please wait (\d+)s?/i);
  if (wait) return { scope: "cooldown", waitSeconds: Number(wait[1]) };
  if (/phone limit/i.test(message)) return { scope: "phone" };
  if (/ip limit/i.test(message)) return { scope: "ip" };
  if (/application limit/i.test(message)) return { scope: "app" };
  return { scope: "unknown" };
}

/**
 * Classify a gateway QUOTA_EXCEEDED error. The gateway's messages are:
 *   "Daily SMS quota exceeded for this application"
 *   "Monthly SMS quota exceeded for this application"
 *   "Daily cost limit exceeded for this application"
 *   "Monthly cost limit exceeded for this application"
 *   "Cost quota exceeded for this application" (reservation-time)
 *
 * QUOTA_EXCEEDED is an operator-side configuration/capacity problem, NOT a
 * user rate limit — it must never be shown as «تعداد درخواست‌ها بیش از حد مجاز».
 */
function classifyQuota(message: string): GatewayRequestResult["quotaType"] {
  if (/daily cost/i.test(message)) return "dailyCost";
  if (/monthly cost/i.test(message)) return "monthlyCost";
  if (/daily sms/i.test(message)) return "dailySms";
  if (/monthly sms/i.test(message)) return "monthlySms";
  if (/cost quota/i.test(message)) return "dailyCost";
  return "unknown";
}

export interface GatewayVerifyResult {
  /** True only when the gateway confirmed the code in a single-use check. */
  verified: boolean;
  /** OTP_INVALID | OTP_EXPIRED | OTP_MAX_ATTEMPTS | ... */
  errorCode?: string;
  errorMessage?: string;
  status?: number;
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; request_id?: string; details?: unknown };
}

async function gatewayFetch(
  path: string,
  body: unknown,
  extraHeaders?: Record<string, string>,
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${OTP_GATEWAY_URL}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-api-key": OTP_GATEWAY_API_KEY,
      "x-api-secret": OTP_GATEWAY_API_SECRET,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json };
}

/**
 * Ask the gateway to generate an OTP and deliver it by SMS.
 * The response contains only metadata — never the code itself.
 */
export async function gatewayRequestOtp(e164: string, clientIp?: string): Promise<GatewayRequestResult> {
  try {
    const { status, body } = await gatewayFetch(
      "/api/v1/otp/request",
      { phone: e164, purpose: OTP_GATEWAY_PURPOSE },
      // Forward the real end-user IP so the gateway's per-IP limit applies to
      // each visitor individually instead of aggregating all of amirant's
      // traffic under the server's own container IP.
      clientIp ? { "x-forwarded-for": clientIp } : undefined,
    );

    if (status >= 200 && status < 300 && body?.request_id) {
      return {
        ok: true,
        requestId: body.request_id,
        expiresIn: body.expires_in,
        resendAfter: body.resend_after,
        status,
      };
    }

    const err = (body as ErrorEnvelope | null)?.error;
    const message = err?.message || `OTP gateway request failed (HTTP ${status})`;
    const isRateLimited = err?.code === "OTP_RATE_LIMITED" || (status === 429 && err?.code !== "QUOTA_EXCEEDED");
    const isQuota = err?.code === "QUOTA_EXCEEDED";
    const classified = isRateLimited ? classifyRateLimit(message) : null;
    return {
      ok: false,
      errorCode: err?.code || `GATEWAY_HTTP_${status}`,
      errorMessage: message,
      status,
      rateLimitScope: classified?.scope,
      retryAfterSeconds: classified?.waitSeconds,
      quotaType: isQuota ? classifyQuota(message) : undefined,
    };
  } catch (err: any) {
    console.error("[otp-gateway] request failed:", err?.message || err);
    return {
      ok: false,
      errorCode: "GATEWAY_UNREACHABLE",
      errorMessage: err?.message || "OTP gateway unreachable",
      status: 0,
    };
  }
}

/**
 * Submit the user-entered code to the gateway for single-use verification.
 * Business failures (wrong/expired code, too many attempts) arrive as
 * HTTP 200 with verified:false — infrastructure failures throw inside and
 * are reported with ok-less results instead.
 */
export async function gatewayVerifyOtp(e164: string, requestId: string, code: string): Promise<GatewayVerifyResult> {
  try {
    const { status, body } = await gatewayFetch("/api/v1/otp/verify", {
      request_id: requestId,
      phone: e164,
      code,
    });

    if (status >= 200 && status < 300) {
      return { verified: body?.verified === true, errorCode: body?.error, status };
    }

    const err = (body as ErrorEnvelope | null)?.error;
    return {
      verified: false,
      errorCode: err?.code || `GATEWAY_HTTP_${status}`,
      errorMessage: err?.message,
      status,
    };
  } catch (err: any) {
    console.error("[otp-gateway] verify failed:", err?.message || err);
    return {
      verified: false,
      errorCode: "GATEWAY_UNREACHABLE",
      errorMessage: err?.message || "OTP gateway unreachable",
      status: 0,
    };
  }
}

/** Stable identifier the gateway can correlate logs against. */
export function newGatewayTraceId(): string {
  return crypto.randomUUID();
}
