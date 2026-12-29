"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";

function Photo({ src, alt, eager }: { src: string; alt: string; eager?: boolean }) {
  return (
    <Image
      unoptimized
      width={1200}
      height={800}
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      onError={(e) => {
        e.currentTarget.src = "/placeholder.svg";
      }}
    />
  );
}
// Phones swipe through every photo. Larger screens show up to three, then a count.
export function PlaceGallery({
  photos,
  name,
  sample,
}: {
  photos: string[];
  name: string;
  sample: boolean;
}) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const total = photos.length;
  const hidden = total - 3;
  const label = (i: number) =>
    sample ? "Illustrative scene for this sample outing" : `${name}, photo ${i + 1}`;
  const show = (i: number) => setIndex((i + total) % total);
  const open = (i: number) => {
    show(i);
    dialog.current?.showModal();
  };
  return (
    <div className={`gallery gallery-${Math.min(total, 4)}`}>
      <div
        className="gallery-rail"
        ref={rail}
        data-lenis-prevent-horizontal
        onScroll={(e) => {
          const { scrollLeft, clientWidth } = e.currentTarget;
          setIndex(Math.min(total - 1, Math.round(scrollLeft / clientWidth)));
        }}
      >
        {photos.map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => open(i)}
            aria-label={`View photo ${i + 1} of ${total}`}
          >
            <Photo src={src} alt={label(i)} eager={i === 0} />
          </button>
        ))}
      </div>
      {hidden > 0 && (
        <button type="button" className="gallery-more" onClick={() => open(3)}>
          <Images size={24} aria-hidden="true" />+{hidden}{" "}
          {hidden === 1 ? "photo" : "photos"}
        </button>
      )}
      {total > 1 && (
        <span className="gallery-count" aria-hidden="true">
          <Images size={16} /> {index + 1} / {total}
        </span>
      )}
      {sample && <span className="sample-tag">Sample</span>}
      <dialog
        ref={dialog}
        className="lightbox"
        aria-label={`Photos of ${name}`}
        data-lenis-prevent
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        onClose={() =>
          rail.current?.scrollTo({ left: index * rail.current.clientWidth })
        }
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") show(index + 1);
          if (e.key === "ArrowLeft") show(index - 1);
        }}
      >
        <Photo key={photos[index]} src={photos[index]} alt={label(index)} />
        <button
          type="button"
          className="lightbox-close"
          aria-label="Close photos"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {total > 1 && (
          <div className="lightbox-nav">
            <button type="button" aria-label="Previous photo" onClick={() => show(index - 1)}>
              <ChevronLeft />
            </button>
            <span role="status">
              {index + 1} / {total}
            </span>
            <button type="button" aria-label="Next photo" onClick={() => show(index + 1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
