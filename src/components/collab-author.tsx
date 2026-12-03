import { BadgeCheck } from "lucide-react";
import { youtubeCount } from "@/lib/featured-youtube";
import type { CollabAuthor } from "@/lib/collab-authors";
import { VERIFIED_BADGE_LABEL } from "@/lib/verified-channels";
import { YoutubeImage } from "./youtube-image";

export function VerifiedMark() {
  return (
    <span className="verified-mark" title={VERIFIED_BADGE_LABEL}>
      <BadgeCheck size={16} aria-hidden="true" />
      <span className="sr-only">인증 채널</span>
    </span>
  );
}

/** Poster row of a collaboration card: verified channel avatar, name, mark and subscribers. */
export function CollabAuthorRow({ author }: { author: CollabAuthor }) {
  return (
    <span className="collab-author">
      <YoutubeImage src={author.metadata?.avatar} kind="avatar" />
      <span className="collab-author-text">
        <strong>
          {author.title}
          <VerifiedMark />
        </strong>
        <small>구독자 {youtubeCount(author.subscriber_count)}</small>
      </span>
    </span>
  );
}
