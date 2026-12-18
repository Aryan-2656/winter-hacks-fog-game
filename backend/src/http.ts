import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import type { ErrorBody } from "../types.ts";

export const MAX_BODY_BYTES = 16 * 1024;

export type LambdaEvent = APIGatewayProxyEventV2;
export type LambdaResult = APIGatewayProxyStructuredResultV2;

// An error the caller can see. Anything else that gets thrown becomes a plain 500.
export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function badRequest(message: string): HttpError {
  return new HttpError(400, "bad_request", message);
}

function allowedOrigins(): string[] {
  const raw = process.env["ALLOWED_ORIGINS"] ?? "http://localhost:5173";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Echo the caller's origin if it's on the list, otherwise answer with the first allowed one.
// The browser then blocks anyone else. "*" in the list means anyone.
export function corsHeaders(event: LambdaEvent | undefined): Record<string, string> {
  const list = allowedOrigins();
  const origin = event?.headers?.["origin"] ?? event?.headers?.["Origin"];
  let allow = list[0] ?? "http://localhost:5173";
  if (list.includes("*")) allow = "*";
  else if (origin && list.includes(origin)) allow = origin;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

export function json(event: LambdaEvent | undefined, status: number, body: unknown): LambdaResult {
  return {
    statusCode: status,
    headers: { ...corsHeaders(event), "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

export function errorResult(event: LambdaEvent | undefined, err: unknown): LambdaResult {
  if (err instanceof HttpError) {
    const body: ErrorBody = { error: err.code, message: err.message };
    return json(event, err.status, body);
  }
  // Log the message only. The caller never sees it, and never sees a stack trace.
  console.error("unhandled error:", err instanceof Error ? err.message : String(err));
  const body: ErrorBody = { error: "internal", message: "Something went wrong on our side." };
  return json(event, 500, body);
}

export interface Reply {
  status: number;
  body: unknown;
}

// Wraps a handler body: answers OPTIONS, checks the method, turns throws into JSON errors.
export async function respond(
  event: LambdaEvent,
  method: "GET" | "POST",
  run: () => Promise<Reply>,
): Promise<LambdaResult> {
  try {
    const actual = event.requestContext?.http?.method;
    if (actual === "OPTIONS") {
      return { statusCode: 204, headers: corsHeaders(event), body: "" };
    }
    if (actual !== method) {
      throw new HttpError(405, "method_not_allowed", `Use ${method} for this route.`);
    }
    const reply = await run();
    return json(event, reply.status, reply.body);
  } catch (err) {
    return errorResult(event, err);
  }
}

// Reads a JSON object from the body. Rejects empty, oversized, non-JSON and non-object bodies.
export function readJsonObject(event: LambdaEvent): Record<string, unknown> {
  const raw = event.body;
  if (raw === undefined || raw === null || raw === "") throw badRequest("A JSON body is required.");
  const text = event.isBase64Encoded ? Buffer.from(raw, "base64").toString("utf8") : raw;
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    throw new HttpError(413, "payload_too_large", `The body must be ${MAX_BODY_BYTES / 1024} KB or less.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw badRequest("The body is not valid JSON.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw badRequest("The body must be a JSON object.");
  }
  return parsed as Record<string, unknown>;
}
