import { Search } from "lucide-react";

export function ChannelSearch({
  query = "",
  params,
}: {
  query?: string;
  params?: URLSearchParams;
}) {
  return (
    <form action="/creators" method="get" className="discovery-search">
      <label htmlFor="channel-name" className="sr-only">
        채널 이름
      </label>
      <Search className="discovery-search-icon" size={20} aria-hidden="true" />
      <input
        id="channel-name"
        type="search"
        name="q"
        maxLength={80}
        defaultValue={query}
        placeholder="YouTube 채널 이름을 검색하세요"
      />
      {[...(params ?? [])]
        .filter(([key]) => !["q", "yt-cursor", "page"].includes(key))
        .map(([key, value], index) => (
          <input key={key + index} type="hidden" name={key} value={value} />
        ))}
      <button className="button primary" type="submit">
        검색
      </button>
    </form>
  );
}
