import prisma from "@/app/lib/config/db";
import { intParam } from "@/app/lib/utils/pagination";
import { LeadStatus, Prisma } from "@prisma/client";
import { sendLeadNotification } from "@/app/lib/config/email";
import { withMongoId } from "@/app/lib/utils/serialize";
import { getCorsHeaders } from "@/app/lib/utils/corsHeader";
import { NextRequest, NextResponse, after } from "next/server";
import { requirePermission } from "@/app/lib/utils/authorization";
import { PERMISSIONS } from "@/app/lib/constants/permissions";
import { JOIN_LEAD_SOURCE } from "@/utils/joinForm";
import { isJoinSource, leadSourceError } from "@/app/lib/utils/leadSource";
import { normalizePhoneNumber, validateLeadFields } from "@/utils/leadForm";
import { PAGE_LABEL, PAGE_URL_LABEL, pageLabel } from "@/utils/leadPage";

/**
 * Every website page leads came from, as readable flags ("Home page", "Service page: SEO") with their counts.
 * `values` are the raw saved "Page" values behind each flag: older leads saved the bare path ("/").
 */
async function leadPages() {
  const rows = await prisma.$queryRaw<{ page: string | null; count: bigint }[]>`
    SELECT JSON_UNQUOTE(JSON_EXTRACT(form_data, '$."Page"')) AS page, COUNT(*) AS count
    FROM leads
    WHERE leadSource <> ${JOIN_LEAD_SOURCE} AND JSON_EXTRACT(form_data, '$."Page"') IS NOT NULL
    GROUP BY page`;
  const pages = new Map<string, { page: string; count: number; values: string[] }>();
  for (const row of rows) {
    const raw = String(row.page ?? "").trim();
    if (!raw) continue;
    const label = raw.startsWith("/") ? pageLabel(raw) : raw;
    const entry = pages.get(label) ?? { page: label, count: 0, values: [] };
    entry.count += Number(row.count);
    entry.values.push(raw);
    pages.set(label, entry);
  }
  return [...pages.values()].sort((a, b) => b.count - a.count);
}

export async function OPTIONS(req: NextRequest) {
  return NextResponse.json({}, { headers: getCorsHeaders(req) });
}

// POST - Create Lead (Step 1)
// ── Validation (same rules as the website forms: utils/leadForm.ts) ──

/** Trim values, drop empties, and cap sizes so only real data reaches the DB. */
function sanitizeFormData(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, 20)) {
    const k = String(key).trim().slice(0, 100);
    const v = String(value ?? "").trim().slice(0, 2000);
    if (k && v) clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);
  // Dashboard "Add Lead" only. The website forms post to /api/lead/homepage,
  // /contact and /join (shared secret); left open, this route let anyone
  // create leads and trigger notification emails.
  const admin = await requirePermission(req, PERMISSIONS.LEADS_MANAGE);
  if (admin instanceof NextResponse) return admin;
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Request body must be a JSON object" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Common fields shared by every website form; everything form-specific
    // arrives in body.formData as {"Field Label": value} pairs.
    const fieldErrors = validateLeadFields(body);
    const validationError = Object.values(fieldErrors)[0];
    if (validationError) {
      return NextResponse.json(
        { success: false, message: validationError, fieldErrors },
        { status: 400, headers: corsHeaders }
      );
    }

    if (body.formData !== undefined && (body.formData === null || typeof body.formData !== "object" || Array.isArray(body.formData))) {
      return NextResponse.json(
        { success: false, message: "formData must be an object" },
        { status: 400, headers: corsHeaders }
      );
    }

    const sourceError = body.leadSource === undefined ? null : leadSourceError(body.leadSource);
    if (sourceError) {
      return NextResponse.json(
        { success: false, message: sourceError, fieldErrors: { leadSource: sourceError } },
        { status: 400, headers: corsHeaders }
      );
    }

    // Website visitors always create "new" leads; the dashboard's "Add Lead"
    // form may pick a status, which is honoured only for a logged-in admin.
    let status: LeadStatus = "new";
    if (typeof body.status === "string" && (Object.values(LeadStatus) as string[]).includes(body.status)) {
      status = body.status as LeadStatus;
    }

    // Every submission is its own lead — the same person submitting from a
    // different page (or twice) must never overwrite an earlier lead.
    const lead = await prisma.lead.create({
      data: {
        name: String(body.name).trim(),
        email: String(body.email).trim().toLowerCase(),
        phoneNo: normalizePhoneNumber(String(body.phoneNo)) ?? String(body.phoneNo).trim(),
        // The Join Our Crew source is reserved for the verified /api/lead/join route.
        leadSource: (typeof body.leadSource === "string" && body.leadSource.trim()) || "Website",
        formData: sanitizeFormData(body.formData) as Prisma.InputJsonValue | undefined,
        status,
      },
    });

    // Notify the admin after the response is sent; after() keeps serverless
    // hosts alive until it finishes, so a slow mail server never delays anyone.
    after(() =>
      sendLeadNotification({
        name: lead.name,
        email: lead.email,
        phoneNo: lead.phoneNo,
        leadSource: lead.leadSource,
        formData: lead.formData as Record<string, string> | null,
        createdAt: lead.createdAt,
      }),
    );

    return NextResponse.json(
      {
        success: true,
        message: "Lead created successfully",
        leadId: lead.id,
        data: withMongoId(lead),
      },
      {
        status: 201,
        headers: corsHeaders,
      }
    );
  } catch (error) {
    console.log("Error while storing lead data in DB", error);
    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error - Storing Lead data",
        ...(process.env.NODE_ENV === "development" ? { error: error instanceof Error ? error.message : String(error) } : {}),
      },
      {
        status: 500,
        headers: corsHeaders,
      }
    );
  }
}

// GET - Fetch Leads (leads.view). Join Our Crew worker applications are listed
// separately by /api/applications, so they are excluded here.
export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req);

  try {
    const userResult = await requirePermission(req, PERMISSIONS.LEADS_VIEW);
    if (userResult instanceof NextResponse) {
      return userResult; // Unauthorized response
    }
    const userId = userResult.id;
    if (!userId) {
      return NextResponse.json(
        { message: "Unauthorized. Please login to access leads." },
        { status: 401, headers: corsHeaders }
      );
    }

    const { searchParams } = new URL(req.url);

    // Pagination parameters
    const page = Math.max(1, intParam(searchParams.get("page"), 1));
    const limit = Math.min(100, Math.max(1, intParam(searchParams.get("limit"), 10)));
    const skip = (page - 1) * limit;

    // Filter parameters. Each may repeat (?status=new&status=potential) to match any of the values.
    const listParam = (name: string, max = 200) =>
      [...new Set(searchParams.getAll(name).map((v) => v.trim().slice(0, max)).filter(Boolean))];
    // An invalid status value would make Prisma throw on the enum, so treat it as matching nothing instead.
    const statuses = listParam("status");
    const requestedSources = listParam("source", 500);
    // The Join Our Crew source is never listed here, so asking only for it matches nothing.
    const sourceList = requestedSources.filter((s) => !isJoinSource(s));
    const noMatch =
      statuses.some((s) => !(Object.values(LeadStatus) as string[]).includes(s)) ||
      (requestedSources.length > 0 && sourceList.length === 0);

    const query: Prisma.LeadWhereInput = { leadSource: { not: JOIN_LEAD_SOURCE } };
    if (statuses.length) {
      query.status = statuses.length === 1 ? (statuses[0] as LeadStatus) : { in: statuses as LeadStatus[] };
    }
    // Exact sources, as listed in `sources` below (Source filter in the dashboard).
    if (sourceList.length) {
      // AND keeps the exclusion above: MySQL matches sources case-insensitively.
      query.AND = [{ leadSource: sourceList.length === 1 ? sourceList[0] : { in: sourceList } }];
    }

    // Website page the lead came from (Page filter in the dashboard), matching both its readable flag and any
    // older leads that saved only the path.
    const pageFilters = listParam("leadPage");
    const pages = await leadPages();
    if (pageFilters.length) {
      const values = pageFilters.flatMap((f) => pages.find((p) => p.page === f)?.values ?? [f]);
      query.AND = [
        ...(Array.isArray(query.AND) ? query.AND : query.AND ? [query.AND] : []),
        { OR: values.map((value) => ({ formData: { path: `$."${PAGE_LABEL}"`, equals: value } })) },
      ];
    }

    // Exact website path (Page performance → a page's leads). Newer leads keep it in "Page URL", older ones in "Page".
    const pagePath = (searchParams.get("pagePath") ?? "").trim().slice(0, 200);
    if (pagePath.startsWith("/")) {
      query.AND = [
        ...(Array.isArray(query.AND) ? query.AND : query.AND ? [query.AND] : []),
        {
          OR: [
            { formData: { path: `$."${PAGE_URL_LABEL}"`, equals: pagePath } },
            { formData: { path: `$."${PAGE_LABEL}"`, equals: pagePath } },
          ],
        },
      ];
    }

    // Search across every lead, not just the page on screen: name, email, phone, source, and the company and
    // message from the enquiry form. A phone typed with spaces or a country code ("+91 98765 43210") is matched
    // on its digits, as numbers are saved "+91 9876543210".
    const search = (searchParams.get("search") ?? "").trim().slice(0, 100);
    if (search) {
      const digits = search.replace(/\D/g, "");
      const phoneTerm = /^[\d\s()+-]+$/.test(search) && digits.length >= 3 ? digits.slice(-10) : search;
      const or: Prisma.LeadWhereInput[] = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phoneNo: { contains: phoneTerm } },
        { leadSource: { contains: search } },
        ...["Company", "Message", PAGE_LABEL].map((field) => ({
          formData: { path: `$."${field}"`, string_contains: search },
        })),
      ];
      query.AND = [...(Array.isArray(query.AND) ? query.AND : query.AND ? [query.AND] : []), { OR: or }];
    }

    // Get total count for pagination
    const total = noMatch ? 0 : await prisma.lead.count({ where: query });

    // Fetch leads with pagination
    const leads = noMatch
      ? []
      : await prisma.lead.findMany({
          where: query,
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
        });

    const serializedLeads = leads.map((lead) => withMongoId(lead));

    // Every source with its lead count, for the dashboard's Source filter.
    const sourceGroups = await prisma.lead.groupBy({
      by: ["leadSource"],
      where: { leadSource: { not: JOIN_LEAD_SOURCE } },
      _count: { _all: true },
      orderBy: { _count: { leadSource: "desc" } },
    });
    const sources = sourceGroups.map((g) => ({ source: g.leadSource, count: g._count._all }));

    // Calculate pagination info
    const totalPages = Math.ceil(total / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    return NextResponse.json(
      {
        success: true,
        message: "Fetched Leads Data successfully",
        leadCount: total,
        leads: serializedLeads,
        sources,
        pages: pages.map(({ page, count }) => ({ page, count })),
        pagination: {
          currentPage: page,
          totalPages,
          totalCount: total,
          limit,
          hasNextPage,
          hasPrevPage,
        },
      },
      { status: 200, headers: corsHeaders }
    );
  } catch (error) {
    console.log("Error fetching leads", error);
    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error - Fetching leads",
        ...(process.env.NODE_ENV === "development" ? { error: error instanceof Error ? error.message : String(error) } : {}),
      },
      { status: 500, headers: corsHeaders }
    );
  }
}
