import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import type { Place } from "./model";
export function Gallery({ p }: { p: Place }) {
  const [current, set] = useState<number | null>(null),
    dlg = useRef<HTMLDialogElement>(null);
  const photos = [
    {
      image: p.image,
      credit: p.credit,
      license: p.license,
      photoSource: p.photoSource,
    },
    ...(p.gallery || []),
  ].filter((v) => v.image);
  useEffect(() => {
    if (current !== null && !dlg.current?.open) dlg.current?.showModal();
  }, [current]);
  if (!photos.length) return null;
  return (
    <section className="article-part">
      <h2>Фотогалерея</h2>
      <div className="gallery">
        {photos.map((im, i) => (
          <button
            onClick={() => set(i)}
            key={im.image}
            aria-label={"Увеличить фотографию " + (i + 1)}
          >
            <img
              loading="lazy"
              src={im.image}
              alt={p.name + " · фотография " + (i + 1)}
            />
          </button>
        ))}
      </div>
      {current !== null && (
        <dialog
          className="lightbox"
          ref={dlg}
          onClose={() => set(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") set((current + 1) % photos.length);
            if (e.key === "ArrowLeft")
              set((current + photos.length - 1) % photos.length);
          }}
        >
          <div className="lightbox-tools">
            <b>
              {p.name} · {current + 1} / {photos.length}
            </b>
            <button aria-label="Закрыть фотографию" onClick={() => set(null)}>
              <Icon name="close" />
            </button>
          </div>
          <img src={photos[current].image} alt={p.name} />
          <div className="lightbox-tools">
            <a
              href={photos[current].photoSource}
              target="_blank"
              rel="noreferrer"
            >
              {photos[current].credit} · {photos[current].license} ↗
            </a>
            {photos.length > 1 && (
              <button onClick={() => set((current + 1) % photos.length)}>
                Следующий кадр →
              </button>
            )}
          </div>
        </dialog>
      )}
    </section>
  );
}
