import { deleteImages, getImages, saveImages } from "./indexedDB";
import { getUserFromStorage } from "./userRoleLocalStorage";

// Photos taken but not submitted yet. Android (and iOS with little memory) may close the app
// while the native camera is open and start it fresh afterwards; the draft brings the vendor
// back to the same step with the photos already taken. One draft at a time:
//   { type: "new", code, geo } upload step   |   { type: "add", id } Add Photos on a record
const KEY = "vendor_photo_draft";
const IMAGES = "draft";
const EMPTY_TTL = 30 * 60 * 1000; // no photos yet: only worth restoring right after a camera trip

const username = () => getUserFromStorage()?.username;

export function readDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!d || d.user !== username()) return null;
    return d.count || Date.now() - d.at < EMPTY_TTL ? d : null;
  } catch {
    return null;
  }
}

const write = (draft) => localStorage.setItem(KEY, JSON.stringify({ ...draft, at: Date.now() }));

export function startDraft(meta) {
  write({ ...meta, user: username(), count: 0 });
  // Ask the browser not to evict our photos/queue when the phone is low on space.
  navigator.storage?.persist?.().catch(() => {});
}

export function patchDraft(patch) {
  const draft = readDraft();
  if (draft) write({ ...draft, ...patch });
}

export async function saveDraftPhotos(files) {
  try {
    await saveImages(IMAGES, files);
    patchDraft({ count: files.length });
  } catch (err) {
    console.warn("Draft not saved:", err); // storage full/blocked: the form itself still works
  }
}

export const loadDraftPhotos = () => getImages(IMAGES).catch(() => []);

export function clearDraft() {
  localStorage.removeItem(KEY);
  deleteImages(IMAGES).catch(() => {});
}
