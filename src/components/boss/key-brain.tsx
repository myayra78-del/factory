import { useState } from "react";

export function siteOf(raw: string) {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.hostname.includes(".") ? u : null;
  } catch {
    return null;
  }
}

/** A website's own icon on a light tile, or its first letter when it has none. */
export function SiteIcon({ url, label, icon }: { url: string; label: string; icon?: string }) {
  const [broken, setBroken] = useState(0);
  const site = siteOf(url);
  const tries = icon ? [icon, `${site?.origin}/favicon.ico`] : [`${site?.origin}/favicon.ico`];
  const src = tries[broken];
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-offwhite font-semibold text-ink">
      {site && src ? (
        <img
          src={src}
          alt=""
          className="size-6"
          loading="lazy"
          onError={() => setBroken((n) => n + 1)}
        />
      ) : (
        label.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
