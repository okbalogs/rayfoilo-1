"use client";

import { Award as AwardIcon, CalendarCheck, Check, Flame, Lock, Share2, Sparkles, Target, Trophy, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { PageHead } from "@/components/app/Shell";
import { StatTile } from "@/components/app/bits";
import { Bar, Button, Card, chipCls, cn } from "@/components/ui";
import {
  activeDays,
  badges,
  CHALLENGES,
  challengeProgress,
  currentStreak,
  journeyProgress,
  longestStreak,
  monthAwards,
  monthKey,
  monthStats,
  pillars,
  recordedMonths,
  type Badge,
} from "@/lib/achievements";
import { money } from "@/lib/currency";
import type { PlanTier } from "@/lib/plans";
import { disciplineScore } from "@/lib/score";
import { useStore } from "@/lib/store";

const RANK: Record<PlanTier, number> = { Junior: 0, Senior: 1, Manager: 2, Partner: 3 };
const TABS = ["Journey", "Milestones", "Vault", "Wrapped", "Challenges"] as const;
type Tab = (typeof TABS)[number];

/** Today's start (local), read only in the browser: 0 while the page is pre-built. Stable within a day. */
const noSubscribe = () => () => {};
const today = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime();
const useToday = () => useSyncExternalStore(noSubscribe, today, () => 0);

const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-NG", { month: "long", year: "numeric" });

async function shareText(title: string, text: string, notify: (t: string) => void) {
  const url = typeof window !== "undefined" ? window.location.origin : "";
  if (navigator.share) await navigator.share({ title, text, url }).catch(() => {});
  else {
    await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {});
    notify("Copied. Paste it anywhere to share.");
  }
}

function Locked({ tier, what }: { tier: PlanTier; what: string }) {
  return (
    <Card className="max-w-2xl">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-subtle">
          <Lock size={18} />
        </span>
        <div>
          <h2 className="font-semibold">{what} comes with {tier}</h2>
          <p className="mt-1 text-sm text-fg-2">
            Your progress is already being worked out from your records, so nothing is lost: it shows here as soon as you&apos;re on {tier} or higher. Plans unlock the feature; only your habits earn the achievements.
          </p>
          <Link href="/app/settings" className="mt-3 inline-block text-sm font-semibold underline underline-offset-2">
            See plans
          </Link>
        </div>
      </div>
    </Card>
  );
}

/** A trophy to share: says what was achieved, never amounts. */
function TrophyCard({ name, line, earned, onShare }: { name: string; line: string; earned: boolean; onShare?: () => void }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[20px] p-4 text-white", earned ? "" : "opacity-60 grayscale")} style={{ background: "linear-gradient(135deg,#041814 0%,#0e3b32 60%,#175145 100%)" }}>
      <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-[#00E599] opacity-25 blur-2xl" aria-hidden />
      <div className="relative flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 ring-2 ring-[#FFD23F]">
          {earned ? <Trophy size={18} className="text-[#FFD23F]" /> : <Lock size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-tight">{name}</div>
          <div className="mt-0.5 text-sm text-white/70">{line}</div>
        </div>
        {earned && onShare && (
          <button onClick={onShare} className="rounded-full bg-white/10 p-2 hover:bg-white/20" aria-label={`Share ${name}`}>
            <Share2 size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

function BadgeRow({ b }: { b: Badge }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", b.earned ? "bg-mint" : "bg-subtle text-fg-3")}>{b.earned ? <Check size={16} /> : <Target size={16} />}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-semibold">{b.name}</span>
          <span className="shrink-0 text-xs text-fg-3">{b.detail}</span>
        </div>
        <div className="text-sm text-fg-2">{b.desc}</div>
        {!b.earned && <Bar value={b.progress} max={1} className="mt-2" />}
      </div>
    </div>
  );
}

export default function Achievements() {
  const { state, account: acc, actions } = useStore();
  const [tab, setTab] = useState<Tab>("Journey");
  const rank = RANK[state.plan];
  const notify = (t: string) => actions.notify(t, "success");
  const now = useToday();

  const data = useMemo(() => {
    if (!acc || !now) return null;
    const days = activeDays(acc);
    return { days, streak: currentStreak(days, now), best: longestStreak(days), badges: badges(acc, now), journey: journeyProgress(acc, now), challenge: challengeProgress(acc, now), months: recordedMonths(acc), score: disciplineScore(acc), pillars: pillars(acc) };
  }, [acc, now]);
  const [month, setMonth] = useState("");

  if (!acc || !data) return null;
  const earned = data.badges.filter((b) => b.earned);
  const wrapMonths = data.months.length ? data.months : [monthKey(now)];
  const wrapMonth = wrapMonths.includes(month) ? month : wrapMonths[0]!;
  const ms = monthStats(acc, wrapMonth);
  const awards = monthAwards(acc, wrapMonth);
  const fmt = (n: number) => money(n, acc.currency, { compact: n >= 10_000_000 });
  const tips = [...data.pillars].sort((a, b) => a.value / a.max - b.value / b.max).filter((p) => p.value < p.max).slice(0, 3);

  return (
    <div>
      <PageHead kicker={`${acc.name} · from your records`} title="Achievements">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={chipCls(tab === t)}>
            {t}
          </button>
        ))}
      </PageHead>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <StatTile tone="ink" label="Current streak" value={`${data.streak} day${data.streak === 1 ? "" : "s"}`} sub={`Best ${data.best}`} />
        <StatTile label="Milestones" value={`${earned.length}/${data.badges.length}`} sub="Earned by habits" />
        <StatTile label="Active days" value={String(data.days.size)} sub="Days you managed money" />
        <StatTile label="Discipline Score" value={`${data.score}/100`} sub="Behaviour, not wealth" />
      </div>
      <p className="mt-3 text-sm text-fg-3">
        Everything here comes from what you&apos;ve recorded in RAYFOLIO: income, spending logged to a wallet, funding, moves and goal contributions. Nothing is earned by paying, and no amount of money is needed. Days count from when this feature arrived; older records have no date.
      </p>

      {tab === "Journey" && (
        <div className="mt-6">
          {!data.journey ? (
            <Card className="max-w-2xl">
              <div className="flex items-center gap-2">
                <CalendarCheck size={18} />
                <h2 className="font-semibold">30-Day Money Discipline Journey</h2>
              </div>
              <p className="mt-2 text-sm text-fg-2">One small money habit a day for 30 days. A day counts when you record or plan money on it. Finish with 21 active days to graduate.</p>
              <Button variant="dark" className="mt-4" onClick={actions.startJourney}>
                Start my journey
              </Button>
            </Card>
          ) : (
            <>
              <Card className="max-w-3xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-fg-3">30-Day Money Discipline Journey</div>
                    <div className="heading text-2xl">
                      {data.journey.done} of 30 days{data.journey.graduated ? " · Graduated" : ""}
                    </div>
                  </div>
                  {data.journey.finished && (
                    <Button variant="outline" onClick={actions.startJourney}>
                      Start again
                    </Button>
                  )}
                </div>
                <Bar value={data.journey.done} max={30} className="mt-3" />
                {data.journey.today && (
                  <div className={cn("mt-4 rounded-2xl p-4", data.journey.today.state === "done" ? "bg-mint/40" : "bg-subtle")}>
                    <div className="text-sm font-semibold">
                      Day {data.journey.today.day}: {data.journey.today.title} {data.journey.today.state === "done" && "· done"}
                    </div>
                    <div className="mt-0.5 text-sm text-fg-2">{data.journey.today.task}</div>
                  </div>
                )}
                {data.journey.finished && <p className="mt-4 text-sm text-fg-2">{data.journey.graduated ? "You graduated. Keep the streak going." : "The 30 days are over. You need 21 active days to graduate; start again whenever you're ready."}</p>}
              </Card>
              <div className="mt-4 grid max-w-3xl grid-cols-5 gap-2 sm:grid-cols-10">
                {data.journey.days.map((d) => (
                  <div
                    key={d.day}
                    title={`Day ${d.day}: ${d.title} — ${d.task}`}
                    className={cn(
                      "grid aspect-square place-items-center rounded-xl text-sm font-semibold",
                      d.state === "done" && "bg-mint",
                      d.state === "missed" && "bg-subtle text-fg-3",
                      d.state === "today" && "ring-2 ring-ink-800",
                      d.state === "upcoming" && "border border-ink-800/10 text-fg-3",
                    )}
                  >
                    {d.state === "done" ? <Check size={15} /> : d.state === "missed" ? <X size={14} /> : d.day}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {tab === "Milestones" && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_340px]">
          <Card>
            <h2 className="font-semibold">Savings, consistency and discipline milestones</h2>
            <div className="mt-2 divide-y divide-ink-800/10">
              {data.badges.map((b) => (
                <BadgeRow key={b.key} b={b} />
              ))}
            </div>
          </Card>
          <Card className="h-fit">
            <div className="flex items-center gap-2">
              <Sparkles size={17} />
              <h2 className="font-semibold">Raise your score</h2>
            </div>
            {tips.length ? (
              <ul className="mt-3 space-y-3 text-sm">
                {tips.map((p) => (
                  <li key={p.key}>
                    <div className="flex justify-between font-semibold">
                      <span>{p.label}</span>
                      <span className="tabular text-fg-3">
                        {p.value}/{p.max}
                      </span>
                    </div>
                    <div className="text-fg-2">{p.hint}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-fg-2">Every pillar is full. Keep it that way.</p>
            )}
          </Card>
        </div>
      )}

      {tab === "Vault" &&
        (rank < 1 ? (
          <div className="mt-6">
            <Locked tier="Senior" what="The Achievement Vault" />
          </div>
        ) : (
          <div className="mt-6">
            <h2 className="font-semibold">Digital trophies</h2>
            <p className="mt-1 text-sm text-fg-2">Every milestone you&apos;ve earned. Share one: the card says what you did, never how much money.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.badges.map((b) => (
                <TrophyCard key={b.key} name={b.name} line={b.earned ? b.desc : b.detail} earned={b.earned} onShare={() => shareText("RAYFOLIO achievement", `I earned "${b.name}" on RAYFOLIO: ${b.desc} Give Your Money A Job.`, notify)} />
              ))}
            </div>
            <h2 className="mt-8 font-semibold">Monthly awards</h2>
            <p className="mt-1 text-sm text-fg-2">Earned against your own record each month.</p>
            <div className="mt-4 space-y-4">
              {data.months.length === 0 && <p className="text-sm text-fg-3">No dated records yet. Awards appear once you record money this month.</p>}
              {data.months.slice(0, 6).map((m) => {
                const won = monthAwards(acc, m).filter((a) => a.earned);
                return (
                  <div key={m}>
                    <div className="text-sm font-semibold text-fg-3">{monthName(m)}</div>
                    {won.length ? (
                      <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {won.map((a) => (
                          <TrophyCard key={a.key} name={a.name} line={a.why} earned onShare={() => shareText("RAYFOLIO award", `I won "${a.name}" for ${monthName(m)} on RAYFOLIO. Give Your Money A Job.`, notify)} />
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-fg-2">No awards this month.</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

      {tab === "Wrapped" && (
        <div className="mt-6 max-w-3xl">
          <div className="flex flex-wrap gap-2">
            {wrapMonths.slice(0, 12).map((m) => (
              <button key={m} onClick={() => setMonth(m)} className={chipCls(m === wrapMonth)}>
                {monthName(m)}
              </button>
            ))}
          </div>
          <div className="mt-4 overflow-hidden rounded-[24px] p-6 text-white" style={{ background: "linear-gradient(135deg,#041814 0%,#0e3b32 55%,#1f6278 100%)" }}>
            <div className="text-sm uppercase tracking-[0.14em] text-white/60">Monthly Money Wrapped</div>
            <div className="heading mt-1 text-3xl">{monthName(wrapMonth)}</div>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {[
                ["Income recorded", fmt(ms.income)],
                ["Spending recorded", fmt(ms.spending)],
                ["Saved to goals", fmt(ms.saved)],
                ["Active days", String(ms.activeDays)],
                ["Longest streak", `${ms.longestStreak} day${ms.longestStreak === 1 ? "" : "s"}`],
                ["Overspends", String(ms.overspends)],
              ].map(([l, v]) => (
                <div key={l}>
                  <div className="text-xs uppercase tracking-[0.12em] text-white/55">{l}</div>
                  <div className="mt-1 text-xl font-semibold tabular">{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-6 space-y-1 text-sm text-white/80">
              {ms.topWallet && (
                <p>
                  Most spending went through <span className="font-semibold text-white">{ms.topWallet.name}</span> ({fmt(ms.topWallet.amount)}).
                </p>
              )}
              <p>
                {ms.logged} of {ms.expenses} expense{ms.expenses === 1 ? "" : "s"} logged to a wallet, {ms.moves} conscious move{ms.moves === 1 ? "" : "s"}.
              </p>
              {ms.income > 0 && <p>{Math.round((ms.saved / ms.income) * 100)}% of recorded income went to goals.</p>}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {awards.filter((a) => a.earned).map((a) => (
                <span key={a.key} className="inline-flex items-center gap-1 rounded-full bg-[#FFD23F] px-3 py-1 text-xs font-bold text-[#041814]">
                  <AwardIcon size={13} /> {a.name}
                </span>
              ))}
            </div>
          </div>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              const won = awards.filter((a) => a.earned).map((a) => a.name);
              void shareText("My RAYFOLIO month", `My ${monthName(wrapMonth)} on RAYFOLIO: ${ms.activeDays} active days, a ${ms.longestStreak}-day streak${won.length ? `, and ${won.join(", ")}` : ""}. Give Your Money A Job.`, notify);
            }}
          >
            <Share2 size={15} /> Share my month
          </Button>
          <p className="mt-2 text-sm text-fg-3">Sharing leaves out every amount.</p>
          <Card className="mt-6">
            <h2 className="font-semibold">This month&apos;s awards</h2>
            <div className="mt-2 divide-y divide-ink-800/10">
              {awards.map((a) => (
                <div key={a.key} className="flex items-start gap-3 py-3">
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", a.earned ? "bg-[#FFD23F]" : "bg-subtle text-fg-3")}>{a.earned ? <Trophy size={16} /> : <Target size={16} />}</span>
                  <div>
                    <div className="font-semibold">{a.name}</div>
                    <div className="text-sm text-fg-2">{a.earned ? a.why : `${a.how} ${a.why}`}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "Challenges" && (
        <div className="mt-6 max-w-3xl space-y-4">
          {rank < 2 ? (
            <Locked tier="Manager" what="The Financial Mastermind Challenge" />
          ) : data.challenge ? (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm text-fg-3">
                    <Flame size={15} /> Day {data.challenge.elapsed} of {data.challenge.days}
                  </div>
                  <h2 className="heading mt-1 text-2xl">{data.challenge.name}</h2>
                </div>
                <Button variant="outline" onClick={() => actions.setChallenge(null)}>
                  Leave challenge
                </Button>
              </div>
              <div className="mt-4 space-y-4">
                {data.challenge.goals.map((g) => (
                  <div key={g.label}>
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold">{g.label}</span>
                      <span className="tabular text-fg-3">
                        {g.value}
                        {g.unit === "%" ? "%" : ""} / {g.target}
                        {g.unit === "%" ? "%" : g.unit ? ` ${g.unit}` : ""}
                      </span>
                    </div>
                    <Bar value={g.value} max={g.target} className="mt-1.5" />
                  </div>
                ))}
                <p className={cn("text-sm", data.challenge.overspends > data.challenge.overspendLimit ? "font-semibold text-coral" : "text-fg-2")}>
                  Overspends: {data.challenge.overspends} (allowed {data.challenge.overspendLimit})
                </p>
              </div>
              {data.challenge.ended && <p className="mt-4 font-semibold">{data.challenge.met ? "Challenge complete. Well done." : "The challenge has ended without every target met. Start again when you're ready."}</p>}
            </Card>
          ) : (
            (["mastermind", "legacy"] as const)
              .filter((k) => k === "mastermind" || rank >= 3)
              .map((k) => (
                <Card key={k}>
                  <div className="text-sm text-fg-3">
                    {CHALLENGES[k].tier} · {CHALLENGES[k].days} days
                  </div>
                  <h2 className="heading mt-1 text-2xl">{CHALLENGES[k].name}</h2>
                  <p className="mt-2 text-sm text-fg-2">{CHALLENGES[k].blurb}</p>
                  <Button variant="dark" className="mt-4" onClick={() => actions.setChallenge(k)}>
                    Join the challenge
                  </Button>
                </Card>
              ))
          )}
          {rank >= 2 && rank < 3 && <Locked tier="Partner" what="The Legacy Circle Challenge" />}
          {rank >= 3 && (
            <Card tone="mint">
              <h2 className="font-semibold">Private leaderboards</h2>
              <p className="mt-1 text-sm text-fg-2">Comparing progress with the people you invite needs family and group sharing, which isn&apos;t in RAYFOLIO yet. Your challenge progress is kept so it can count when it arrives.</p>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
