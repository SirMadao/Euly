// Images in studio pages: Obsidian-style embeds by file name (![[Pasted image 20261212.png|300]]).
export const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
export const IMAGE_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp' };
/** Largest image kept after any downscaling. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export const isImageName = (name: string) => IMAGE_EXT.test(name.trim());
export const baseName = (path: string) => path.split(/[\\/]/).pop()!.trim();
export const mimeFor = (name: string) => IMAGE_MIME[name.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream';
export const extFor = (mime: string) => Object.entries(IMAGE_MIME).find(([, m]) => m === mime)?.[0] ?? 'png';

/** Image names a note embeds with ![[...]], by base name (Obsidian resolves embeds by file name). */
export function imageRefs(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
    const name = baseName(m[1]!);
    if (isImageName(name)) out.add(name);
  }
  return [...out];
}

/** Obsidian's own naming for pasted images, so pages stay readable in either app. */
export function pastedName(at: number, ext: string): string {
  const d = new Date(at), p = (n: number) => String(n).padStart(2, '0');
  return `Pasted image ${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}

/** A free name: "x.png", then "x 1.png", "x 2.png"… (case-insensitive, like the index). */
export function freeName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 1; ; i++) { const n = `${stem} ${i}${ext}`; if (!used.has(n.toLowerCase())) return n; }
}

/** Obsidian's ![[img.png|300]] or |300x200 sets the width; any other alias is alt text. */
export function embedSize(alias: string | null | undefined): { width: number | null; alt: string | null } {
  const m = alias ? /^\s*(\d{1,4})(?:x\d{1,4})?\s*$/.exec(alias) : null;
  return m ? { width: Number(m[1]), alt: null } : { width: null, alt: alias?.trim() || null };
}

/** Image names used by any of the given page bodies. */
export function usedImages(bodies: string[]): Set<string> {
  const s = new Set<string>();
  for (const b of bodies) for (const n of imageRefs(b)) s.add(n.toLowerCase());
  return s;
}
