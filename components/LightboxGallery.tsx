"use client";

import { useState } from "react";
import Image from "next/image";

export type LightboxImage = { src: string; alt: string; caption?: string };

// Clickable thumbnail grid with a full-screen lightbox — used on the
// homepage studio gallery so tiles don't look clickable but do nothing.
export default function LightboxGallery({
  images,
  gridClassName = "grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-4",
}: {
  images: LightboxImage[];
  gridClassName?: string;
}) {
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  return (
    <>
      <div className={gridClassName}>
        {images.map((img) => (
          <button
            key={img.src}
            type="button"
            onClick={() => setLightbox(img)}
            className="reveal relative aspect-square rounded-[20px] overflow-hidden cursor-pointer transition-transform hover:scale-105 block w-full"
            aria-label={`View larger: ${img.alt}`}
          >
            <Image src={img.src} alt={img.alt} fill sizes="(max-width: 768px) 50vw, 20vw" className="object-cover" />
          </button>
        ))}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-[2000] bg-ink/80 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
        >
          <div className="relative w-[80vw] max-w-3xl h-[85vh]">
            <Image
              src={lightbox.src}
              alt={lightbox.alt}
              fill
              sizes="(max-width: 768px) 80vw, 768px"
              className="rounded-2xl object-contain"
            />
            {lightbox.caption && (
              <p className="text-white text-center text-[0.9rem] mt-3">{lightbox.caption}</p>
            )}
            <button
              onClick={() => setLightbox(null)}
              className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/20 text-white grid place-items-center hover:bg-white/30 transition-colors"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </>
  );
}
