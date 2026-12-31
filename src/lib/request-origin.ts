import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isSameHost(rawUrl: string, expectedHost: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return parsed.host === expectedHost;
  } catch {
    return false;
  }
}

/**
 * Validates Origin and Referer headers against the request Host header
 * using exact URL host equality to defend against CSRF on state-changing requests.
 */
export async function validateRequestOrigin(
  request: NextRequest | Request
): Promise<NextResponse | null> {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const headersList = await headers();
  const host = headersList.get("host");
  const origin = headersList.get("origin");
  const referer = headersList.get("referer");

  if (!host || (!origin && !referer)) {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403 }
    );
  }

  if (origin && !isSameHost(origin, host)) {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403 }
    );
  }

  if (referer && !isSameHost(referer, host)) {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403 }
    );
  }

  return null;
}

