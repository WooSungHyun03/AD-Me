import { TeamJoin } from "@/components/team-join";

export const metadata = { title: "팀 초대", robots: { index: false } };
export default function Page() {
  return (
    <section className="wrap" style={{ maxWidth: 560 }}>
      <h1>팀 초대</h1>
      <TeamJoin />
    </section>
  );
}
