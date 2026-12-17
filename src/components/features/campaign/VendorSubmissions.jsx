import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText } from "lucide-react";
import toast from "react-hot-toast";
import {
  getSubmissions,
  updateSubmissionStatus,
  updateImageStatus,
} from "../../../api/submissionApi";
import { apiError } from "../../../api/api";
import { getCampaigns, updateCampaign } from "../../../api/campaignApi";
import ReportDrawer from "./ReportDrawer";
import ReportsPanel from "./ReportsPanel";
import { getUserFromStorage } from "../../../utils/userRoleLocalStorage";
import { imageUrl } from "../../../utils/imageUrl";
import { useHoldUpdates } from "../../../utils/appUpdate";
import {
  exportSubmissionsToExcel,
  getAddress,
  parseLatLng,
  mapsUrl,
} from "../../../utils/exportSubmissions";

// ─── Status config ────────────────────────────────────────────────────────────
const STATUS_META = {
  Approved: {
    badge: {
      bg: "rgba(39,174,96,0.12)",
      color: "var(--color-success)",
      border: "rgba(39,174,96,0.3)",
    },
    dot: "var(--color-success)",
    btn: {
      bg: "rgba(39,174,96,0.12)",
      color: "var(--color-success)",
      border: "rgba(39,174,96,0.3)",
      hoverBg: "rgba(39,174,96,0.25)",
    },
    cardBorder: "rgba(39,174,96,0.25)",
    strip: "var(--color-success)",
  },
  Rejected: {
    badge: {
      bg: "rgba(201,42,42,0.12)",
      color: "var(--color-error)",
      border: "rgba(201,42,42,0.3)",
    },
    dot: "var(--color-error)",
    btn: {
      bg: "rgba(201,42,42,0.12)",
      color: "var(--color-error)",
      border: "rgba(201,42,42,0.3)",
      hoverBg: "rgba(201,42,42,0.25)",
    },
    cardBorder: "rgba(201,42,42,0.25)",
    strip: "var(--color-error)",
  },
  Pending: {
    badge: {
      bg: "rgba(247,201,72,0.15)",
      color: "#8a6800",
      border: "rgba(247,201,72,0.4)",
    },
    dot: "var(--color-warning)",
    btn: {
      bg: "rgba(247,201,72,0.15)",
      color: "#8a6800",
      border: "rgba(247,201,72,0.4)",
      hoverBg: "rgba(247,201,72,0.3)",
    },
    cardBorder: "rgba(247,201,72,0.25)",
    strip: "var(--color-warning)",
  },
  // Admin-only final step: clients and the public map show only Completed walls.
  Completed: {
    badge: {
      bg: "rgba(10,184,168,0.12)",
      color: "#078a7e",
      border: "rgba(10,184,168,0.35)",
    },
    dot: "var(--color-complement)",
    btn: {
      bg: "rgba(10,184,168,0.12)",
      color: "#078a7e",
      border: "rgba(10,184,168,0.35)",
      hoverBg: "rgba(10,184,168,0.25)",
    },
    cardBorder: "rgba(10,184,168,0.3)",
    strip: "var(--color-complement)",
  },
};

const WALL_STATUSES = ["Approved", "Rejected", "Pending", "Completed"];
const IMAGE_STATUSES = ["Approved", "Rejected", "Pending"]; // images are never "Completed"

// ─── Status Badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const m = STATUS_META[status] || STATUS_META.Pending;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide whitespace-nowrap"
      style={{
        background: m.badge.bg,
        color: m.badge.color,
        border: `1px solid ${m.badge.border}`,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{ background: m.dot }}
      />
      {status}
    </span>
  );
}

// ─── Status Action Button ─────────────────────────────────────────────────────
function StatusBtn({ status, onClick, disabled, small }) {
  const m = STATUS_META[status] || STATUS_META.Pending;
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`font-semibold border rounded-lg transition-all cursor-pointer disabled:opacity-50 ${
        small ? "text-[10px] py-0.5 px-1.5" : "text-xs py-1 px-3"
      }`}
      style={{
        background: m.btn.bg,
        color: m.btn.color,
        borderColor: m.btn.border,
      }}
      onMouseEnter={(e) => {
        if (!disabled) e.currentTarget.style.background = m.btn.hoverBg;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = m.btn.bg;
      }}
    >
      {disabled ? "…" : status}
    </button>
  );
}

// ─── Image Lightbox ───────────────────────────────────────────────────────────
function ImageLightbox({ src, onClose }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ background: "rgba(26,26,46,0.92)", backdropFilter: "blur(8px)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.88, opacity: 0 }}
        transition={{ type: "spring", damping: 22 }}
        className="relative max-w-4xl w-full max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt="wall"
          className="rounded-2xl object-contain max-h-[82vh] w-full shadow-2xl"
          style={{ border: "1px solid var(--color-border)" }}
        />
        <button
          onClick={onClose}
          className="absolute -top-3 -right-3 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white cursor-pointer"
          style={{ background: "var(--color-primary)" }}
        >
          ✕
        </button>
        <p
          className="text-center mt-2 text-xs"
          style={{ color: "rgba(255,255,255,0.4)" }}
        >
          Press Esc or click outside to close
        </p>
      </motion.div>
    </motion.div>
  );
}

// ─── Wall location: address (from the API) + coordinates + map link ──────────
function WallLocation({ record }) {
  const address = getAddress(record);
  const [lat, lng] = parseLatLng(record.Location);
  const map = mapsUrl(lat, lng);
  const place = address && [address.Area, address.City, address.Pincode].filter(Boolean).join(", ");

  return (
    <div className="mt-1 text-xs min-w-0" style={{ color: "var(--color-text-muted)" }}>
      {address ? (
        <>
          <p className="font-semibold truncate" style={{ color: "var(--color-text-secondary)" }}>
            📍 {place || address.Full_Address}
          </p>
          {address.Full_Address && (
            <p className="line-clamp-2 sm:truncate leading-snug" title={address.Full_Address}>
              {address.Full_Address}
            </p>
          )}
        </>
      ) : (
        <p className="truncate">
          📍 {record.Location === "Vendor" ? "Manual / Vendor" : record.Location || "No location"}
        </p>
      )}
      {(address || map) && lat != null && (
        <p className="flex items-center gap-2 flex-wrap mt-0.5">
          {address && (
            <span className="font-mono text-[11px]">
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </span>
          )}
          <a
            href={map}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-semibold underline underline-offset-2"
            style={{ color: "var(--color-primary)" }}
          >
            Open map
          </a>
        </p>
      )}
    </div>
  );
}

// ─── Submission Card ──────────────────────────────────────────────────────────
function SubmissionCard({
  record,
  isAdmin,
  onUpdateSubmission,
  onUpdateImage,
  index,
}) {
  const [expanded, setExpanded] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [updatingSub, setUpdatingSub] = useState(false);
  const [updatingImgId, setUpdatingImgId] = useState(null);

  const meta = STATUS_META[record.Status] || STATUS_META.Pending;
  const images = record.Campaign_Images || [];
  const preview = images[0];

  const doUpdateSub = async (newStatus) => {
    setUpdatingSub(true);
    try {
      const res = await updateSubmissionStatus({
        uniqueId: record.ID,
        status: newStatus,
      });
      if (res.Status) {
        toast.success(`Marked as ${newStatus}`);
        onUpdateSubmission(record.ID, newStatus);
      } else toast.error(res.Message || "Update failed");
    } catch (err) {
      toast.error(apiError(err, "Failed to update"));
    } finally {
      setUpdatingSub(false);
    }
  };

  const doUpdateImg = async (img, newStatus) => {
    setUpdatingImgId(img.ID);
    try {
      const res = await updateImageStatus({
        imageId: img.ID,
        campaignId: record.Campaign_ID,
        status: newStatus,
      });
      if (res.Status) {
        toast.success(`Image #${img.ID} → ${newStatus}`);
        onUpdateImage(record.ID, img.ID, newStatus);
      } else toast.error(res.Message || "Update failed");
    } catch (err) {
      toast.error(apiError(err, "Failed to update image"));
    } finally {
      setUpdatingImgId(null);
    }
  };

  return (
    <>
      <AnimatePresence>
        {lightboxSrc && (
          <ImageLightbox
            src={lightboxSrc}
            onClose={() => setLightboxSrc(null)}
          />
        )}
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.03, duration: 0.28 }}
        className="rounded-2xl overflow-hidden"
        style={{
          background: "var(--color-bg-card)",
          border: `1px solid ${meta.cardBorder}`,
          boxShadow: "0 1px 4px rgba(26,26,46,0.06)",
        }}
      >
        {/* Status colour strip */}
        <div className="h-1 w-full" style={{ background: meta.strip }} />

        {/* Card body — stacked on mobile, side-by-side on sm+ */}
        <div className="p-3 sm:p-4">
          {/* ── Top row: thumbnail + info + actions ── */}
          <div className="flex items-start gap-3">
            {/* Thumbnail */}
            <div
              className="w-14 h-14 sm:w-16 sm:h-16 flex-shrink-0 rounded-xl overflow-hidden cursor-pointer relative group"
              style={{ border: "1px solid var(--color-border)" }}
              onClick={() =>
                preview && setLightboxSrc(imageUrl(preview.Wall_Image))
              }
            >
              {preview ? (
                <>
                  <img
                    src={imageUrl(preview.Wall_Image)}
                    alt="thumb"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                    onError={(e) => {
                      e.target.src =
                        "https://placehold.co/64x64/eceae4/9898aa?text=IMG";
                    }}
                  />
                  {images.length > 1 && (
                    <span
                      className="absolute bottom-0 right-0 text-[9px] px-1 py-0.5 rounded-tl-md font-mono font-bold text-white"
                      style={{ background: "rgba(26,26,46,0.75)" }}
                    >
                      +{images.length - 1}
                    </span>
                  )}
                </>
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center text-xs"
                  style={{
                    background: "var(--color-bg-secondary)",
                    color: "var(--color-text-muted)",
                  }}
                >
                  N/A
                </div>
              )}
            </div>

            {/* Info block — grows to fill remaining space */}
            <div className="flex-1 min-w-0">
              {/* Badge + ID row */}
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <StatusBadge status={record.Status} />
                <span
                  className="text-[10px] font-mono px-2 py-0.5 rounded-md"
                  style={{
                    background: "var(--color-bg-secondary)",
                    color: "var(--color-text-muted)",
                  }}
                >
                  {record.ID}
                </span>
              </div>

              {/* User + image count */}
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="font-bold text-sm uppercase tracking-wide"
                  style={{
                    fontFamily: "var(--font-display)",
                    color: "var(--color-text-primary)",
                  }}
                >
                  {record.User_ID}
                </span>
                <span style={{ color: "var(--color-border-strong)" }}>·</span>
                <span
                  className="text-xs"
                  style={{ color: "var(--color-text-secondary)" }}
                >
                  {images.length} image{images.length !== 1 ? "s" : ""}
                </span>
              </div>

              <WallLocation record={record} />

              {/* Updated at — hidden on very small screens, shown on sm+ */}
              <p
                className="hidden sm:block text-[11px] mt-0.5"
                style={{ color: "var(--color-text-muted)" }}
              >
                Updated{" "}
                {new Date(record.Updated_AT).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
                {record.Updated_BY && (
                  <>
                    {" "}
                    by{" "}
                    <strong style={{ color: "var(--color-text-secondary)" }}>
                      {record.Updated_BY}
                    </strong>
                  </>
                )}
              </p>
            </div>

            {/* Right side: expand button (desktop only — on mobile this moves below) */}
            <div className="hidden sm:flex flex-col items-end gap-2 flex-shrink-0">
              {isAdmin && (
                <div className="flex gap-1.5 flex-wrap justify-end">
                  {WALL_STATUSES.filter((s) => s !== record.Status).map(
                    (s) => (
                      <StatusBtn
                        key={s}
                        status={s}
                        disabled={updatingSub}
                        onClick={() => doUpdateSub(s)}
                      />
                    ),
                  )}
                </div>
              )}
              <button
                onClick={() => setExpanded((v) => !v)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer"
                style={{
                  background: "var(--color-bg-secondary)",
                  borderColor: "var(--color-border)",
                  color: "var(--color-text-secondary)",
                }}
              >
                {expanded ? "▲ Collapse" : "▼ View Images"}
              </button>
            </div>
          </div>

          {/* ── Mobile-only bottom row: updated-at + admin actions + expand ── */}
          <div className="flex sm:hidden flex-col gap-2 mt-2.5">
            {/* Updated at on mobile */}
            <p
              className="text-[11px]"
              style={{ color: "var(--color-text-muted)" }}
            >
              Updated{" "}
              {new Date(record.Updated_AT).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
              {record.Updated_BY && (
                <>
                  {" "}
                  by{" "}
                  <strong style={{ color: "var(--color-text-secondary)" }}>
                    {record.Updated_BY}
                  </strong>
                </>
              )}
            </p>

            {/* Admin status buttons — full-width row on mobile */}
            {isAdmin && (
              <div className="flex gap-1.5 flex-wrap">
                {WALL_STATUSES.filter((s) => s !== record.Status).map((s) => (
                  <StatusBtn
                    key={s}
                    status={s}
                    disabled={updatingSub}
                    onClick={() => doUpdateSub(s)}
                  />
                ))}
              </div>
            )}

            {/* Expand button — full width on mobile */}
            <button
              onClick={() => setExpanded((v) => !v)}
              className="w-full py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-center"
              style={{
                background: "var(--color-bg-secondary)",
                borderColor: "var(--color-border)",
                color: "var(--color-text-secondary)",
              }}
            >
              {expanded ? "▲ Collapse" : "▼ View Images"}
            </button>
          </div>
        </div>

        {/* ── Expanded image grid ── */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.26 }}
              className="overflow-hidden"
            >
              <div
                className="px-3 sm:px-4 pb-4 pt-3"
                style={{ borderTop: "1px solid var(--color-border)" }}
              >
                <p
                  className="text-[10px] uppercase tracking-widest font-bold mb-3"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  Wall Images ({images.length})
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3">
                  {images.map((img) => (
                    <div key={img.ID} className="group">
                      {/* Image tile */}
                      <div
                        className="aspect-square rounded-xl overflow-hidden cursor-zoom-in relative"
                        style={{ border: "1px solid var(--color-border)" }}
                        onClick={() => setLightboxSrc(imageUrl(img.Wall_Image))}
                      >
                        <img
                          src={imageUrl(img.Wall_Image)}
                          alt={`img-${img.ID}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            e.target.src =
                              "https://placehold.co/200x200/eceae4/9898aa?text=IMG";
                          }}
                        />
                        <div
                          className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xl"
                          style={{ background: "rgba(26,26,46,0.3)" }}
                        >
                          🔍
                        </div>
                      </div>

                      {/* Image meta */}
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-center justify-between gap-1 flex-wrap">
                          <StatusBadge status={img.Status} />
                          <span
                            className="text-[10px] font-mono"
                            style={{ color: "var(--color-text-muted)" }}
                          >
                            #{img.ID}
                          </span>
                        </div>
                        {img.Placed_BY && (
                          <p
                            className="text-[10px]"
                            style={{ color: "var(--color-text-muted)" }}
                          >
                            By: <strong>{img.Placed_BY}</strong>
                          </p>
                        )}
                        <p
                          className="text-[10px] truncate"
                          style={{ color: "var(--color-text-muted)" }}
                        >
                          📍{" "}
                          {img.Geo_Location === "Vendor"
                            ? "Manual"
                            : img.Geo_Location}
                        </p>
                      </div>

                      {/* Admin per-image status buttons */}
                      {isAdmin && (
                        <div className="flex gap-1 mt-1.5 flex-wrap">
                          {IMAGE_STATUSES.filter((s) => s !== img.Status).map(
                            (s) => (
                              <StatusBtn
                                key={s}
                                status={s}
                                small
                                disabled={updatingImgId === img.ID}
                                onClick={() => doUpdateImg(img, s)}
                              />
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, accentColor, loading }) {
  return (
    <div
      className="rounded-2xl px-4 py-3 text-center"
      style={{
        background: "var(--color-bg-card)",
        border: "1px solid var(--color-border)",
      }}
    >
      <div
        className="text-2xl font-bold"
        style={{ fontFamily: "var(--font-display)", color: accentColor }}
      >
        {loading ? "—" : value}
      </div>
      <div
        className="text-[10px] uppercase tracking-widest mt-0.5 font-semibold"
        style={{ color: "var(--color-text-muted)" }}
      >
        {label}
      </div>
    </div>
  );
}

// ─── Walls completed (Current_Number_of_Walls) ───────────────────────────────
// A free number typed in by the Admin (any value, not tied to Number_of_Walls or uploads).
// Clients see it read-only. Remount with key={saved value} so the input resets after a save.
function WallsCompleted({ info, isAdmin, onSaved }) {
  const saved = info.Current_Number_of_Walls; // null = not set yet
  const [value, setValue] = useState(saved ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = String(value) !== String(saved ?? "");

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateCampaign({ id: info.ID, currentWalls: value });
      if (!res.Status) {
        toast.error(res.Message || "Couldn't save");
        return;
      }
      toast.success(value === "" ? "Walls completed cleared" : `Client now sees ${value} walls completed`);
      onSaved(value === "" ? null : Number(value));
    } catch (err) {
      toast.error(apiError(err, "Couldn't save"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 rounded-2xl px-4 sm:px-6 py-4 mb-4 sm:mb-6"
      style={{
        background: "var(--color-bg-card)",
        border: "1px solid var(--color-border)",
        borderLeft: "4px solid var(--color-complement)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
          style={{ background: "rgba(10,184,168,0.12)" }}
        >
          🧱
        </div>
        <div className="min-w-0">
          <div
            className="text-[10px] uppercase tracking-widest font-semibold"
            style={{ color: "var(--color-text-muted)" }}
          >
            Walls Completed
          </div>
          <div className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
            {isAdmin ? "Shown to the client on this page" : "Walls finished so far in this campaign"}
          </div>
        </div>
        {!isAdmin && (
          <div
            className="ml-auto text-4xl font-bold leading-none"
            style={{ fontFamily: "var(--font-display)", color: "var(--color-text-primary)" }}
          >
            {saved}
          </div>
        )}
      </div>

      {isAdmin && (
        <form onSubmit={save} className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="100000"
            step="1"
            placeholder="Not set"
            aria-label="Walls completed"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-32 h-10 px-3 rounded-xl border text-center font-bold outline-none"
            style={{
              background: "var(--color-bg)",
              borderColor: "var(--color-border)",
              color: "var(--color-text-primary)",
            }}
          />
          <button
            type="submit"
            disabled={!dirty || saving}
            className="h-10 px-5 rounded-xl text-sm font-semibold text-white cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: "var(--color-complement)" }}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </form>
      )}
    </motion.div>
  );
}

// ─── "PDF Report" header button (Admin); shows how many reports are still building ──
function PdfReportButton({ active, onClick }) {
  return (
    <button
      onClick={onClick}
      title="Create a PDF report of this campaign"
      className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white cursor-pointer transition-all hover:opacity-90"
      style={{ background: "var(--color-primary)" }}
    >
      <FileText size={16} strokeWidth={2.25} />
      PDF Report
      {active > 0 && (
        <span className="min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center bg-white/25">
          {active}
        </span>
      )}
    </button>
  );
}

// ─── Floating Bulk Bar ────────────────────────────────────────────────────────
function BulkBar({ count, onApproveAll, onRejectAll, onCompleteAll, onClear, loading }) {
  return (
    <motion.div
      initial={{ y: 72, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 72, opacity: 0 }}
      transition={{ type: "spring", damping: 22 }}
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 sm:gap-3 px-3 sm:px-5 py-3 rounded-2xl shadow-2xl w-[calc(100%-2rem)] sm:w-auto max-w-sm sm:max-w-none"
      style={{
        background: "var(--color-secondary)",
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      <span className="text-sm font-semibold text-white/80 whitespace-nowrap">
        {count} selected
      </span>
      <div className="w-px h-5 bg-white/15 flex-shrink-0" />
      <button
        onClick={onApproveAll}
        disabled={loading}
        className="flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-all disabled:opacity-50 text-center"
        style={{
          background: "rgba(39,174,96,0.2)",
          color: "#27ae60",
          borderColor: "rgba(39,174,96,0.35)",
        }}
      >
        ✓ Approve
      </button>
      <button
        onClick={onRejectAll}
        disabled={loading}
        className="flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-all disabled:opacity-50 text-center"
        style={{
          background: "rgba(201,42,42,0.2)",
          color: "#c92a2a",
          borderColor: "rgba(201,42,42,0.35)",
        }}
      >
        ✕ Reject
      </button>
      <button
        onClick={onCompleteAll}
        disabled={loading}
        className="flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-all disabled:opacity-50 text-center"
        style={{
          background: "rgba(10,184,168,0.2)",
          color: "#0ab8a8",
          borderColor: "rgba(10,184,168,0.35)",
        }}
      >
        ★ Complete
      </button>
      <button
        onClick={onClear}
        className="text-xs border rounded-xl px-2.5 py-1.5 cursor-pointer text-white/50 hover:text-white/80 transition-all flex-shrink-0"
        style={{ borderColor: "rgba(255,255,255,0.12)" }}
      >
        ✕
      </button>
    </motion.div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function VendorSubmissions({ campaign, onBack }) {
  const user = getUserFromStorage();
  const isAdmin = user?.role?.toLowerCase() === "admin";
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterUser, setFilterUser] = useState("All");
  const [search, setSearch] = useState("");
  // YYYY-MM-DD from <input type="date">; compared against Created_AT ("YYYY-MM-DD HH:MM:SS").
  // ponytail: filtered in the browser — the API ignores date params today. Move server-side if lists get large.
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selected, setSelected] = useState(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  // This campaign's row from the API: wall target + "walls completed" (also restores the name on refresh).
  const [info, setInfo] = useState(null);
  // PDF reports (Admin): drawer open, bump to reload the list after queuing, reports still building.
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReload, setReportReload] = useState(0);
  const [activeReports, setActiveReports] = useState(0);

  useEffect(() => {
    getCampaigns({ campaignId: campaign.id })
      .then((res) => setInfo(res.Data?.find((c) => c.ID === campaign.id) ?? null))
      .catch(() => {}); // the progress card just stays hidden
  }, [campaign.id]);
  const wallsDone = info?.Current_Number_of_Walls;
  const campaignName = info?.Name ?? campaign.name;

  // silent = background re-check after a write (no full-page spinner).
  // Returns the fresh records, or null on failure.
  const fetchSubmissions = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await getSubmissions({ Campaign_ID: campaign.id });
        if (res.Status) {
          setRecords(res.Records || []);
          return res.Records || [];
        }
        toast.error(res.Message || "Failed to load");
      } catch (err) {
        if (err.response?.status !== 401)
          toast.error("Failed to fetch submissions");
      } finally {
        if (!silent) setLoading(false);
      }
      return null;
    },
    [campaign.id],
  );

  // After a status write, reload from the server so the UI shows what was
  // actually saved — and say so loudly if the API replied OK but didn't persist.
  const confirmSaved = async (ids, newStatus) => {
    const fresh = await fetchSubmissions({ silent: true });
    if (!fresh) return;
    const notSaved = ids.filter(
      (id) => fresh.find((r) => r.ID === id)?.Status !== newStatus,
    );
    if (notSaved.length) {
      toast.error(
        `${notSaved.length} submission${notSaved.length !== 1 ? "s" : ""} not saved as ${newStatus} on the server`,
        { duration: 6000 },
      );
      console.error("Status not persisted by API:", {
        newStatus,
        ids: notSaved,
      });
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const applySubUpdate = (id, newStatus) =>
    setRecords((prev) =>
      prev.map((r) =>
        r.ID === id
          ? {
              ...r,
              Status: newStatus,
              // Images have no "Completed" status; keep theirs.
              Campaign_Images:
                newStatus === "Completed"
                  ? r.Campaign_Images
                  : r.Campaign_Images.map((img) => ({ ...img, Status: newStatus })),
            }
          : r,
      ),
    );

  const applyImgUpdate = (subId, imgId, newStatus) =>
    setRecords((prev) =>
      prev.map((r) =>
        r.ID === subId
          ? {
              ...r,
              Campaign_Images: r.Campaign_Images.map((img) =>
                img.ID === imgId ? { ...img, Status: newStatus } : img,
              ),
            }
          : r,
      ),
    );

  const stats = {
    total: records.length,
    approved: records.filter((r) => r.Status === "Approved").length,
    rejected: records.filter((r) => r.Status === "Rejected").length,
    pending: records.filter((r) => r.Status === "Pending").length,
    completed: records.filter((r) => r.Status === "Completed").length,
    images: records.reduce((s, r) => s + (r.Campaign_Images?.length || 0), 0),
  };

  const uniqueUsers = [...new Set(records.map((r) => r.User_ID))].sort();

  const filtered = records.filter((r) => {
    if (filterStatus !== "All" && r.Status !== filterStatus) return false;
    if (filterUser !== "All" && r.User_ID !== filterUser) return false;
    const day = (r.Created_AT || "").slice(0, 10);
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        r.ID.toLowerCase().includes(q) ||
        r.User_ID.toLowerCase().includes(q) ||
        (r.Location || "").toLowerCase().includes(q) ||
        (getAddress(r)?.Full_Address || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleSelect = (id) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const selectAll = () => setSelected(new Set(filtered.map((r) => r.ID)));
  const clearSelect = () => setSelected(new Set());
  // Only rows still visible under the current filters count as selected,
  // so bulk actions never touch submissions the admin can't see.
  const selectedVisible = filtered
    .filter((r) => selected.has(r.ID))
    .map((r) => r.ID);
  useHoldUpdates(selectedVisible.length > 0 || bulkLoading);
  const allSelected =
    filtered.length > 0 && selectedVisible.length === filtered.length;
  const someSelected = selectedVisible.length > 0 && !allSelected;
  const hasFilters =
    search ||
    filterStatus !== "All" ||
    filterUser !== "All" ||
    dateFrom ||
    dateTo;
  const clearFilters = () => {
    setSearch("");
    setFilterStatus("All");
    setFilterUser("All");
    setDateFrom("");
    setDateTo("");
  };

  // Exports exactly what is on screen (all active filters). Clients get no status columns;
  // the API already limits them to approved photos.
  const handleExport = async () => {
    const filterSummary = [
      search && `Search: "${search}"`,
      filterStatus !== "All" && `Status: ${filterStatus}`,
      filterUser !== "All" && `Vendor: ${filterUser}`,
      (dateFrom || dateTo) && `Submitted: ${dateFrom || "…"} to ${dateTo || "…"}`,
    ]
      .filter(Boolean)
      .join(" · ");
    setExporting(true);
    try {
      const { submissions, photos } = await exportSubmissionsToExcel({
        campaign: { ...campaign, name: campaignName }, // real name even after a page refresh
        records: filtered,
        includeStatus: isAdmin,
        exportedBy: `${user?.username ?? "unknown"} (${isAdmin ? "Admin" : "Client"})`,
        filterSummary,
      });
      toast.success(`Exported ${submissions} submission${submissions !== 1 ? "s" : ""} · ${photos} photo${photos !== 1 ? "s" : ""}`);
    } catch (err) {
      console.error("Export failed:", err);
      toast.error("Export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  // Sequential on purpose: parallel PUTs to the PHP endpoint can race each other.
  const bulkUpdate = async (newStatus) => {
    setBulkLoading(true);
    const okIds = [];
    let failed = 0;
    let reason = "";
    for (const id of selectedVisible) {
      try {
        const res = await updateSubmissionStatus({
          uniqueId: id,
          status: newStatus,
        });
        if (res.Status) okIds.push(id);
        else {
          failed++;
          reason = res.Message || reason;
        }
      } catch (err) {
        failed++;
        reason = apiError(err, reason);
      }
    }
    if (okIds.length)
      toast.success(
        `${okIds.length} submission${okIds.length !== 1 ? "s" : ""} marked ${newStatus}`,
      );
    if (failed)
      toast.error(
        `${failed} update${failed !== 1 ? "s" : ""} failed${reason ? `: ${reason}` : ""}`,
      );
    clearSelect();
    await confirmSaved(okIds, newStatus);
    setBulkLoading(false);
  };

  const inputStyle = {
    background: "var(--color-bg-card)",
    border: "1px solid var(--color-border)",
    color: "var(--color-text-primary)",
  };

  return (
    <div
      className="min-h-screen"
      style={{
        background: "var(--color-bg)",
        color: "var(--color-text-primary)",
      }}
    >
      <div className="max-w-full px-3 sm:px-6 py-4 sm:py-6">
        {/* ── Header ── */}
        <div className="mb-6">
          {/* Mobile header: back button row + centered title block */}
          <div className="flex items-center justify-between gap-2 mb-3 sm:hidden">
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border cursor-pointer transition-all"
              style={{
                background: "var(--color-bg-card)",
                borderColor: "var(--color-border)",
                color: "var(--color-text-secondary)",
              }}
            >
              ← Back
            </button>

            <span
              className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest border"
              style={
                isAdmin
                  ? {
                      background: "rgba(232,66,10,0.1)",
                      color: "var(--color-primary)",
                      borderColor: "rgba(232,66,10,0.3)",
                    }
                  : {
                      background: "var(--color-bg-secondary)",
                      color: "var(--color-text-secondary)",
                      borderColor: "var(--color-border)",
                    }
              }
            >
              {isAdmin ? "Admin" : "Client"}
            </span>
          </div>

          {/* Mobile: centered title + campaign info */}
          <div className="text-center sm:hidden mb-3">
            <h2
              className="text-xl font-bold uppercase tracking-wide"
              style={{
                fontFamily: "var(--font-display)",
                color: "var(--color-primary)",
              }}
            >
              Vendor Submissions
            </h2>
            <p
              className="text-xs mt-0.5"
              style={{ color: "var(--color-text-muted)" }}
            >
              Campaign:{" "}
              <strong style={{ color: "var(--color-text-secondary)" }}>
                {campaignName}
              </strong>
              <span
                className="mx-1.5"
                style={{ color: "var(--color-border-strong)" }}
              >
                ·
              </span>
              <span className="font-mono">{campaign.id}</span>
            </p>
          </div>

          {/* Mobile: View Map (+ PDF Report for admins) full width */}
          <div className={`sm:hidden grid gap-2 ${isAdmin ? "grid-cols-2" : "grid-cols-1"}`}>
            <a
              href={`#/geo?Campaign_ID=${campaign.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full px-4 py-2 rounded-xl text-sm font-semibold border transition-all"
              style={{
                background: "var(--color-bg-card)",
                borderColor: "var(--color-border)",
                color: "var(--color-text-secondary)",
              }}
            >
              📍 View Map
            </a>
            {isAdmin && (
              <PdfReportButton active={activeReports} onClick={() => setReportOpen(true)} />
            )}
          </div>

          {/* Desktop header: single flex row */}
          <div className="hidden sm:flex items-center gap-3 flex-wrap">
            <button
              onClick={onBack}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border cursor-pointer transition-all"
              style={{
                background: "var(--color-bg-card)",
                borderColor: "var(--color-border)",
                color: "var(--color-text-secondary)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "var(--color-primary)";
                e.currentTarget.style.borderColor = "var(--color-primary)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "var(--color-text-secondary)";
                e.currentTarget.style.borderColor = "var(--color-border)";
              }}
            >
              ← Campaigns
            </button>

            <div
              className="w-px h-5"
              style={{ background: "var(--color-border-strong)" }}
            />

            {/* Title centered in remaining space */}
            <div className="flex-1 text-center">
              <h2
                className="text-2xl font-bold uppercase tracking-wide"
                style={{
                  fontFamily: "var(--font-display)",
                  color: "var(--color-primary)",
                }}
              >
                Vendor Submissions
              </h2>
              <p
                className="text-xs mt-0.5"
                style={{ color: "var(--color-text-muted)" }}
              >
                Campaign:{" "}
                <strong style={{ color: "var(--color-text-secondary)" }}>
                  {campaignName}
                </strong>
                <span
                  className="mx-1.5"
                  style={{ color: "var(--color-border-strong)" }}
                >
                  ·
                </span>
                <span className="font-mono">{campaign.id}</span>
              </p>
            </div>

            <a
              href={`#/geo?Campaign_ID=${campaign.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all"
              style={{
                background: "var(--color-bg-card)",
                borderColor: "var(--color-border)",
                color: "var(--color-text-secondary)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "var(--color-primary)";
                e.currentTarget.style.borderColor = "var(--color-primary)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "var(--color-text-secondary)";
                e.currentTarget.style.borderColor = "var(--color-border)";
              }}
            >
              📍 View Map
            </a>

            {isAdmin && (
              <PdfReportButton active={activeReports} onClick={() => setReportOpen(true)} />
            )}

            <div
              className="w-px h-5"
              style={{ background: "var(--color-border-strong)" }}
            />

            <span
              className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest border"
              style={
                isAdmin
                  ? {
                      background: "rgba(232,66,10,0.1)",
                      color: "var(--color-primary)",
                      borderColor: "rgba(232,66,10,0.3)",
                    }
                  : {
                      background: "var(--color-bg-secondary)",
                      color: "var(--color-text-secondary)",
                      borderColor: "var(--color-border)",
                    }
              }
            >
              {isAdmin ? "Admin" : "Client"} View
            </span>
          </div>
        </div>

        {/* ── Stats ── admin: full breakdown · client: single total summary bar */}
        {isAdmin ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-2 sm:grid-cols-6 gap-2 sm:gap-3 mb-4 sm:mb-6"
          >
            <StatCard
              label="Total"
              value={stats.total}
              accentColor="var(--color-text-primary)"
              loading={loading}
            />
            <StatCard
              label="Approved"
              value={stats.approved}
              accentColor="var(--color-success)"
              loading={loading}
            />
            <StatCard
              label="Rejected"
              value={stats.rejected}
              accentColor="var(--color-error)"
              loading={loading}
            />
            <StatCard
              label="Pending"
              value={stats.pending}
              accentColor="#8a6800"
              loading={loading}
            />
            <StatCard
              label="Completed"
              value={stats.completed}
              accentColor="var(--color-complement)"
              loading={loading}
            />
            <StatCard
              label="Images"
              value={stats.images}
              accentColor="var(--color-complement)"
              loading={loading}
            />
          </motion.div>
        ) : wallsDone != null ? (
          <WallsCompleted key={wallsDone} info={info} isAdmin={false} />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-4 rounded-2xl px-4 sm:px-6 py-4 mb-4 sm:mb-6"
            style={{
              background: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
              borderLeft: "4px solid var(--color-primary)",
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
              style={{ background: "var(--color-primary-50)" }}
            >
              📋
            </div>
            <div className="min-w-0">
              <div
                className="text-[10px] uppercase tracking-widest font-semibold"
                style={{ color: "var(--color-text-muted)" }}
              >
                Completed Walls
              </div>
              <div
                className="text-sm truncate hidden sm:block"
                style={{ color: "var(--color-text-secondary)" }}
              >
                Finished walls with their approved photos
              </div>
            </div>
            <div
              className="ml-auto text-4xl font-bold leading-none"
              style={{
                fontFamily: "var(--font-display)",
                color: "var(--color-text-primary)",
              }}
            >
              {loading ? "—" : stats.total}
            </div>
          </motion.div>
        )}

        {isAdmin && info && (
          <WallsCompleted
            key={wallsDone ?? "unset"}
            info={info}
            isAdmin
            onSaved={(n) => setInfo((i) => ({ ...i, Current_Number_of_Walls: n }))}
          />
        )}

        {isAdmin && (
          <ReportsPanel
            campaignId={campaign.id}
            campaignName={campaignName}
            reloadSignal={reportReload}
            onActiveChange={setActiveReports}
          />
        )}

        {/* ── Filters ── */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-3 mb-4">
          {/* Search — full width on mobile */}
          <div className="relative flex-1 sm:min-w-[220px]">
            <span
              className="absolute left-3 top-1/2 -translate-y-1/2 text-sm pointer-events-none"
              style={{ color: "var(--color-text-muted)" }}
            >
              🔍
            </span>
            <input
              type="text"
              placeholder="Search by ID, user, address…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl text-sm outline-none transition-all"
              style={inputStyle}
              onFocus={(e) =>
                (e.target.style.borderColor = "var(--color-primary)")
              }
              onBlur={(e) =>
                (e.target.style.borderColor = "var(--color-border)")
              }
            />
          </div>

          {/* Status / vendor filters — 2-col grid on mobile */}
          <div className={`grid ${isAdmin ? "grid-cols-2" : "grid-cols-1"} sm:flex gap-2 sm:gap-3`}>
            {/* Clients only receive Completed walls, so a status filter would be noise. */}
            {isAdmin && (
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 sm:px-4 py-2.5 rounded-xl text-sm cursor-pointer outline-none"
                style={inputStyle}
              >
                <option value="All">All Status</option>
                {WALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            <select
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              className="px-3 sm:px-4 py-2.5 rounded-xl text-sm cursor-pointer outline-none"
              style={inputStyle}
            >
              <option value="All">All Users</option>
              {uniqueUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          {/* Submitted-date range (inclusive). min/max stop From > To. */}
          <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-3">
            {[
              ["From", dateFrom, setDateFrom, { max: dateTo || undefined }],
              ["To", dateTo, setDateTo, { min: dateFrom || undefined }],
            ].map(([label, value, set, bounds]) => (
              <label
                key={label}
                // Phones: label above the date (16px inputs need the full width); sm+: inline.
                className="flex flex-col sm:flex-row sm:items-center gap-0 sm:gap-2 px-3 pt-1.5 sm:pt-0 rounded-xl text-sm cursor-pointer"
                style={inputStyle}
                title={`Submitted ${label.toLowerCase()} date`}
              >
                <span
                  className="text-[10px] font-semibold uppercase tracking-widest"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  {label}
                </span>
                <input
                  type="date"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                  {...bounds}
                  className="w-full sm:flex-1 min-w-0 pb-1.5 sm:py-2.5 bg-transparent outline-none cursor-pointer"
                  style={{ color: "var(--color-text-primary)" }}
                />
              </label>
            ))}
          </div>

          {hasFilters && (
            <button
              onClick={clearFilters}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold border cursor-pointer transition-all"
              style={{
                background: "var(--color-bg-card)",
                borderColor: "var(--color-border)",
                color: "var(--color-primary)",
              }}
            >
              ✕ Clear
            </button>
          )}

          <button
            onClick={() => fetchSubmissions()}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold border cursor-pointer transition-all disabled:opacity-50"
            style={{
              background: "var(--color-bg-card)",
              borderColor: "var(--color-border)",
              color: "var(--color-text-secondary)",
            }}
          >
            ↺ Refresh
          </button>

          <button
            onClick={handleExport}
            disabled={loading || exporting || filtered.length === 0}
            title={hasFilters ? "Export the filtered submissions to Excel" : "Export all submissions to Excel"}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: "var(--color-secondary)" }}
          >
            {exporting ? "Exporting…" : `⬇ Export (${filtered.length})`}
          </button>
        </div>

        {/* ── Admin bulk-select bar ── */}
        {isAdmin && filtered.length > 0 && (
          <div
            className="flex items-center gap-2 sm:gap-3 mb-4 px-3 sm:px-4 py-2.5 rounded-xl flex-wrap"
            style={{
              background: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
            }}
          >
            <input
              type="checkbox"
              checked={allSelected}
              ref={(el) => {
                if (el) el.indeterminate = someSelected;
              }}
              onChange={() => (allSelected ? clearSelect() : selectAll())}
              className="w-4 h-4 cursor-pointer rounded"
              style={{ accentColor: "var(--color-primary)" }}
            />
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--color-text-secondary)" }}
            >
              {allSelected
                ? `All ${filtered.length} selected`
                : someSelected
                  ? `${selectedVisible.length} of ${filtered.length} selected`
                  : `Select all ${filtered.length}`}
            </span>

            {selectedVisible.length > 0 && (
              <>
                <div
                  className="w-px h-4 hidden sm:block"
                  style={{ background: "var(--color-border)" }}
                />
                <button
                  onClick={() => bulkUpdate("Approved")}
                  disabled={bulkLoading}
                  className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-all disabled:opacity-50"
                  style={{
                    background: "rgba(39,174,96,0.12)",
                    color: "var(--color-success)",
                    borderColor: "rgba(39,174,96,0.3)",
                  }}
                >
                  ✓ Approve
                </button>
                <button
                  onClick={() => bulkUpdate("Rejected")}
                  disabled={bulkLoading}
                  className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-all disabled:opacity-50"
                  style={{
                    background: "rgba(201,42,42,0.12)",
                    color: "var(--color-error)",
                    borderColor: "rgba(201,42,42,0.3)",
                  }}
                >
                  ✕ Reject
                </button>
                <button
                  onClick={() => bulkUpdate("Completed")}
                  disabled={bulkLoading}
                  className="px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-all disabled:opacity-50"
                  style={{
                    background: STATUS_META.Completed.btn.bg,
                    color: STATUS_META.Completed.btn.color,
                    borderColor: STATUS_META.Completed.btn.border,
                  }}
                >
                  ★ Complete
                </button>
                <button
                  onClick={clearSelect}
                  className="ml-auto text-xs cursor-pointer underline underline-offset-2"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  Clear
                </button>
              </>
            )}
          </div>
        )}

        {/* ── Content ── */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}
              className="w-9 h-9 rounded-full border-2"
              style={{
                borderColor: "var(--color-border)",
                borderTopColor: "var(--color-primary)",
              }}
            />
            <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
              Loading submissions…
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <div className="text-5xl opacity-25">📭</div>
            <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
              No submissions found
            </p>
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="text-xs underline underline-offset-2 cursor-pointer"
                style={{ color: "var(--color-primary)" }}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((record, i) => (
              <div key={record.ID} className="flex gap-2 sm:gap-3 items-start">
                {isAdmin && (
                  <div className="pt-[22px] flex-shrink-0">
                    <input
                      type="checkbox"
                      checked={selected.has(record.ID)}
                      onChange={() => toggleSelect(record.ID)}
                      className="w-4 h-4 cursor-pointer rounded"
                      style={{ accentColor: "var(--color-primary)" }}
                    />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <SubmissionCard
                    record={record}
                    isAdmin={isAdmin}
                    onUpdateSubmission={(id, newStatus) => {
                      applySubUpdate(id, newStatus);
                      confirmSaved([id], newStatus);
                    }}
                    onUpdateImage={(subId, imgId, newStatus) => {
                      applyImgUpdate(subId, imgId, newStatus);
                      fetchSubmissions({ silent: true });
                    }}
                    index={i}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedVisible.length > 0 && <div className="h-20" />}
      </div>

      {/* ── New PDF report drawer ── */}
      <AnimatePresence>
        {isAdmin && reportOpen && (
          <ReportDrawer
            campaign={{ ...campaign, name: campaignName }}
            selectedIds={selectedVisible}
            initialStatus={filterStatus !== "All" ? filterStatus : null}
            initialFrom={dateFrom}
            initialTo={dateTo}
            onClose={() => setReportOpen(false)}
            onQueued={() => {
              setReportOpen(false);
              setReportReload((n) => n + 1);
            }}
          />
        )}
      </AnimatePresence>

      {/* ── Floating Bulk Bar ── */}
      <AnimatePresence>
        {isAdmin && selectedVisible.length > 0 && (
          <BulkBar
            count={selectedVisible.length}
            onApproveAll={() => bulkUpdate("Approved")}
            onRejectAll={() => bulkUpdate("Rejected")}
            onCompleteAll={() => bulkUpdate("Completed")}
            onClear={clearSelect}
            loading={bulkLoading}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
