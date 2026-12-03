"""Populate the disposable demonstration DB with official YouTube catalogue rows."""
import base64
from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
from zoneinfo import ZoneInfo

from intelligence_worker import channels, youtube


def main():
    marker = Path("output/dev-a-db/.adme-generated-qa")
    if os.getenv("ADME_LOCAL_QA") != "1" or not marker.is_file():
        raise SystemExit("Requires the marked local QA stack")
    deadline = datetime(2026, 12, 24, tzinfo=ZoneInfo("Asia/Seoul"))
    if datetime.now(tz=deadline.tzinfo) >= deadline:
        raise SystemExit("The December demonstration has ended")
    topics = ["뷰티", "패션", "테크 리뷰", "게임", "홈트", "요리", "여행", "브이로그", "교육"]
    ids = {}
    for topic in topics:
        result = youtube("search", part="snippet", type="channel", q=topic,
                         regionCode="KR", relevanceLanguage="ko", maxResults=10,
                         fields="items/id/channelId")
        ids.update((item["id"]["channelId"], None) for item in result["items"])
    owner = youtube("channels", part="id", forHandle="@궤변브레이커", fields="items/id")
    ids.update((item["id"], None) for item in owner.get("items", []))
    ids = list(ids)
    rows = []
    for offset in range(0, len(ids), 25):
        rows.extend(channels(ids[offset:offset + 25]))
    if not rows:
        raise SystemExit("No public channel records returned")
    # Keep only public catalogue fields. Consent and account linkage remain separate.
    for row in rows:
        row["metadata"].pop("description", None)
    encoded = base64.b64encode(json.dumps(rows).encode()).decode()
    sql = f"""
        begin;
        create temporary table demonstration_import(channel_id text primary key) on commit drop;
        with source as (
          select * from jsonb_to_recordset(convert_from(decode('{encoded}','base64'),'UTF8')::jsonb)
            as r(id text,title text,subscribers bigint,metadata jsonb,videos jsonb)
        ), accepted as (
          insert into adme_ops.channels(channel_id,title,subscriber_count,metadata,videos,review)
          select id,title,subscribers,metadata,
            coalesce((select jsonb_agg(v order by ordinal) from jsonb_array_elements(videos) with ordinality as x(v,ordinal)
              where adme_creator.safe_public_text(v->>'title')), '[]'::jsonb), 'accepted'
          from source
          where adme_creator.safe_public_text(title) and length(title) between 1 and 100
            and not adme_ops.source_deleted(id)
          on conflict(channel_id) do update set title=excluded.title, subscriber_count=excluded.subscriber_count,
            metadata=excluded.metadata, videos=excluded.videos, review=excluded.review
          where adme_ops.channels.review <> 'rejected'
          returning channel_id
        )
        insert into demonstration_import select channel_id from accepted;
        update adme_ops.channels set expires_at=least(expires_at,'{deadline.isoformat()}'::timestamptz)
        where channel_id in (select channel_id from demonstration_import);
        delete from adme_ops.featured_channel_ids f using adme_ops.channels c
        where f.channel_id=c.channel_id and c.title like 'QA YouTube 채널 %';
        insert into adme_ops.featured_channel_ids(channel_id)
        select channel_id from demonstration_import on conflict do nothing;
        select json_build_object('official_channels',count(*)) from demonstration_import;
        commit;
    """
    subprocess.run(["docker", "exec", "-i", "supabase_db_dev-a-db", "psql", "-U",
                    "postgres", "-d", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"],
                   input=sql, text=True, check=True)


if __name__ == "__main__":
    main()
