"use client";

// Which website pages bring in enquiries: visits, leads, WhatsApp clicks and won deals per page
// (GET /api/page-performance). Service pages added in the Service catalogue appear here as soon as they go live.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Info, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type Range = "7" | "30" | "90" | "all";
type Kind = "main" | "service" | "other";

interface PageRow {
  path: string;
  name: string;
  kind: Kind;
  live: boolean;
  visits: number;
  leads: number;
  whatsapp: number;
  won: number;
  lost: number;
  notProviding: number;
}

interface ReportResponse {
  success: boolean;
  message?: string;
  pages: PageRow[];
  unattributed: { leads: number; won: number };
  visitsAvailable: boolean;
  trackingSince: string | null;
}

/** A page row with its rates worked out. Rates are null when there is nothing to divide by. */
interface Scored extends PageRow {
  /** (leads + WhatsApp clicks) ÷ visits */
  conversion: number | null;
  /** won ÷ (leads − service not providing) */
  winRate: number | null;
}

type SortKey = "name" | "visits" | "leads" | "whatsapp" | "conversion" | "won" | "winRate";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "leads", label: "Leads" },
  { key: "visits", label: "Visits" },
  { key: "conversion", label: "Conversion" },
  { key: "whatsapp", label: "WhatsApp clicks" },
  { key: "won", label: "Won" },
  { key: "winRate", label: "Win rate" },
  { key: "name", label: "Page name" },
];

const RANGE_LABEL: Record<Range, string> = {
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
  all: "All time",
};

type TypeFilter = "all" | "main" | "service" | "gone";
const TYPE_LABEL: Record<TypeFilter, string> = {
  all: "All pages",
  main: "Main pages",
  service: "Service pages",
  gone: "No longer on site",
};

/** Below this many visits a conversion rate is noise, so no page is called best or weak on it. */
const MIN_VISITS = 30;

const pct = (value: number | null) =>
  value === null ? "—" : `${value >= 0.1 || value === 0 ? Math.round(value * 100) : (value * 100).toFixed(1)}%`;

function score(row: PageRow): Scored {
  const decided = row.leads - row.notProviding;
  return {
    ...row,
    conversion: row.visits > 0 ? (row.leads + row.whatsapp) / row.visits : null,
    winRate: decided > 0 ? row.won / decided : null,
  };
}

export default function PagePerformancePage() {
  const router = useRouter();
  const [range, setRange] = useState<Range>("30");
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [hideInactive, setHideInactive] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("leads");
  const [sortDesc, setSortDesc] = useState(true);

  const load = useCallback(async (target: Range) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/page-performance?range=${target}`, { cache: "no-store" });
      const body = (await res.json()) as ReportResponse;
      if (!res.ok || !body.success) throw new Error(body.message || "Couldn't load page performance.");
      setData(body);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load page performance.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on mount/range change; the fetcher sets state
    load(range);
  }, [load, range]);

  const scored = useMemo(() => (data?.pages ?? []).map(score), [data]);

  const totals = useMemo(() => {
    const sum = (key: "visits" | "leads" | "whatsapp" | "won" | "notProviding") => scored.reduce((n, row) => n + row[key], 0);
    const visits = sum("visits");
    const leads = sum("leads") + (data?.unattributed.leads ?? 0);
    const whatsapp = sum("whatsapp");
    return {
      visits,
      leads,
      whatsapp,
      won: sum("won") + (data?.unattributed.won ?? 0),
      // Site-wide rate from tracked pages only, so manual leads don't inflate it.
      conversion: visits > 0 ? (sum("leads") + whatsapp) / visits : null,
    };
  }, [scored, data]);

  // Best and weakest converters among pages with enough visits to judge.
  const { bestPath, weakPaths } = useMemo(() => {
    const judged = scored.filter((row) => row.live && row.visits >= MIN_VISITS && row.conversion !== null);
    const best = judged.reduce<Scored | null>(
      (top, row) => (row.conversion! > 0 && (!top || row.conversion! > top.conversion!) ? row : top),
      null,
    );
    const average = totals.conversion ?? 0;
    const weak = new Set(judged.filter((row) => row.conversion! < average / 2).map((row) => row.path));
    return { bestPath: best?.path ?? null, weakPaths: weak };
  }, [scored, totals.conversion]);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = scored.filter((row) => {
      if (needle && !row.name.toLowerCase().includes(needle) && !row.path.toLowerCase().includes(needle)) return false;
      if (type === "main" && row.kind !== "main") return false;
      if (type === "service" && row.kind !== "service") return false;
      if (type === "gone" && row.live) return false;
      if (hideInactive && row.visits + row.leads + row.whatsapp === 0) return false;
      return true;
    });
    const dir = sortDesc ? -1 : 1;
    return list.sort((a, b) => {
      if (sortKey === "name") return dir * a.name.localeCompare(b.name);
      const av = a[sortKey];
      const bv = b[sortKey];
      // Pages with no rate (no visits yet) always go last.
      if (av === null && bv === null) return a.name.localeCompare(b.name);
      if (av === null) return 1;
      if (bv === null) return -1;
      return av === bv ? a.name.localeCompare(b.name) : dir * (av - bv);
    });
  }, [scored, search, type, hideInactive, sortKey, sortDesc]);

  const topConversion = useMemo(() => Math.max(0, ...rows.map((row) => row.conversion ?? 0)), [rows]);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(key !== "name");
    }
  };

  const openLeads = (path: string) => router.push(`/dashboard/leads?pagePath=${encodeURIComponent(path)}`);

  const sortHead = (k: SortKey, label: string, className?: string) => (
    <TableHead key={k} className={cn("text-xs font-medium text-muted-foreground", className)}>
      <button
        type="button"
        onClick={() => sortBy(k)}
        className={cn(
          "inline-flex items-center gap-1 hover:text-foreground",
          sortKey === k && "text-foreground",
          className?.includes("text-right") && "flex-row-reverse",
        )}
      >
        {label}
        {sortKey === k ? (
          sortDesc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        )}
      </button>
    </TableHead>
  );

  const pageName = (row: Scored) => (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="truncate text-sm font-medium text-foreground-light" title={row.name}>
          {row.name}
        </span>
        {row.path === bestPath && <Badge variant="success">Best converter</Badge>}
        {weakPaths.has(row.path) && <Badge variant="warning">Needs work</Badge>}
        {!row.live && <Badge variant="secondary">Not on site</Badge>}
      </div>
      <span className="truncate text-xs text-muted-foreground">{row.path}</span>
    </div>
  );

  const anyFilter = search.trim() !== "" || type !== "all" || hideInactive;

  return (
    <div className="min-h-screen w-full bg-background px-4 py-6 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground mb-1">Page performance</h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Which website pages bring in enquiries. A page with few visits but a high conversion is worth sending more
              traffic to; a busy page with low conversion needs better content or a clearer call to action. New service
              pages appear here automatically.
            </p>
          </div>
          <div className="flex w-full shrink-0 gap-2 sm:w-auto">
            <Select value={range} onValueChange={(value) => setRange(value as Range)}>
              <SelectTrigger className="w-full sm:w-[150px]" aria-label="Date range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(RANGE_LABEL) as Range[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {RANGE_LABEL[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => load(range)} disabled={loading} aria-label="Refresh">
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </Button>
          </div>
        </div>

        {data && !data.visitsAvailable && (
          <div className="flex gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Visits aren&apos;t being counted yet: the database is missing the page visits table. Run
              prisma/sql/2026-12-04-page-views.sql on the database. Leads and WhatsApp clicks below are complete.
            </p>
          </div>
        )}

        {/* Totals */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            { label: "Visits", value: totals.visits.toLocaleString("en-IN") },
            { label: "Leads", value: totals.leads.toLocaleString("en-IN") },
            { label: "WhatsApp clicks", value: totals.whatsapp.toLocaleString("en-IN") },
            { label: "Conversion", value: pct(totals.conversion), hint: "(leads + WhatsApp) ÷ visits" },
            { label: "Won", value: totals.won.toLocaleString("en-IN") },
          ].map((stat, i) => (
            <Card key={stat.label} className={cn("gap-1 py-4", i === 4 && "col-span-2 lg:col-span-1")}>
              <CardContent className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground" title={stat.hint}>
                  {stat.label}
                </p>
                <p className="text-2xl font-semibold tabular-nums">{loading && !data ? "—" : stat.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Search, filter, sort */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search pages by name or address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <Select value={type} onValueChange={(value) => setType(value as TypeFilter)}>
              <SelectTrigger className="w-full sm:w-[170px]" aria-label="Page type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(TYPE_LABEL) as TypeFilter[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {TYPE_LABEL[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Select value={sortKey} onValueChange={(value) => sortBy(value as SortKey)}>
                <SelectTrigger className="w-full sm:w-[170px]" aria-label="Sort by">
                  <span className="text-muted-foreground">Sort:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORTS.map((s) => (
                    <SelectItem key={s.key} value={s.key}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setSortDesc((d) => !d)}
                aria-label={sortDesc ? "Sorted high to low" : "Sorted low to high"}
                title={sortDesc ? "High to low" : "Low to high"}
                className="shrink-0"
              >
                {sortDesc ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
              </Button>
            </div>
            <Button
              variant={hideInactive ? "secondary" : "outline"}
              onClick={() => setHideInactive((v) => !v)}
              aria-pressed={hideInactive}
              className="col-span-2 sm:col-span-1"
            >
              {hideInactive ? "Showing active only" : "Hide pages with no activity"}
            </Button>
          </div>
        </div>

        {/* Desktop table */}
        <div className="hidden rounded-lg border bg-card p-4 lg:block">
          <Table className="table-fixed">
            <colgroup>
              <col />
              <col className="w-[96px]" />
              <col className="w-[88px]" />
              <col className="w-[104px]" />
              <col className="w-[150px]" />
              <col className="w-[72px]" />
              <col className="w-[96px]" />
              <col className="w-[36px]" />
            </colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {sortHead("name", "Page")}
                {sortHead("visits", "Visits", "text-right")}
                {sortHead("leads", "Leads", "text-right")}
                {sortHead("whatsapp", "WhatsApp", "text-right")}
                {sortHead("conversion", "Conversion")}
                {sortHead("won", "Won", "text-right")}
                {sortHead("winRate", "Win rate", "text-right")}
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && !data ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i} className="hover:bg-transparent">
                    <TableCell colSpan={8}>
                      <div className="h-8 animate-pulse rounded bg-muted" />
                    </TableCell>
                  </TableRow>
                ))
              ) : rows.length > 0 ? (
                rows.map((row) => (
                  <TableRow
                    key={row.path}
                    onClick={() => openLeads(row.path)}
                    className="group cursor-pointer hover:bg-muted/40"
                    title="See this page's leads"
                  >
                    <TableCell className="whitespace-normal">
                      {pageName(row)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.visits.toLocaleString("en-IN")}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{row.leads}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.whatsapp}</TableCell>
                    <TableCell>
                      <ConversionBar value={row.conversion} max={topConversion} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.won}</TableCell>
                    <TableCell className="text-right tabular-nums">{pct(row.winRate)}</TableCell>
                    <TableCell>
                      <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100" />
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    {anyFilter ? "No pages match your filters" : "No pages yet"}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Phones and tablets: one card per page */}
        <div className="divide-y rounded-lg border bg-card lg:hidden">
          {loading && !data ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-2 p-4">
                <div className="h-4 w-40 animate-pulse rounded bg-muted" />
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
                <div className="h-10 animate-pulse rounded bg-muted" />
              </div>
            ))
          ) : rows.length > 0 ? (
            rows.map((row) => (
              <button
                key={row.path}
                type="button"
                onClick={() => openLeads(row.path)}
                className="flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-muted/40"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  {pageName(row)}
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
                <dl className="grid w-full grid-cols-3 gap-x-3 gap-y-2 text-xs">
                  <Stat label="Visits" value={row.visits.toLocaleString("en-IN")} />
                  <Stat label="Leads" value={String(row.leads)} strong />
                  <Stat label="WhatsApp" value={String(row.whatsapp)} />
                  <Stat label="Conversion" value={pct(row.conversion)} />
                  <Stat label="Won" value={String(row.won)} />
                  <Stat label="Win rate" value={pct(row.winRate)} />
                </dl>
              </button>
            ))
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {anyFilter ? "No pages match your filters" : "No pages yet"}
            </p>
          )}
        </div>

        {/* How to read it */}
        <div className="space-y-1 text-xs text-muted-foreground">
          {data && data.unattributed.leads > 0 && (
            <p>
              {data.unattributed.leads} {data.unattributed.leads === 1 ? "lead isn't" : "leads aren't"} tied to a page
              (added by hand, or sent before pages were recorded) and {data.unattributed.leads === 1 ? "is" : "are"} only
              in the totals.{" "}
              <Link href="/dashboard/leads" className="underline underline-offset-2">
                See all leads
              </Link>
            </p>
          )}
          <p>
            Conversion = (leads + WhatsApp clicks) ÷ visits. Win rate = won ÷ leads, not counting “Service Not Providing” (work you don’t offer). A visit counts once
            per page per browser tab.
            {data?.trackingSince &&
              ` Visits are counted from ${new Date(data.trackingSince).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.`}
            {` “Best converter” and “Needs work” only consider pages with at least ${MIN_VISITS} visits.`}
          </p>
        </div>
      </div>
    </div>
  );
}

function ConversionBar({ value, max }: { value: number | null; max: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-11 shrink-0 text-sm tabular-nums">{pct(value)}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        {value !== null && max > 0 && (
          <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />
        )}
      </span>
    </div>
  );
}

function Stat({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular-nums text-foreground-light", strong && "font-semibold text-foreground")}>{value}</dd>
    </div>
  );
}
