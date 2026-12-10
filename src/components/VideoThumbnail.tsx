"use client";

import { useState } from "react";
import Image from "next/image";
import { Film } from "lucide-react";

interface VideoThumbnailProps {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  iconClassName?: string;
}

export function VideoThumbnail({
  src,
  alt,
  sizes,
  className = "object-cover",
  iconClassName = "h-6 w-6 text-slate-600",
}: VideoThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showFallback = !src || failedSrc === src;

  if (showFallback) {
    return (
      <div
        className="flex h-full w-full items-center justify-center bg-slate-900"
        role="img"
        aria-label={alt}
      >
        <Film className={iconClassName} />
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
