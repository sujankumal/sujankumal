import { NextRequest, NextResponse } from "next/server";
import { checkAdminAuth } from "./_middleware";
import { buildFilterConditions } from "./_filters";
import { resolveEntity } from "@/services/entity-resolver";
import { getFilterFields } from "@/config/entity-config";
import prisma from "@/../prisma/prisma";

const BLOCKED_FILTER_FIELDS = new Set([
  "password",
  "twoFactorSecret",
  "token",
  "sessionToken",
  "refresh_token",
  "access_token",
  "id_token",
]);

// GET - Read entities with pagination, sorting, search, and filtering
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const authError = await checkAdminAuth();
  if (authError) return authError;

  try {
    const { entity } = await context.params;
    const { searchParams } = new URL(request.url);

    // --- Pagination ---
    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") ?? "1", 10) || 1
    );
    const limit = Math.min(
      100, // max allowed
      Math.max(1, Number.parseInt(searchParams.get("limit") ?? "10", 10) || 10)
    );
    const skip = (page - 1) * limit;

    // --- Entity resolution ---
    const resolved = await resolveEntity(entity);
    if (resolved instanceof NextResponse) return resolved;

    const { config, model, serverConfig } = resolved;

    // --- Sorting ---
    const defaultSort = config?.defaultSort ?? { field: "id", order: "desc" };
    const requestedSortBy = searchParams.get("sortBy");
    const sortBy =
      requestedSortBy && config?.sortableFields?.includes(requestedSortBy)
        ? requestedSortBy
        : defaultSort.field;

    const requestedSortOrder = searchParams.get("sortOrder");
    const sortOrder: "asc" | "desc" =
      requestedSortOrder === "asc" || requestedSortOrder === "desc"
        ? requestedSortOrder
        : defaultSort.order;

    const orderBy: Record<string, "asc" | "desc"> = { [sortBy]: sortOrder };

    // --- Search & filters ---
    const search = searchParams.get("search") || "";
    const searchClause =
      search && typeof config.searchable === "function"
        ? config.searchable(search)
        : {};

    const allowedFilterFields = new Set(
      getFilterFields(entity)
        .map((field) => field.field)
        .filter((field) => !BLOCKED_FILTER_FIELDS.has(field))
    );
    if (config.primaryKey && !BLOCKED_FILTER_FIELDS.has(config.primaryKey)) {
      allowedFilterFields.add(config.primaryKey);
    }

    const filterConditions = buildFilterConditions(
      searchParams.get("filters"),
      allowedFilterFields
    );

    const hasSearch = searchClause && Object.keys(searchClause).length > 0;
    const whereClause =
      !hasSearch && filterConditions.length === 0
        ? {}
        : {
            AND: [
              ...(hasSearch ? [searchClause] : []),
              ...filterConditions,
            ],
          };

    // --- Query ---
    const includeClause = config?.include ?? {};
    const [items, total] = await prisma.$transaction([
      model.findMany({
        where: whereClause,
        orderBy,
        skip,
        take: limit,
        include: includeClause,
      }),
      model.count({ where: whereClause }),
    ]);

    const processedData = serverConfig?.afterRead
      ? await serverConfig.afterRead(items)
      : items;

    return NextResponse.json({
      items: processedData,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("[admin-api:GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
