import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Images,
} from "lucide-react";
import { addMoreImages } from "../../../api/vendorApi";
import CameraCapture from "./CameraCapture";
import ImagePreviewGrid from "./ImagePreviewGrid";
import { clearDraft, loadDraftPhotos, readDraft, saveDraftPhotos } from "../../../utils/photoDraft";
import { useHoldUpdates } from "../../../utils/appUpdate";

export default function AddImagesModal({ record, onClose, onUploaded }) {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null); // "success" | "error"
  const [errorMsg, setErrorMsg] = useState("");

  useHoldUpdates();

  // Photos taken before the phone closed the app (see photoDraft.js).
  useEffect(() => {
    let cancelled = false;
    if (readDraft()?.count) loadDraftPhotos().then((files) => !cancelled && setImages(files));
    return () => {
      cancelled = true;
    };
  }, []);

  const previewUrls = useMemo(() => images.map((f) => URL.createObjectURL(f)), [images]);
  useEffect(() => () => previewUrls.forEach(URL.revokeObjectURL), [previewUrls]);

  // Files have no id; name + compressed size is unique enough (iOS names every shot image.jpg).
  const photoId = (f) => f.name + f.size;
  const updateImages = (next) => {
    setImages(next);
    saveDraftPhotos(next);
  };
  const addPhoto = (file) => {
    if (!images.some((f) => photoId(f) === photoId(file))) updateImages([...images, file]);
  };
  const removeImage = (id) => updateImages(images.filter((f) => photoId(f) !== id));

  const handleUpload = async () => {
    if (!images.length) return;
    setLoading(true);
    setStatus(null);
    setErrorMsg("");

    try {
      const res = await addMoreImages({ uniqueId: record.ID, images });
      if (!res?.Status) throw new Error(res?.Message || "Upload failed");

      clearDraft();
      setStatus("success");
      setTimeout(() => {
        onUploaded();
        onClose();
      }, 1200);
    } catch (err) {
      setErrorMsg(err.message || "Upload failed. Please try again.");
      setStatus("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        key="backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(6px)" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={(e) => e.target === e.currentTarget && !loading && !images.length && onClose()}
      >
        {/* Modal Card */}
        <motion.div
          key="modal"
          className="w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl"
          style={{
            background: "var(--color-bg-card)",
            border: "1px solid var(--color-border)",
          }}
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.97 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
        >
          {/* ── Header ── */}
          <div
            className="flex items-center justify-between px-6 py-4 border-b"
            style={{ borderColor: "var(--color-border)" }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{
                  background:
                    "color-mix(in srgb, var(--color-primary) 14%, transparent)",
                }}
              >
                <Images size={17} style={{ color: "var(--color-primary)" }} />
              </div>
              <div>
                <h2
                  className="font-display font-bold text-base uppercase tracking-wide leading-none"
                  style={{ color: "var(--color-text-primary)" }}
                >
                  Add Photos
                </h2>
                <p
                  className="text-xs mt-0.5 font-body"
                  style={{ color: "var(--color-text-muted)" }}
                >
                  ID:{" "}
                  <span
                    className="font-mono font-semibold"
                    style={{ color: "var(--color-primary)" }}
                  >
                    {record.ID}
                  </span>
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg transition-all hover:opacity-60"
              style={{ color: "var(--color-text-muted)" }}
              disabled={loading}
            >
              <X size={17} />
            </button>
          </div>

          {/* ── Body ── */}
          <div className="px-6 py-5 space-y-4">
            <CameraCapture
              count={images.length}
              onAdd={addPhoto}
              disabled={loading || status === "success"}
            />

            {/* Preview Grid */}
            <AnimatePresence>
              {images.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                >
                  <div className="max-h-[35vh] overflow-y-auto">
                    <ImagePreviewGrid
                      images={images.map((f, i) => ({ id: photoId(f), preview: previewUrls[i] }))}
                      onRemove={loading ? null : removeImage}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Status feedback */}
            <AnimatePresence>
              {status === "success" && (
                <motion.div
                  className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-body"
                  style={{
                    background: "rgba(16,185,129,0.1)",
                    color: "#10b981",
                  }}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <CheckCircle2 size={16} />
                  <span className="font-semibold">
                    Photos uploaded successfully!
                  </span>
                </motion.div>
              )}
              {status === "error" && (
                <motion.div
                  className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-body"
                  style={{
                    background: "rgba(239,68,68,0.09)",
                    color: "#ef4444",
                  }}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <AlertCircle size={16} />
                  <span>{errorMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Footer ── */}
          <div
            className="flex gap-3 px-6 py-4 border-t"
            style={{ borderColor: "var(--color-border)" }}
          >
            <button
              onClick={onClose}
              disabled={loading}
              className="flex-1 px-4 py-2.5 rounded-xl text-sm font-display font-semibold uppercase tracking-wider border transition-all hover:opacity-80 disabled:opacity-40"
              style={{
                borderColor: "var(--color-border)",
                color: "var(--color-text-secondary)",
                background: "transparent",
              }}
            >
              Cancel
            </button>

            <motion.button
              onClick={handleUpload}
              disabled={loading || !images.length || status === "success"}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-display font-semibold uppercase tracking-wider text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: "var(--color-primary)" }}
              whileHover={!loading && images.length ? { opacity: 0.9 } : {}}
              whileTap={!loading && images.length ? { scale: 0.98 } : {}}
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Uploading…
                </>
              ) : (
                <>
                  <Upload size={14} />
                  Upload {images.length > 0 ? `(${images.length})` : ""}
                </>
              )}
            </motion.button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
