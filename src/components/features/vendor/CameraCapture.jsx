import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Check, Loader2, RotateCcw, Smartphone } from "lucide-react";
import { compressImage } from "../../../utils/compressImage";

// Only phone/tablet browsers implement `capture`. Elsewhere the same input would open a
// file picker, which vendors must not have, so those devices get a message instead.
const CAN_CAPTURE = "capture" in document.createElement("input");

// Opens the phone's own camera app, then shows the shot full screen: Retake or Use photo.
// onAdd(file) receives the compressed photo only after "Use photo".
export default function CameraCapture({ count, onAdd, disabled }) {
  const inputRef = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [preparing, setPreparing] = useState(false);

  const url = useMemo(() => photo && URL.createObjectURL(photo), [photo]);
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  const openCamera = () => inputRef.current?.click();

  // Cancelling the camera fires no change event, so a retake that's cancelled keeps the old shot.
  const onCapture = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // iOS names every shot image.jpg; without this the next one may not fire
    if (!file?.type.startsWith("image/")) return;
    setPreparing(true);
    setPhoto(await compressImage(file));
    setPreparing(false);
  };

  const usePhoto = () => {
    onAdd(photo);
    setPhoto(null);
  };

  if (!CAN_CAPTURE) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-bg-surface p-4">
        <Smartphone size={24} className="flex-shrink-0 text-primary" />
        <p className="text-sm text-text-secondary">
          Photos are taken with the phone camera. Open this app on your phone to add them.
        </p>
      </div>
    );
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={onCapture}
      />

      <button
        type="button"
        onClick={openCamera}
        disabled={disabled || preparing}
        className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed border-primary-light bg-primary-50 px-4 py-7 transition-transform active:scale-[0.98] disabled:opacity-60"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-white shadow-lg">
          {preparing ? <Loader2 size={28} className="animate-spin" /> : <Camera size={28} />}
        </span>
        <span className="font-display text-lg font-bold leading-none text-text-primary">
          {preparing ? "Preparing photo…" : count ? "Take Another Photo" : "Take Photo"}
        </span>
        <span className="text-xs text-text-secondary">
          {count ? `${count} photo${count === 1 ? "" : "s"} added` : "Opens your phone camera"}
        </span>
      </button>

      {/* Portal: animated parents have a transform, which would trap a fixed overlay. */}
      {photo &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Check your photo"
            className="fixed inset-0 z-[100] flex h-[100dvh] flex-col bg-black text-white"
            style={{
              paddingTop: "env(safe-area-inset-top)",
              paddingBottom: "env(safe-area-inset-bottom)",
              paddingLeft: "env(safe-area-inset-left)",
              paddingRight: "env(safe-area-inset-right)",
            }}
          >
            <div className="px-4 py-3 text-center">
              <p className="font-display text-xl font-bold leading-tight">Check your photo</p>
              <p className="text-xs text-white/70">Is the whole wall visible and sharp?</p>
            </div>

            <div className="relative min-h-0 flex-1">
              <img src={url} alt="Photo just taken" className="h-full w-full object-contain" />
              {preparing && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                  <Loader2 size={36} className="animate-spin" />
                </div>
              )}
            </div>

            <div className="flex gap-3 p-4">
              <button
                type="button"
                onClick={openCamera}
                disabled={preparing}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl border border-white/50 font-display text-base font-bold uppercase tracking-wider active:bg-white/10 disabled:opacity-50"
              >
                <RotateCcw size={18} /> Retake
              </button>
              <button
                type="button"
                autoFocus
                onClick={usePhoto}
                disabled={preparing}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl bg-primary font-display text-base font-bold uppercase tracking-wider active:opacity-80 disabled:opacity-50"
              >
                <Check size={20} /> Use Photo
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
