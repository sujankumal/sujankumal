import { NextRequest, NextResponse } from "next/server";
import { requireVerifiedUser } from "@/services/authorization";
import { validateRequestOrigin } from "@/lib/request-origin";

/**
 * Checks that the current session belongs to a verified admin user.
 * Returns a 401 response if not, or null if auth passes.
 */
export async function checkAdminAuth(): Promise<NextResponse | null> {
  const authorization = await requireVerifiedUser();
  return authorization.response;
}

/**
 * Validates the request origin / referer headers for CSRF protection.
 * Only applied to non-GET requests.
 * Returns a 403 response if the check fails, or null if it passes.
 */
export async function validateRequest(
  request: NextRequest
): Promise<NextResponse | null> {
  return validateRequestOrigin(request);
}
