import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { apiError } from "../../../api/api";
import { listReports, retryReport } from "../../../api/reportApi";

// This campaign's PDF reports (Admin), newest first. Re-checks every few seconds,
// and only while a report is still Pending / Working.

const PAGE = 20;
const POLL_MS = 4000;
const STUCK_MS = 2 * 60 * 1000; // Pending this long → the worker is probably not running

const isActive = (r) => r.Status === "Pending" || r.Status === "Working";
// Server timestamps are IST ("YYYY-MM-DD HH:MM:SS").
const serverTime = (s) => (s ? new Date(`${s.replace(" ", "T")}+05:30`).getTime() : 0);
const fmtSize = (b) => (!b ? "" : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const fmtDay = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function describe(r) {
  const o = r.Options || {};
  const walls = r.Wall_IDs?.length;
  const period =
    o.date_from || o.date_to
      ? o.date_from === o.date_to
        ? fmtDay(o.date_from)
        : `${o.date_from ? fmtDay(o.date_from) : "…"} – ${o.date_to ? fmtDay(o.date_to) : "…"}`
      : "";
  return [
    walls != null && `${walls} wall${walls !== 1 ? "s" : ""}`,
    period,
    o.include?.vendor_number === false ? "Client copy" : "Internal",
    o.prepared_for && `for ${o.prepared_for}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const STATUS_STYLE = {
  Pending: { bg: "rgba(247,201,72,0.15)", color: "#8a6800", label: "Waiting", Icon: Clock },
  Working: { bg: "rgba(10,184,168,0.12)", color: "#078a7e", label: "Building…", Icon: Loader2, spin: true },
  Done: { bg: "rgba(39,174,96,0.12)", color: "var(--color-success)", label: "Ready", Icon: CheckCircle2 },
  Failed: { bg: "rgba(201,42,42,0.1)", color: "var(--color-error)", label: "Failed", Icon: XCircle },
};

export default function ReportsPanel({ campaignId, campaignName, reloadSignal, onActiveChange }) {
  const [reports, setReports] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0); // time of the last fetch (for the "stuck" hint)
  const [retrying, setRetrying] = useState(null);
  const shownRef = useRef(PAGE); // how many rows are loaded, so polls refresh all of them

  const load = useCallback(
    async ({ openIt = false } = {}) => {
      try {
        const res = await listReports({ campaignId, limit: Math.min(100, shownRef.current) });
        if (!res.Status) return;
        const rows = res.Data || [];
        setReports(rows);
        setTotal(res.Total ?? rows.length);
        setCheckedAt(Date.now());
        onActiveChange?.(rows.filter(isActive).length);
        if (openIt || rows.some(isActive)) setOpen(true);
      } catch {
        /* 401 handled globally; otherwise keep the last list */
      } finally {
        setLoading(false);
      }
    },
    [campaignId, onActiveChange],
  );

  // First load, and again after a new report is queued (reloadSignal changes).
  useEffect(() => {
    load({ openIt: reloadSignal > 0 });
  }, [load, reloadSignal]);

  // Poll only while something is still being built.
  const anyActive = reports.some(isActive);
  useEffect(() => {
    if (!anyActive) return;
    const t = setTimeout(() => load(), POLL_MS);
    return () => clearTimeout(t);
  }, [anyActive, reports, load]);

  const loadMore = () => {
    shownRef.current += PAGE;
    load();
  };

  const retry = async (r) => {
    setRetrying(r.Report_ID);
    try {
      const res = await retryReport(r.Report_ID);
      if (!res.Status) toast.error(res.Message || "Couldn't retry");
      else toast.success(`Report #${r.Report_ID} queued again`);
      await load();
    } catch (err) {
      toast.error(apiError(err, "Couldn't retry"));
    } finally {
      setRetrying(null);
    }
  };

  const copyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied. Anyone with it can open this PDF (no login, doesn't expire).", { duration: 5000 });
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  if (loading || (!reports.length && !total)) return null;

  return (
    <div className="rounded-2xl mb-4 sm:mb-6 bg-bg-card border border-[color:var(--color-border)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 sm:px-5 py-3 text-left"
      >
        <FileText size={16} className="text-primary flex-shrink-0" />
        <span className="font-display font-bold uppercase tracking-wide text-sm text-text-primary">PDF Reports</span>
        <span className="text-xs text-text-muted">{total}</span>
        {anyActive && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "#078a7e" }}>
            <Loader2 size={12} className="animate-spin" /> building
          </span>
        )}
        <ChevronDown size={16} className={`ml-auto text-text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul className="border-t border-[color:var(--color-border)] divide-y divide-[color:var(--color-border)]">
          {reports.map((r) => {
            const st = STATUS_STYLE[r.Status] || STATUS_STYLE.Pending;
            const stuck = r.Status === "Pending" && checkedAt - serverTime(r.Created_AT) > STUCK_MS;
            return (
              <li key={r.Report_ID} className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono text-text-muted">#{r.Report_ID}</span>
                    <span className="text-sm font-semibold text-text-primary truncate">{r.Options?.title || campaignName || "Report"}</span>
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                      style={{ background: st.bg, color: st.color }}
                    >
                      <st.Icon size={12} className={st.spin ? "animate-spin" : ""} />
                      {st.label}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted mt-0.5">{describe(r)}</p>
                  {r.Status === "Done" && (
                    <p className="text-xs text-text-muted">
                      {[r.Pages && `${r.Pages} page${r.Pages !== 1 ? "s" : ""}`, fmtSize(r.File_Size)].filter(Boolean).join(" · ")}
                      {r.Skipped_Wall_IDs?.length > 0 && ` · skipped ${r.Skipped_Wall_IDs.join(", ")}`}
                    </p>
                  )}
                  {r.Error && (r.Status === "Failed" || r.Status === "Pending") && (
                    <p className="flex items-start gap-1.5 text-xs mt-0.5" style={{ color: "var(--color-error)" }}>
                      <XCircle size={13} className="flex-shrink-0 mt-px" />
                      <span>
                        {r.Status === "Pending" ? "Last try failed, will retry: " : ""}
                        {r.Error}
                      </span>
                    </p>
                  )}
                  {stuck && (
                    <p className="flex items-start gap-1.5 text-xs mt-0.5" style={{ color: "#8a6800" }}>
                      <AlertTriangle size={13} className="flex-shrink-0 mt-px" />
                      Still waiting. The report worker may not be running on the server; ask the backend team.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {r.Status === "Done" && r.Pdf_Url && (
                    <>
                      <a
                        href={r.Pdf_Url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-primary"
                      >
                        <ExternalLink size={13} /> Open PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => copyLink(r.Pdf_Url)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[color:var(--color-border)] text-text-secondary"
                      >
                        <Link2 size={13} /> Copy link
                      </button>
                    </>
                  )}
                  {r.Status === "Failed" && (
                    <button
                      type="button"
                      onClick={() => retry(r)}
                      disabled={retrying === r.Report_ID}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[color:var(--color-border)] text-text-secondary disabled:opacity-50"
                    >
                      <RotateCcw size={13} className={retrying === r.Report_ID ? "animate-spin" : ""} /> Retry
                    </button>
                  )}
                </div>
              </li>
            );
          })}
          {reports.length < total && (
            <li className="px-4 py-2 text-center">
              <button type="button" onClick={loadMore} className="text-xs font-semibold text-primary underline underline-offset-2">
                Load more ({total - reports.length})
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
