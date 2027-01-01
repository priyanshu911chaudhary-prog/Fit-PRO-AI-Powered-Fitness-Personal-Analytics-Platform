"use client";

import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import type { WeeklyProposal, WeeklyState } from "@/lib/weekly-coach";

const endpoint = "/api/coach/weekly";
const labels = { meal:"meals", water:"water", workout:"workouts" };
const tips = {
  routine:"Pair logging with a routine you already have.",
  reminder:"Set a reminder to record what you did.",
  review:"Check your journal each evening for missing entries.",
};

function Progress({goal, finished}: {goal: NonNullable<WeeklyState["current"]>; finished:boolean}) {
  return <div className="space-y-1">
    <h4 className="font-medium">{finished ? "Last week’s goal" : "This week’s goal"} · {labels[goal.focus]}</h4>
    <p>{goal.logged} of {goal.target} logging days · {goal.met ? "Goal reached" : finished ? "Goal missed" : "In progress"}</p>
    <progress className="w-full" aria-label={finished ? "Last week’s logging goal" : "Current logging goal"}
      value={Math.min(goal.logged,goal.target)} max={goal.target} />
    {finished
      ? <p>Before approval, you logged {labels[goal.focus]} on {goal.evidence.previous[goal.focus]} days in the comparison week.
        {goal.met ? " Keep the routine that worked." : " Try a reminder when you usually log."}</p>
      : <Link className="font-medium underline" href={"/"+goal.focus}>Open {goal.focus} journal</Link>}
  </div>;
}

function Proposal({goal}: {goal:WeeklyProposal}) {
  const {focus,target,evidence} = goal;
  const {previous,earlier,adherence} = evidence;
  const change = previous[focus]-earlier[focus];
  const empty = !previous.water && !previous.meal && !previous.workout;
  return <div className="space-y-2">
    <p className="font-semibold">{goal.status === "pending" ? "Proposal · not active" : "Approved for next week"}</p>
    <p>Log {labels[focus]} on {target} {target === 1 ? "day" : "days"} during the week starting <time>{goal.start}</time>.</p>
    <p>{tips[goal.tactic]}</p>
    <div className="space-y-1 text-sm text-muted-foreground">
      <p>{empty ? "No activity logged last week. Start with one entry." :
        "Last week you logged "+labels[focus]+" on "+previous[focus]+" days, "+
        (change ? Math.abs(change)+(change > 0 ? " more" : " fewer")+" than the week before." : "the same as the week before.")}</p>
      <p>{adherence
        ? adherence.matched+" of "+adherence.planned+" plan days matched completed workouts last week."
        : "No comparable full-week workout plan."}</p>
      <p>Journal · {evidence.from} – {evidence.through} · {goal.zone}</p>
      <p>{goal.provider === "gemini" ? "Gemini" : "Local coach"} · {goal.source}</p>
    </div>
  </div>;
}

export function WeeklyCoachCard({userId}: {userId:string}) {
  const review = useQuery({
    queryKey:["weekly-review",userId,"coach"],
    queryFn:async ({signal}) => (await apiClient<WeeklyState>(endpoint,{signal})).data,
    staleTime:0,
    refetchOnWindowFocus:true,
  });
  const next = review.data?.next;
  const action = useMutation({
    mutationFn:async (decision:"suggest"|"approve"|"dismiss") => {
      const suggest = decision === "suggest";
      await apiClient<WeeklyProposal>(endpoint,{
        method:suggest ? "POST" : "PATCH",
        body:JSON.stringify(suggest ? {start:review.data?.forWeek} : {id:next?.id,decision}),
      });
    },
    onSettled:async () => { await review.refetch(); },
  });
  return <section aria-label="Weekly coach" className="space-y-3 rounded-xl border p-4 text-sm">
    <h3 className="text-base font-semibold">Weekly coach</h3>
    {review.isPending && <p role="status">Checking your goals…</p>}
    {review.isError && <div role="alert">Could not load your goals. <Button size="sm" variant="outline"
      onClick={()=>void review.refetch()}>Retry coach</Button></div>}
    {review.data && <>
      {review.data.completed && <Progress goal={review.data.completed} finished />}
      {review.data.current && <Progress goal={review.data.current} finished={false} />}
      {!next && <>
        <p>Compare your last two full weeks and choose a logging goal for next week.</p>
        <Button size="sm" disabled={action.isPending} onClick={()=>action.mutate("suggest")}>Suggest a goal</Button>
      </>}
      {next?.status === "dismissed" && <p>Proposal dismissed. No goal saved for next week.</p>}
      {next && next.status !== "dismissed" && <Proposal goal={next} />}
      {next?.status === "pending" && <>
        <p>This saves only a logging goal. Your plans and journal stay unchanged. Dismissing closes this proposal for the week.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={action.isPending} onClick={()=>action.mutate("approve")}>Approve goal</Button>
          <Button size="sm" variant="outline" disabled={action.isPending} onClick={()=>action.mutate("dismiss")}>Dismiss</Button>
        </div>
      </>}
    </>}
    {action.isPending && <p role="status">Updating your weekly coach…</p>}
    {action.isError && <p role="alert">Could not confirm the update. Check the latest status before trying again.</p>}
  </section>;
}
