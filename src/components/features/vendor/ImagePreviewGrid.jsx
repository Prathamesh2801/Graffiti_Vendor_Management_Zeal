import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

export default function ImagePreviewGrid({ images, onRemove }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span
          className="text-xs font-bold uppercase tracking-widest"
          style={{
            fontFamily: "var(--font-display)",
            color: "var(--color-text-secondary)",
          }}
        >
          Your Photos
        </span>
        <span
          className="text-xs font-bold"
          style={{
            fontFamily: "var(--font-display)",
            color: "var(--color-primary)",
          }}
        >
          {images.length} photo{images.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <AnimatePresence>
          {images.map((item, index) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, scale: 0.82 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.75 }}
              transition={{
                duration: 0.28,
                ease: [0.22, 1, 0.36, 1],
                delay: index * 0.04,
              }}
              className="relative rounded-xl overflow-hidden group"
              style={{
                aspectRatio: "1",
                background: "var(--color-bg-secondary)",
              }}
            >
              <img
                src={item.preview}
                alt={`Preview ${index + 1}`}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />

              {/* Always visible: phones have no hover */}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute right-0 top-0 p-1.5"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white shadow active:scale-90">
                    <X size={16} strokeWidth={3} />
                  </span>
                </button>
              )}

              {/* Index badge */}
              <div
                className="absolute bottom-1.5 left-1.5 w-5 h-5 rounded-full flex items-center justify-center text-xs font-black"
                style={{
                  background: "rgba(255,255,255,0.92)",
                  color: "var(--color-primary)",
                  fontFamily: "var(--font-display)",
                }}
              >
                {index + 1}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
