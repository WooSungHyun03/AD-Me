"use client";

import { useState } from "react";
import { Play, UserRound } from "lucide-react";

export function YoutubeImage({
  src,
  kind,
  eager = false,
}: {
  src?: string;
  kind: "avatar" | "banner" | "thumbnail";
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  return (
    <span className={`youtube-image youtube-image--${kind}`} aria-hidden="true">
      {kind === "avatar" && <UserRound />}
      {kind === "thumbnail" && <Play />}
      {src && failed !== src && (
        // Official thumbnails are served directly with a local fallback on failure.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          referrerPolicy="no-referrer"
          style={{ opacity: loaded === src ? 1 : 0 }}
          ref={(node) => {
            // A cached failure can happen before hydration attaches onError.
            if (node?.complete) {
              const valid = node.naturalWidth > 0;
              queueMicrotask(() => (valid ? setLoaded(src) : setFailed(src)));
            }
          }}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
        />
      )}
    </span>
  );
}
