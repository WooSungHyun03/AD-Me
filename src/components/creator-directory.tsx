import Link from "next/link";
import { BadgeCheck, X } from "lucide-react";
import type { FeaturedChannel } from "@/lib/featured-youtube";
import { isVerifiedChannel, VERIFIED_BADGE_LABEL } from "@/lib/verified-channels";
import { publicTopicOptions } from "@/lib/public-youtube-topics";
import {
  activeFilterChips,
  activeWindows,
  channelTopics,
  directoryHref,
  isPresetActive,
  lastUploadAt,
  pageWindow,
  reachRatio,
  sortOptions,
  subscriberPresets,
  viewsPresets,
  type DirectoryFilters,
} from "@/lib/creator-discovery";
import { YoutubeImage } from "./youtube-image";
import { FilterDisclosure } from "./filter-disclosure";
import { SaveYoutubeChannel } from "./save-youtube-channel";

const compact = new Intl.NumberFormat("ko-KR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const shortDate = new Intl.DateTimeFormat("ko-KR", {
  month: "numeric",
  day: "numeric",
  timeZone: "Asia/Seoul",
});
const monthDate = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "numeric",
  timeZone: "Asia/Seoul",
});
const percent = new Intl.NumberFormat("ko-KR", {
  style: "percent",
  maximumFractionDigits: 0,
});

function metric(value: number | null | undefined, unit: string) {
  return value == null ? "—" : `${compact.format(value)}${unit}`;
}

export function CreatorFilterPanel({
  filters,
  total,
  shown,
}: {
  filters: DirectoryFilters;
  total: number;
  shown: number;
}) {
  const chips = activeFilterChips(filters);
  return (
    <aside className="cd-filters" aria-label="공개 채널 필터">
      <FilterDisclosure
        summary={
          <>
            상세 필터
            {chips.length > 0 && <span className="cd-count-pill">{chips.length}</span>}
          </>
        }
      >
        <form method="get" action="/creators" className="cd-filter-form">
          {filters.q && <input type="hidden" name="q" value={filters.q} />}
          <fieldset>
            <legend>주제</legend>
            <div className="cd-chip-set">
              {Object.keys(publicTopicOptions).map((topic) => (
                <label key={topic} className="cd-chip-option">
                  <input
                    type="checkbox"
                    name="topic"
                    value={topic}
                    defaultChecked={filters.topics.includes(topic as never)}
                  />
                  <span>{topic}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>구독자 수</legend>
            <div className="cd-range">
              <input
                type="number"
                name="subs-min"
                min={0}
                inputMode="numeric"
                placeholder="최소"
                aria-label="최소 구독자 수"
                defaultValue={filters.subsMin ?? ""}
              />
              <span aria-hidden="true">~</span>
              <input
                type="number"
                name="subs-max"
                min={0}
                inputMode="numeric"
                placeholder="최대"
                aria-label="최대 구독자 수"
                defaultValue={filters.subsMax ?? ""}
              />
            </div>
            <div className="cd-presets" aria-label="구독자 수 빠른 선택">
              {subscriberPresets.map((preset) => (
                <Link
                  key={preset.key}
                  href={directoryHref(filters, { subsMin: preset.min, subsMax: preset.max })}
                  aria-current={isPresetActive(filters, preset) ? "true" : undefined}
                >
                  {preset.label}
                </Link>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>평균 조회수</legend>
            <div className="cd-range">
              <input
                type="number"
                name="views-min"
                min={0}
                inputMode="numeric"
                placeholder="최소 평균 조회수"
                aria-label="최소 평균 조회수"
                defaultValue={filters.viewsMin ?? ""}
              />
            </div>
            <div className="cd-presets" aria-label="평균 조회수 빠른 선택">
              {viewsPresets.map((value) => (
                <Link
                  key={value}
                  href={directoryHref(filters, { viewsMin: value })}
                  aria-current={filters.viewsMin === value ? "true" : undefined}
                >
                  {compact.format(value)}+
                </Link>
              ))}
            </div>
          </fieldset>
          <label className="cd-field">
            최근 활동
            <select name="active" defaultValue={filters.active ?? ""}>
              <option value="">전체</option>
              {activeWindows.map((days) => (
                <option key={days} value={days}>
                  {days}일 내 영상 업로드
                </option>
              ))}
            </select>
          </label>
          <label className="cd-check">
            <input type="checkbox" name="verified" value="1" defaultChecked={filters.verified} />
            인증 채널만 보기
          </label>
          <label className="cd-field">
            정렬
            <select name="sort" defaultValue={filters.sort}>
              {sortOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="cd-filter-actions">
            <button type="submit" className="button primary">
              필터 적용
            </button>
            <Link className="button outline" href="/creators">
              초기화
            </Link>
          </div>
          <p className="cd-filter-note">
            전체 {total.toLocaleString("ko-KR")}개 중 {shown.toLocaleString("ko-KR")}개가 조건에 맞습니다.
          </p>
        </form>
      </FilterDisclosure>
    </aside>
  );
}

export function ActiveFilterBar({
  filters,
  shown,
  total,
}: {
  filters: DirectoryFilters;
  shown: number;
  total: number;
}) {
  const chips = activeFilterChips(filters);
  return (
    <div className="cd-summary">
      <p className="cd-result-count" aria-live="polite">
        <strong>{shown.toLocaleString("ko-KR")}</strong>개 채널
        {shown !== total && <span> / 전체 {total.toLocaleString("ko-KR")}개</span>}
      </p>
      {chips.length > 0 && (
        <ul className="cd-active-chips" aria-label="적용된 필터">
          {chips.map((chip) => (
            <li key={chip.key}>
              <Link href={directoryHref(filters, chip.patch)} aria-label={`${chip.label} 필터 해제`}>
                {chip.label}
                <X size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
          <li>
            <Link className="cd-reset" href="/creators">
              전체 초기화
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}

export function CreatorDirectoryList({
  channels,
  saved,
  signedIn,
}: {
  channels: FeaturedChannel[];
  saved: ReadonlySet<string>;
  signedIn: boolean;
}) {
  // Show the totals columns only when the directory data actually carries them.
  const hasTotals = channels.some(
    (c) => c.metadata?.videoCount != null || c.metadata?.views != null,
  );
  return (
    <div className={hasTotals ? "cd-list" : "cd-list cd-no-totals"} role="list">
      <div className="cd-head" aria-hidden="true">
        <span>채널</span>
        <span>구독자</span>
        <span>평균 조회수</span>
        {hasTotals && <span>영상 수</span>}
        {hasTotals && <span>총 조회수</span>}
        <span>최근 갱신</span>
        <span />
      </div>
      {channels.map((channel) => {
        const meta = channel.metadata;
        const topics = channelTopics(channel);
        const ratio = reachRatio(channel);
        const uploaded = lastUploadAt(channel);
        const description = meta?.description?.replace(/\s+/g, " ").trim();
        return (
          <article
            key={channel.channel_id}
            className="cd-row"
            role="listitem"
            data-testid="youtube-channel"
          >
            <div className="cd-channel">
              <YoutubeImage src={meta?.avatar} kind="avatar" />
              <div className="cd-channel-text">
                <h3>
                  <Link className="cd-link" href={"/creators/youtube/" + channel.channel_id}>
                    {channel.title}
                  </Link>
                  {isVerifiedChannel(channel) && (
                    <span className="verified-mark" title={VERIFIED_BADGE_LABEL}>
                      <BadgeCheck size={16} aria-hidden="true" />
                      <span className="sr-only">인증 채널</span>
                    </span>
                  )}
                </h3>
                {topics.length > 0 && (
                  <ul className="cd-topics">
                    {topics.map((topic) => (
                      <li key={topic}>{topic}</li>
                    ))}
                  </ul>
                )}
                {description && <p className="cd-desc">{description}</p>}
                <p className="cd-meta">
                  {meta?.createdAt && <span>개설 {monthDate.format(new Date(meta.createdAt))}</span>}
                  {uploaded != null && <span>최근 업로드 {shortDate.format(new Date(uploaded))}</span>}
                </p>
              </div>
            </div>
            <div className="cd-cell" data-label="구독자">
              <strong>{channel.subscriber_count == null ? "비공개" : metric(channel.subscriber_count, "명")}</strong>
            </div>
            <div className="cd-cell" data-label="평균 조회수">
              <strong>{metric(channel.average_views, "회")}</strong>
              {(channel.view_sample_size ?? 0) > 0 && (
                <small>
                  최근 {channel.view_sample_size}개 영상
                  {ratio != null && ` · 구독자 대비 ${percent.format(ratio)}`}
                </small>
              )}
            </div>
            {hasTotals && (
              <div className="cd-cell" data-label="영상 수">
                <strong>{metric(meta?.videoCount, "개")}</strong>
              </div>
            )}
            {hasTotals && (
              <div className="cd-cell" data-label="총 조회수">
                <strong>{metric(meta?.views, "회")}</strong>
              </div>
            )}
            <div className="cd-cell" data-label="최근 갱신">
              <strong>{shortDate.format(new Date(channel.fetched_at))}</strong>
            </div>
            <div className="cd-action">
              {signedIn && (
                <SaveYoutubeChannel id={channel.channel_id} saved={saved.has(channel.channel_id)} compact />
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function DirectoryPagination({
  filters,
  page,
  pages,
}: {
  filters: DirectoryFilters;
  page: number;
  pages: number;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="공개 채널 페이지" className="cd-pagination">
      {page > 1 ? (
        <Link className="button outline" href={directoryHref(filters, { page: page - 1 })} rel="prev">
          이전
        </Link>
      ) : (
        <span className="button outline" aria-disabled="true">
          이전
        </span>
      )}
      <ol>
        {pageWindow(page, pages).map((entry, index) =>
          entry === "gap" ? (
            <li key={"gap" + index} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={entry}>
              <Link
                href={directoryHref(filters, { page: entry })}
                aria-current={entry === page ? "page" : undefined}
              >
                {entry}
              </Link>
            </li>
          ),
        )}
      </ol>
      {page < pages ? (
        <Link className="button outline" href={directoryHref(filters, { page: page + 1 })} rel="next">
          다음
        </Link>
      ) : (
        <span className="button outline" aria-disabled="true">
          다음
        </span>
      )}
    </nav>
  );
}
