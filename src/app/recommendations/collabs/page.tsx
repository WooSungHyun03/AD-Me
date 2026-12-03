import { permanentRedirect } from "next/navigation";

// Merged into one page per side (광고사·캠페인 / 인플루언서·협업).
export default function Page() {
  permanentRedirect("/recommendations/creator-partners");
}
