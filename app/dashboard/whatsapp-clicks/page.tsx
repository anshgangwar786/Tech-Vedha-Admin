"use client";

// Clicks on the website's WhatsApp buttons (Tech-Vedha-frontend → /api/whatsapp-clicks).
// WhatsApp doesn't tell us who the visitor is, so these are counts by page, button and source, not leads.
// Enquiries sent with the form's "Prefer WhatsApp?" button are saved as real leads ("… (via WhatsApp)").

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface Click {
  id: string;
  page: string;
  button: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrer: string | null;
  createdAt: string;
}

type Ranked = { label: string; count: number }[];

interface ClicksResponse {
  success: boolean;
  message?: string;
  totals: { today: number; last7Days: number; last30Days: number; allTime: number };
  top: { pages: Ranked; buttons: Ranked; sources: Ranked; referrers: Ranked };
  clicks: Click[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalCount: number;
    limit: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

const LIMIT = 20;

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "google / cpc · diwali-sale", "instagram.com (link)", or "Direct". */
function sourceOf(click: Click) {
  if (click.utmSource) {
    const base = click.utmMedium ? `${click.utmSource} / ${click.utmMedium}` : click.utmSource;
    return click.utmCampaign ? `${base} · ${click.utmCampaign}` : base;
  }
  return click.referrer ? `${click.referrer} (link)` : "Direct";
}

function RankedCard({ title, description, rows, empty }: { title: string; description: string; rows: Ranked; empty: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-2.5">
            {rows.map((row) => (
              <li key={row.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate" title={row.label}>{row.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{row.count}</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(row.count / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function WhatsappClicksPage() {
  const [data, setData] = useState<ClicksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const load = useCallback(async (target: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/whatsapp-clicks?page=${target}&limit=${LIMIT}`, { cache: "no-store" });
      const body = (await res.json()) as ClicksResponse;
      if (!res.ok || !body.success) throw new Error(body.message || "Couldn't load WhatsApp clicks.");
      setData(body);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load WhatsApp clicks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount/page change; the fetcher sets state
    load(page);
  }, [load, page]);

  const totals = data?.totals;
  const sources = data ? [...data.top.sources, ...data.top.referrers.map((r) => ({ ...r, label: `${r.label} (link)` }))] : [];
  sources.sort((a, b) => b.count - a.count);

  return (
    <div className="min-h-screen w-full bg-background px-4 py-6 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground mb-1">WhatsApp clicks</h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Every click on a WhatsApp button on the website. WhatsApp doesn&apos;t share who clicked, so match these
              against your WhatsApp chats. Enquiry forms sent through WhatsApp are saved in{" "}
              <Link href="/dashboard/leads" className="underline underline-offset-2">Leads</Link> as &ldquo;(via WhatsApp)&rdquo;.
            </p>
          </div>
          <Button variant="outline" onClick={() => load(page)} disabled={loading} className="w-full shrink-0 sm:w-auto">
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Totals */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Today", value: totals?.today },
            { label: "Last 7 days", value: totals?.last7Days },
            { label: "Last 30 days", value: totals?.last30Days },
            { label: "All time", value: totals?.allTime },
          ].map((stat) => (
            <Card key={stat.label} className="gap-1 py-4">
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                <p className="text-2xl font-semibold tabular-nums">{stat.value ?? "—"}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Breakdowns (last 30 days) */}
        <div className="grid gap-4 lg:grid-cols-3">
          <RankedCard title="Top pages" description="Last 30 days" rows={data?.top.pages ?? []} empty="No clicks yet" />
          <RankedCard title="Top buttons" description="Last 30 days" rows={data?.top.buttons ?? []} empty="No clicks yet" />
          <RankedCard
            title="Where visitors came from"
            description="Last 30 days · UTM source or referring site"
            rows={sources.slice(0, 8)}
            empty="No campaign or referral data yet: all visits were direct"
          />
        </div>

        {/* Recent clicks */}
        <div className="rounded-lg border bg-card p-2 sm:p-4">
          <Table className="min-w-[680px] table-fixed">
            <colgroup>
              <col className="w-[140px]" />
              <col />
              <col className="w-[26%]" />
              <col className="w-[28%]" />
            </colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs font-medium text-muted-foreground">When</TableHead>
                <TableHead className="text-xs font-medium text-muted-foreground">Page</TableHead>
                <TableHead className="text-xs font-medium text-muted-foreground">Button</TableHead>
                <TableHead className="text-xs font-medium text-muted-foreground">Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && !data ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">Loading…</TableCell>
                </TableRow>
              ) : !data || data.clicks.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                    <MessageCircle className="mx-auto mb-2 h-5 w-5" />
                    No WhatsApp clicks recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                data.clicks.map((click) => (
                  <TableRow key={click.id}>
                    <TableCell className="text-sm tabular-nums text-muted-foreground">{formatWhen(click.createdAt)}</TableCell>
                    <TableCell className="truncate text-sm" title={click.page}>{click.page}</TableCell>
                    <TableCell className="truncate text-sm" title={click.button}>{click.button}</TableCell>
                    <TableCell className="truncate text-sm text-muted-foreground" title={sourceOf(click)}>{sourceOf(click)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {data && data.pagination.totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-lg border bg-card p-4">
            <div className="text-center text-sm text-muted-foreground sm:text-left">
              Showing {(data.pagination.currentPage - 1) * data.pagination.limit + 1} to{" "}
              {Math.min(data.pagination.currentPage * data.pagination.limit, data.pagination.totalCount)} of{" "}
              {data.pagination.totalCount} clicks
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={!data.pagination.hasPrevPage || loading} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4" /> Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {data.pagination.currentPage} of {data.pagination.totalPages}
              </span>
              <Button variant="outline" size="sm" disabled={!data.pagination.hasNextPage || loading} onClick={() => setPage((p) => p + 1)}>
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
