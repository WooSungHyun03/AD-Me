import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ClipboardList } from "lucide-react";
import type { z } from "zod";
import {
  jobAccepting,
  jobDeadline,
  jobExpiry,
  type jobsSchema,
} from "@/app/jobs/model";
import { campaignCover } from "@/lib/campaign-showcase";

export function CampaignCards({
  rows,
  heading: Title = "h2",
}: {
  rows: z.infer<typeof jobsSchema>;
  heading?: "h2" | "h3";
}) {
  return (
    <ul className="campaign-gallery">
      {rows.map((row) => {
        const cover = campaignCover(row.image_key);
        const open = jobAccepting(row);
        const deadline = jobDeadline(row);
        const statusLabel = open
          ? "모집 중"
          : row.status === "draft"
            ? "작성 중"
            : "모집 종료";
        return (
          <li className="campaign-gallery-card" key={row.id}>
            <Link
              className="campaign-gallery-image"
              href={"/jobs/" + row.id}
              // Decorative duplicate of the title link below (same destination): keeps one tab stop and one accessible name per card.
              aria-hidden="true"
              tabIndex={-1}
            >
              {cover ? (
                <Image
                  src={cover}
                  alt=""
                  width={640}
                  height={400}
                  sizes="(max-width: 640px) 100vw, 420px"
                />
              ) : (
                <div className="campaign-cover-empty">
                  <ClipboardList size={48} aria-hidden="true" />
                  <span>{row.brief.category}</span>
                </div>
              )}
              <span className="campaign-status" data-open={open}>
                {statusLabel}
              </span>
            </Link>
            <div className="campaign-gallery-content">
              <p className="campaign-category">
                {row.brief.category} · {row.brief.format}
              </p>
              <Title className="campaign-card-title">
                <Link href={"/jobs/" + row.id}>{row.brief.title}</Link>
              </Title>
              <p>{row.brief.product}</p>
              {row.brand_id && (
                <Link
                  className="discovery-text-link"
                  href={"/brands/" + row.brand_id}
                >
                  {row.brand_name}
                </Link>
              )}
              <p className="campaign-card-meta">
                {[
                  deadline && `${jobExpiry(deadline)} 마감`,
                  row.capacity != null && `선정 ${row.capacity}명`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="campaign-gallery-footer">
                <span>
                  광고 예산
                  <strong>
                    {row.brief.budget_krw.toLocaleString("ko-KR")}원
                  </strong>
                </span>
                <Link className="button outline" href={"/jobs/" + row.id}>
                  상세 보기 <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
