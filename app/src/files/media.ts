// Images for studio pages: prepare (downscale only when large), store, and show via object URLs.
import { useEffect, useState } from 'react';
import { MAX_IMAGE_BYTES, extFor, isImageName, mimeFor, pastedName } from '@euly/shared';
import { getMedia, saveMedia } from '../db/repo';

const SHRINK_OVER = 1.5 * 1024 * 1024;
const MAX_SIDE = 2400;
const RASTER = /^image\/(png|jpeg|webp|avif|bmp)$/;

export const isImageFile = (f: File) => /^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(f.type) || (!f.type && isImageName(f.name));

/** Large photos and screenshots are re-encoded (longest side 2400 px, WebP); GIFs keep their animation. */
async function prepare(file: File, shrink: boolean): Promise<{ bytes: Uint8Array; mime: string; ext: string | null }> {
  const mime = file.type || mimeFor(file.name);
  if (shrink && file.size > SHRINK_OVER && RASTER.test(mime) && 'createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.85));
      if (blob && blob.size < file.size) return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/webp', ext: 'webp' };
    } catch { /* keep the original */ }
  }
  return { bytes: new Uint8Array(await file.arrayBuffer()), mime, ext: null };
}

export type AttachResult = { ok: true; name: string } | { ok: false; reason: string };

/** Store a pasted, dropped or chosen image; returns the name to embed. */
export async function attachImage(file: File, opts: { name?: string; keepExisting?: boolean } = {}): Promise<AttachResult> {
  if (!isImageFile(file)) return { ok: false, reason: `“${file.name || 'That file'}” isn't an image Euly can show (PNG, JPEG, GIF, WebP, AVIF or BMP).` };
  // A given name (imports) must stay exactly as the notes embed it, so those bytes are kept as they are.
  const p = await prepare(file, !opts.name);
  if (p.bytes.byteLength > MAX_IMAGE_BYTES) return { ok: false, reason: `“${file.name}” is ${(p.bytes.byteLength / 1048576).toFixed(1)} MB; images up to 8 MB can be added.` };
  const pasted = !file.name || /^image\.(png|jpe?g|gif|webp)$/i.test(file.name);
  let name = opts.name ?? (pasted ? pastedName(Date.now(), extFor(p.mime)) : file.name.replace(/[[\]|#^]/g, ' ').trim());
  if (p.ext) name = name.replace(/\.[^.]+$/, `.${p.ext}`);
  const r = await saveMedia(name, p.mime, p.bytes, { keepExisting: opts.keepExisting });
  return { ok: true, name: r.name };
}

export const imageEmbed = (name: string) => `![[${name}]]`;

/** Object URL for a stored image, revoked when no longer shown. undefined while loading, null if missing. */
export function useMediaUrl(name: string): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true, made: string | null = null;
    setUrl(undefined);
    void getMedia(name).then((m) => {
      if (!live) return;
      if (!m) { setUrl(null); return; }
      made = URL.createObjectURL(new Blob([m.bytes as BlobPart], { type: m.mime }));
      setUrl(made);
    }, () => live && setUrl(null));
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [name]);
  return url;
}
