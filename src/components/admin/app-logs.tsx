import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ArchivePagination } from "@/components/archive/archive-shell";
import { getAdminLogs } from "@/server/services/admin-logs-service";

const stamp = (date: Date) => `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
const badge: Record<string, string> = {
  ERROR: "bg-error-tint text-error",
  WARN: "bg-warning-tint text-warning",
  INFO: "bg-paper text-muted",
};

export async function AppLogs({ params }: { params: Record<string, string | string[] | undefined> }) {
  const data = await getAdminLogs(params);
  const link = (page: number) => `/admin?${new URLSearchParams({ view: "logs", level: data.query.level, source: data.query.source, search: data.query.search, page: String(page) })}`;
  return <section className="space-y-4" aria-labelledby="logs-heading">
    <div>
      <h2 id="logs-heading" className="font-display text-2xl">Server logs</h2>
      <p className="mt-2 text-sm text-muted">Errors and warnings recorded by the app, newest activity first. A repeating event is one row with a count. Messages are redacted: no emails, IP addresses, tokens or ids are stored. Entries are removed after 30 days.</p>
    </div>
    <dl className="grid gap-4 sm:grid-cols-3">
      {[["Errors, last 24 hours", data.last24h.ERROR], ["Warnings, last 24 hours", data.last24h.WARN], ["Matching entries", data.total]].map(([label, value]) =>
        <div key={label} className="rounded-xl border border-line bg-surface p-5"><dt className="text-sm text-muted">{label}</dt><dd className="mt-2 font-display text-3xl text-ink">{value}</dd></div>)}
    </dl>
    <form className="grid items-end gap-3 sm:grid-cols-4" method="get">
      <input type="hidden" name="view" value="logs" />
      <div className="space-y-2"><label htmlFor="log-level" className="text-sm text-ink">Level</label>
        <Select id="log-level" name="level" defaultValue={data.query.level}><option value="ALL">All</option><option value="ERROR">Errors</option><option value="WARN">Warnings</option><option value="INFO">Info</option></Select></div>
      <div className="space-y-2"><label htmlFor="log-source" className="text-sm text-ink">Area</label>
        <Select id="log-source" name="source" defaultValue={data.query.source}><option value="">All areas</option>{data.sources.map((source) => <option key={source} value={source}>{source}</option>)}</Select></div>
      <div className="space-y-2"><label htmlFor="log-search" className="text-sm text-ink">Search text</label><Input id="log-search" name="search" defaultValue={data.query.search} maxLength={80} /></div>
      <Button type="submit" variant="secondary">Apply filters</Button>
    </form>
    {!data.rows.length ? <p className="text-sm text-muted">No log entries match. That is good news if you were looking for errors.</p> : null}
    {data.rows.map((row) => <article key={row.id} className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-1 text-xs font-medium ${badge[row.level] ?? badge.INFO}`}>{row.level}</span><span className="font-mono text-sm text-ink">{row.source}</span>{row.route ? <span className="break-all font-mono text-xs text-muted">{row.route}</span> : null}</div>
        <p className="text-xs text-muted">{row.count.toLocaleString()} time{row.count === 1 ? "" : "s"}</p>
      </div>
      <p className="break-words text-sm text-ink">{row.message}</p>
      {row.detail ? <details><summary className="cursor-pointer text-sm text-primary">Error details</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-paper p-3 font-mono text-xs text-ink">{row.detail}</pre></details> : null}
      <p className="text-xs text-muted">First seen {stamp(row.firstSeenAt)} · Last seen {stamp(row.lastSeenAt)}</p>
    </article>)}
    <ArchivePagination page={data.page} more={data.page < data.pages} href={link} />
  </section>;
}
