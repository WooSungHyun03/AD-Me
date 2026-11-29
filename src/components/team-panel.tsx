"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import Link from "next/link";
import {
  TEAM_ROLE_LABEL,
  ownCampaignsSchema,
  teamInviteSchema,
  teamPageSchema,
  type OwnCampaigns,
  type TeamPage,
} from "@/lib/teams";

const STATUS_LABEL = {
  draft: "초안",
  published: "공개",
  closed: "마감",
} as const;

const LOST =
  "처리 결과를 확인하지 못했습니다. 같은 내용으로 다시 시도하면 중복 없이 처리됩니다.";
const kst = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "medium",
    timeStyle: "short",
  });

async function post(body: unknown) {
  let r: Response;
  try {
    r = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw Error(LOST);
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Error(data?.error?.message ?? "요청을 처리하지 못했습니다.");
  return data;
}
async function fetchTeams() {
  const r = await fetch("/api/teams", { cache: "no-store" });
  const data = await r.json().catch(() => null);
  if (!r.ok)
    throw Error(data?.error?.message ?? "팀 정보를 불러오지 못했습니다.");
  return {
    teams: teamPageSchema.parse(data.teams),
    campaigns: ownCampaignsSchema.parse(data.campaigns),
  };
}
// Same input → same key, so a retry after a lost response cannot create a second team or invite.
function useRetryKey() {
  const ref = useRef<{ signature: string; key: string } | null>(null);
  return {
    key(signature: string) {
      if (ref.current?.signature !== signature)
        ref.current = { signature, key: crypto.randomUUID() };
      return ref.current.key;
    },
    done() {
      ref.current = null;
    },
  };
}

export function TeamPanel() {
  const [teams, setTeams] = useState<TeamPage | null>(null),
    [own, setOwn] = useState<OwnCampaigns>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, setPending] = useState(false),
    [link, setLink] = useState<{
      teamId: string;
      url: string;
      email: string;
    } | null>(null);
  const createKey = useRetryKey(),
    inviteKey = useRetryKey();
  useEffect(() => {
    let cancelled = false;
    fetchTeams()
      .then((value) => {
        if (cancelled) return;
        setTeams(value.teams);
        setOwn(value.campaigns);
      })
      .catch((e) => {
        if (!cancelled)
          setError(
            e instanceof Error ? e.message : "팀 정보를 불러오지 못했습니다.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, []);
  async function run(work: () => Promise<void>) {
    setPending(true);
    setError("");
    setNotice("");
    try {
      await work();
      const value = await fetchTeams();
      setTeams(value.teams);
      setOwn(value.campaigns);
    } catch (e) {
      setError(e instanceof Error ? e.message : "요청을 처리하지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="panel"
      style={{ marginTop: 32 }}
      aria-busy={pending}
      aria-labelledby="team-heading"
    >
      <h2 id="team-heading">팀</h2>
      <p>
        에이전시·브랜드 담당자를 무료 팀으로 묶습니다. 초대 링크는 입력한
        이메일로 로그인한 계정만 24시간 안에 한 번 사용할 수 있고, 메일은
        자동으로 보내지 않습니다. 내 캠페인을 팀에 공유하면 팀원이 브리프를 함께
        수정할 수 있고, 삭제와 제안·대화는 작성자 계정에 남습니다.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p role="status">{notice}</p>
      {teams === null && !error ? <p>팀 정보를 불러오는 중…</p> : null}
      {teams?.map((team) => (
        <article key={team.id} data-testid="team" style={{ marginTop: 24 }}>
          <h3>
            {team.name}{" "}
            <small className="muted">
              · 내 역할 {TEAM_ROLE_LABEL[team.role]}
            </small>
          </h3>
          <ul
            style={{ display: "grid", gap: 10 }}
            aria-label={`${team.name} 구성원`}
          >
            {team.members.map((m) => (
              <li
                key={m.id}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <span>
                  {m.name}
                  {m.self ? " (나)" : ""} · {TEAM_ROLE_LABEL[m.role]}
                </span>
                {m.self || team.role === "admin" ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      run(async () => {
                        await post({
                          action: "remove",
                          teamId: team.id,
                          memberId: m.id,
                        });
                        setNotice(
                          m.self
                            ? `${team.name} 팀에서 나갔습니다.`
                            : `${m.name} 님을 팀에서 내보냈습니다.`,
                        );
                      })
                    }
                  >
                    {m.self ? "팀 나가기" : "내보내기"}
                  </Button>
                ) : null}
                {team.role === "admin" && !m.self ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      run(async () => {
                        const role = m.role === "admin" ? "member" : "admin";
                        await post({
                          action: "role",
                          teamId: team.id,
                          memberId: m.id,
                          role,
                        });
                        setNotice(
                          `${m.name} 님의 역할을 ${TEAM_ROLE_LABEL[role]}(으)로 바꿨습니다.`,
                        );
                      })
                    }
                  >
                    {m.role === "admin" ? "구성원으로 변경" : "관리자로 지정"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          <h4 style={{ marginTop: 16, fontWeight: 700 }}>팀 캠페인</h4>
          {team.campaigns.length ? (
            <ul
              style={{ display: "grid", gap: 10 }}
              aria-label={`${team.name} 캠페인`}
            >
              {team.campaigns.map((campaign) => (
                <li
                  key={campaign.id}
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <Link
                    href={`/campaigns/${campaign.id}/edit`}
                    style={{ textDecoration: "underline" }}
                  >
                    {campaign.title}
                  </Link>
                  <span className="muted">
                    {STATUS_LABEL[campaign.status]} · {campaign.ownerName}
                    {campaign.mine ? " (나)" : ""}
                  </span>
                  {campaign.mine ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={pending}
                      aria-label={`${campaign.title} 공유 해제`}
                      onClick={() =>
                        run(async () => {
                          await post({
                            action: "link",
                            campaignId: campaign.id,
                            teamId: null,
                          });
                          setNotice(
                            `${campaign.title} 캠페인 공유를 해제했습니다.`,
                          );
                        })
                      }
                    >
                      공유 해제
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">아직 공유된 캠페인이 없습니다.</p>
          )}
          {own.some((campaign) => !campaign.teamId) ? (
            <form
              className="form-stack"
              style={{ marginTop: 12 }}
              aria-label={`${team.name} 캠페인 공유`}
              onSubmit={(event) => {
                event.preventDefault();
                const campaignId = String(
                  new FormData(event.currentTarget).get("campaign"),
                );
                const title =
                  own.find((campaign) => campaign.id === campaignId)?.title ??
                  "";
                void run(async () => {
                  await post({ action: "link", campaignId, teamId: team.id });
                  setNotice(
                    `${title} 캠페인을 ${team.name} 팀에 공유했습니다.`,
                  );
                });
              }}
            >
              <label className="field">
                공유할 내 캠페인
                <select name="campaign" disabled={pending}>
                  {own
                    .filter((campaign) => !campaign.teamId)
                    .map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        {campaign.title}
                      </option>
                    ))}
                </select>
              </label>
              <Button disabled={pending}>팀에 공유</Button>
            </form>
          ) : null}
          {team.role === "admin" ? (
            <>
              <form
                className="form-stack"
                style={{ marginTop: 16 }}
                aria-label={`${team.name} 초대`}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget),
                    email = String(form.get("email") ?? "").trim(),
                    role = String(form.get("role"));
                  void run(async () => {
                    const result = teamInviteSchema.parse(
                      await post({
                        action: "invite",
                        teamId: team.id,
                        email,
                        role,
                        key: inviteKey.key(
                          JSON.stringify([team.id, email.toLowerCase(), role]),
                        ),
                      }),
                    );
                    inviteKey.done();
                    setLink({
                      teamId: team.id,
                      email,
                      url: `${location.origin}/team/join#${result.token}`,
                    });
                    setNotice(
                      "초대 링크를 만들었습니다. 초대할 분에게 직접 전달해주세요.",
                    );
                  });
                }}
              >
                <label className="field">
                  초대할 이메일
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    disabled={pending}
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  역할
                  <select name="role" defaultValue="member" disabled={pending}>
                    <option value="member">구성원</option>
                    <option value="admin">관리자</option>
                  </select>
                </label>
                <Button disabled={pending}>초대 링크 만들기</Button>
              </form>
              {link?.teamId === team.id ? (
                <p>
                  <label className="field">
                    {link.email} 초대 링크 (이 화면을 벗어나면 다시 볼 수
                    없습니다)
                    <input
                      readOnly
                      value={link.url}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </label>
                </p>
              ) : null}
              {team.invites.length ? (
                <ul aria-label={`${team.name} 대기 중인 초대`}>
                  {team.invites.map((i) => (
                    <li
                      key={i.id}
                      style={{
                        display: "flex",
                        gap: 12,
                        alignItems: "center",
                        flexWrap: "wrap",
                      }}
                    >
                      <span>
                        {i.email} · {TEAM_ROLE_LABEL[i.role]} ·{" "}
                        {kst(i.expiresAt)}까지
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        aria-label={`${i.email} 초대 철회`}
                        onClick={() =>
                          run(async () => {
                            await post({
                              action: "revoke",
                              teamId: team.id,
                              inviteId: i.id,
                            });
                            if (link?.email === i.email) setLink(null);
                            setNotice(`${i.email} 초대를 철회했습니다.`);
                          })
                        }
                      >
                        철회
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </article>
      ))}
      {teams && teams.length < 5 ? (
        <form
          className="form-stack"
          style={{ marginTop: 24 }}
          aria-label="새 팀 만들기"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget,
              name = String(new FormData(formElement).get("name") ?? "").trim();
            void run(async () => {
              await post({ action: "create", name, key: createKey.key(name) });
              createKey.done();
              formElement.reset();
              setNotice(`${name} 팀을 만들었습니다.`);
            });
          }}
        >
          <label className="field">
            새 팀 이름
            <input
              name="name"
              required
              minLength={2}
              maxLength={60}
              disabled={pending}
            />
          </label>
          <Button disabled={pending}>팀 만들기</Button>
        </form>
      ) : null}
    </section>
  );
}
