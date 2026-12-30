"use client";
import Image from "next/image";
import { useState } from "react";
import { canOptimize } from "@/lib/image-source";

const placeholder = "/placeholder.svg";

// Tries the optimized photo, then the original file, then the placeholder.
export function Photo({
  src,
  alt,
  sizes,
  eager,
}: {
  src: string;
  alt: string;
  sizes: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState({ src, count: 0 });
  const failures = failed.src === src ? failed.count : 0;
  const sources = [
    ...(canOptimize(src) ? [{ src, unoptimized: false }] : []),
    { src, unoptimized: true },
    { src: placeholder, unoptimized: true },
  ];
  const last = sources.length - 1;
  return (
    <Image
      {...sources[Math.min(failures, last)]}
      width={1200}
      height={800}
      sizes={sizes}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      onError={() => {
        if (failures < last) setFailed({ src, count: failures + 1 });
      }}
    />
  );
}
