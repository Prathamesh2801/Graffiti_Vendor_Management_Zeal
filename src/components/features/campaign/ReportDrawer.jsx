import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Building2,
  CalendarRange,
  Check,
  FileText,
  Images,
  LayoutList,
  ListChecks,
  Loader2,
  LockKeyhole,
  Columns2,
  Square,
  Type,
  Users,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { apiError } from "../../../api/api";
import { getReportOptions, requestReport } from "../../../api/reportApi";

// "New PDF report" drawer (Admin). Builds the request for Report/report.php.
// Checkbox labels come from GET ?options=1, so new backend options show up on their own.

const SECTIONS = ["cover", "summary", "campaign_details", "wall_list", "wall_pages"];
const WALL_INFO = ["status", "address", "location", "map_link", "vendor_name", "vendor_number", "dates"];
const PHOTO_ITEMS = ["photos", "photo_captions"];
const ALL_STATUSES = ["Pending", "Approved", "Rejected", "Completed"];

// A preset only sets what differs from "everything on".
const PRESETS = {
  client: {
    label: "Client copy",
    Icon: Building2,
    hint: "No vendor mobile numbers · Completed walls · approved photos",
    include: { vendor_number: false },
    statuses: ["Completed"],
    photoFilter: "approved",
  },
  internal: {
    label: "Internal (everything)",
    Icon: LockKeyhole,
    hint: "Every detail, including vendor mobile numbers and all photos",
    include: {},
    photoFilter: "all",
  },
};

export default function ReportDrawer({ campaign, selectedIds, initialStatus, initialFrom, initialTo, onClose, onQueued }) {
  const [options, setOptions] = useState(null);
  const [preset, setPreset] = useState("client");
  const [mode, setMode] = useState(selectedIds.length ? "selected" : "status");
  const [statuses, setStatuses] = useState(initialStatus ? [initialStatus] : ["Completed"]);
  const [dateFrom, setDateFrom] = useState(initialFrom || "");
  const [dateTo, setDateTo] = useState(initialTo || "");
  const [title, setTitle] = useState(""); // empty → the server uses the campaign name
  const [preparedFor, setPreparedFor] = useState("");
  const [include, setInclude] = useState(PRESETS.client.include); // overrides; missing key = on
  const [photoFilter, setPhotoFilter] = useState("approved");
  const [perRow, setPerRow] = useState(2);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getReportOptions()
      .then((res) => (res.Status ? setOptions(res.Data) : setError(res.Message || "Couldn't load report options")))
      .catch((err) => setError(apiError(err, "Couldn't load report options")));
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const labels = options?.Include || {};
  const keys = Object.keys(labels);
  const on = (k) => include[k] !== false;
  const otherKeys = keys.filter((k) => ![...SECTIONS, ...WALL_INFO, ...PHOTO_ITEMS].includes(k));

  const applyPreset = (name) => {
    const p = PRESETS[name];
    setPreset(name);
    setInclude(p.include);
    setPhotoFilter(p.photoFilter);
    if (p.statuses) setStatuses(p.statuses);
    setError("");
  };
  const custom = (fn) => (...args) => {
    setPreset("custom");
    setError("");
    fn(...args);
  };
  const toggle = custom((k) => setInclude((prev) => ({ ...prev, [k]: !(prev[k] !== false) })));
  const toggleStatus = custom((s) =>
    setStatuses((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s])),
  );

  // Rules the server would reject (or that make no sense), shown before sending.
  const noSection = keys.length > 0 && !SECTIONS.some(on);
  const wallInfoUsed = on("wall_list") || on("wall_pages");
  const photosUsed = on("wall_pages") && on("photos");
  const problem = noSection
    ? "Keep at least one section (cover, summary, campaign details, table or wall pages)."
    : mode === "status" && statuses.length === 0
      ? "Choose at least one wall status."
      : mode === "selected" && selectedIds.length === 0
        ? "No walls are ticked on the page."
        : "";

  const submit = async (e) => {
    e.preventDefault();
    if (problem) return setError(problem);
    setSending(true);
    setError("");
    try {
      const res = await requestReport({
        campaign_id: campaign.id,
        ...(title.trim() && { title: title.trim() }),
        ...(preparedFor.trim() && { prepared_for: preparedFor.trim() }),
        ...(mode === "selected" ? { wall_ids: selectedIds } : { wall_status: statuses }),
        ...(dateFrom && { date_from: dateFrom }),
        ...(dateTo && { date_to: dateTo }),
        include: Object.fromEntries(keys.map((k) => [k, on(k)])),
        photo_filter: photoFilter,
        photos_per_row: perRow,
      });
      if (!res.Status) return setError(res.Message || "Couldn't queue the report");
      const n = res.Data?.Wall_IDs?.length;
      toast.success(`Report queued${n ? ` (${n} wall${n !== 1 ? "s" : ""})` : ""}. It will appear in Reports when ready.`, {
        duration: 5000,
      });
      onQueued(res.Data);
    } catch (err) {
      setError(apiError(err, "Couldn't queue the report"));
    } finally {
      setSending(false);
    }
  };

  // Plain render helpers (called as functions, not components).
  const renderCheck = (k, disabled) => (
    <label key={k} className={`flex items-center gap-2 text-sm py-1 ${disabled ? "opacity-40" : "cursor-pointer"}`}>
      <input
        type="checkbox"
        checked={on(k)}
        disabled={disabled}
        onChange={() => toggle(k)}
        className="w-4 h-4 rounded flex-shrink-0"
        style={{ accentColor: "var(--color-primary)" }}
      />
      <span className="text-text-primary">{labels[k]}</span>
    </label>
  );
  const renderGroup = (t, items, disabled, note) =>
    items.some((k) => k in labels) && (
      <div>
        <p className="text-[10px] uppercase tracking-widest font-semibold text-text-muted mb-1">
          {t}
          {disabled && note && <span className="normal-case tracking-normal font-normal"> · {note}</span>}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3">
          {items.filter((k) => k in labels).map((k) => renderCheck(k, disabled))}
        </div>
      </div>
    );

  const fieldClass =
    "w-full px-3 py-2 rounded-xl border border-[color:var(--color-border)] bg-bg text-sm text-text-primary outline-none focus:border-[color:var(--color-primary)]";
  const sectionTitle =
    "flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-widest text-text-secondary mb-2";
  const pill = (active) =>
    `px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
      active
        ? "bg-primary text-white border-transparent"
        : "bg-bg-card text-text-secondary border-[color:var(--color-border)]"
    }`;

  return (
    <div className="fixed inset-0 z-[150] flex justify-end">
      <motion.div
        className="absolute inset-0 bg-black/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.form
        onSubmit={submit}
        role="dialog"
        aria-label="New PDF report"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="relative w-full sm:max-w-lg h-[100dvh] flex flex-col bg-bg-card shadow-2xl"
        style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[color:var(--color-border)]">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-primary text-white flex-shrink-0">
            <FileText size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-lg uppercase tracking-wide text-secondary leading-tight">
              New PDF report
            </p>
            <p className="text-xs text-text-muted truncate">{campaign.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-lg text-text-muted hover:bg-bg-surface">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Preset */}
          <section>
            <p className={sectionTitle}>
              <Users size={14} className="text-primary" /> Who is it for?
            </p>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(PRESETS).map(([name, p]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => applyPreset(name)}
                  className={`text-left rounded-xl border p-3 transition-all ${
                    preset === name ? "border-[color:var(--color-primary)] bg-primary-50" : "border-[color:var(--color-border)]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                    <p.Icon size={15} className={preset === name ? "text-primary" : "text-text-muted"} />
                    {p.label}
                  </span>
                  <span className="block text-[11px] text-text-muted leading-snug mt-0.5">{p.hint}</span>
                </button>
              ))}
            </div>
            {preset === "custom" && <p className="text-[11px] text-text-muted mt-1.5">Custom choices</p>}
          </section>

          {/* Walls */}
          <section>
            <p className={sectionTitle}>
              <ListChecks size={14} className="text-primary" /> Walls
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="radio" checked={mode === "status"} onChange={() => setMode("status")} style={{ accentColor: "var(--color-primary)" }} />
                <span className="text-text-primary">By status</span>
              </label>
              {mode === "status" && (
                <div className="flex flex-wrap gap-1.5 pl-6">
                  {(options?.Wall_Status || ALL_STATUSES).map((s) => (
                    <button key={s} type="button" onClick={() => toggleStatus(s)} className={pill(statuses.includes(s))}>
                      <span className="inline-flex items-center gap-1">
                        {statuses.includes(s) && <Check size={12} strokeWidth={3} />}
                        {s}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <label className={`flex items-center gap-2 text-sm ${selectedIds.length ? "cursor-pointer" : "opacity-40"}`}>
                <input
                  type="radio"
                  checked={mode === "selected"}
                  disabled={!selectedIds.length}
                  onChange={() => setMode("selected")}
                  style={{ accentColor: "var(--color-primary)" }}
                />
                <span className="text-text-primary">
                  Ticked walls ({selectedIds.length}){!selectedIds.length && " · tick walls on the page first"}
                </span>
              </label>
              {mode === "selected" && (
                <p className="pl-6 text-[11px] text-text-muted break-words">
                  {selectedIds.join(", ")} · printed in this order, whatever their status
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 mt-3">
              {[
                ["Photos from", dateFrom, setDateFrom, { max: dateTo || undefined }],
                ["Photos to", dateTo, setDateTo, { min: dateFrom || undefined }],
              ].map(([label, value, set, bounds]) => (
                <label key={label} className="block">
                  <span className="block text-[10px] uppercase tracking-widest font-semibold text-text-muted mb-1">{label}</span>
                  <input type="date" value={value} onChange={(e) => set(e.target.value)} {...bounds} className={fieldClass} />
                </label>
              ))}
            </div>
            <p className="flex items-start gap-1.5 text-[11px] text-text-muted mt-1">
              <CalendarRange size={13} className="flex-shrink-0 mt-px" />
              Optional. Only walls and photos uploaded in this period are printed.
            </p>
          </section>

          {/* Cover */}
          <section>
            <p className={sectionTitle}>
              <Type size={14} className="text-primary" /> Cover
            </p>
            <div className="space-y-2">
              <label className="block">
                <span className="block text-[10px] uppercase tracking-widest font-semibold text-text-muted mb-1">
                  Title (default: campaign name)
                </span>
                <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder={campaign.name} className={fieldClass} />
              </label>
              <label className="block">
                <span className="block text-[10px] uppercase tracking-widest font-semibold text-text-muted mb-1">
                  Prepared for (optional)
                </span>
                <input value={preparedFor} maxLength={100} onChange={(e) => setPreparedFor(e.target.value)} placeholder="e.g. client company name" className={fieldClass} />
              </label>
            </div>
          </section>

          {/* What goes in */}
          <section>
            <p className={sectionTitle}>
              <LayoutList size={14} className="text-primary" /> What goes in
            </p>
            {!options ? (
              !error && (
                <p className="text-sm text-text-muted flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> Loading options…
                </p>
              )
            ) : (
              <div className="space-y-4">
                {renderGroup("Sections", SECTIONS)}
                {renderGroup("Wall details", WALL_INFO, !wallInfoUsed, "needs the table or wall pages")}
                {renderGroup("Photos", PHOTO_ITEMS, !on("wall_pages"), "needs wall pages")}
                {otherKeys.length > 0 && renderGroup("Other", otherKeys)}

                <div className={`grid grid-cols-2 gap-3 ${photosUsed ? "" : "opacity-40 pointer-events-none"}`}>
                  <label className="block">
                    <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest font-semibold text-text-muted mb-1">
                      <Images size={12} /> Which photos
                    </span>
                    <select value={photoFilter} onChange={(e) => custom(setPhotoFilter)(e.target.value)} className={fieldClass}>
                      <option value="approved">Approved only</option>
                      <option value="all">All photos</option>
                    </select>
                  </label>
                  <div>
                    <span className="block text-[10px] uppercase tracking-widest font-semibold text-text-muted mb-1">Photos per row</span>
                    <div className="flex gap-1.5">
                      {[2, 1].map((n) => (
                        <button key={n} type="button" onClick={() => setPerRow(n)} className={`flex-1 ${pill(perRow === n)}`}>
                          <span className="inline-flex items-center justify-center gap-1">
                            {n === 1 ? <Square size={13} /> : <Columns2 size={13} />}
                            {n === 1 ? "1 (larger)" : "2"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-[color:var(--color-border)] px-5 py-3 space-y-2">
          {(error || problem) && (
            <p role="alert" className="flex items-start gap-2 text-sm rounded-xl px-3 py-2 bg-[rgba(201,42,42,0.08)] text-[color:var(--color-error)]">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              {error || problem}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-[color:var(--color-border)] text-text-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || !options || !!problem}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-display font-bold uppercase tracking-wider text-white bg-primary disabled:opacity-50"
            >
              {sending ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
              {sending ? "Queuing…" : "Queue report"}
            </button>
          </div>
        </div>
      </motion.form>
    </div>
  );
}
