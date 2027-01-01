import { tool } from "@langchain/core/tools";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";
import { WorkoutPlan } from "@/models/workoutPlan";
import { env } from "@/lib/env";
import { getDayBoundsInTimezone } from "@/lib/timezone";
import { readHistory } from "@/lib/weekly-journal";
import { analyzeWeeks, tacticSchema, weekDates, type Evidence, type WeeklyProposal } from "@/lib/weekly-coach";
import { getGenAIClient } from "./client";
import { retrieveKnowledge } from "./retrieval";

type Choice = Pick<WeeklyProposal,"tactic" | "provider">;

export async function chooseTactic(evidence: Evidence, reference: string, signal: AbortSignal): Promise<Choice> {
  signal.throwIfAborted();
  const local: Choice = {
    tactic: evidence.previous[evidence.focus] < evidence.earlier[evidence.focus] ? "reminder" : "routine",
    provider:"local",
  };
  if (!env.GEMINI_API_KEY || (process.env.NODE_ENV !== "production" && process.env.AI_PROVIDER_MOCK === "true")) {
    return local;
  }
  try {
    const response = await getGenAIClient().models.generateContent({
      model:env.GEMINI_MODEL,
      contents:JSON.stringify({evidence,reference}),
      config:{
        abortSignal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),
        systemInstruction:"Choose one logging aid for the focus. Select routine to pair logging with a habit, reminder for declining coverage or review for an end-of-day journal check. Never prescribe food, fluids or exercise.",
        responseMimeType:"application/json",
        responseJsonSchema:z.toJSONSchema(tacticSchema,{target:"draft-7"}),
        maxOutputTokens:256,
      },
    });
    signal.throwIfAborted();
    if (response.candidates?.[0]?.finishReason !== "STOP") return local;
    return {...tacticSchema.parse(JSON.parse(response.text ?? "")), provider:"gemini"};
  } catch {
    signal.throwIfAborted();
    return local;
  }
}

const State = Annotation.Root({
  observe: Annotation<() => Promise<Evidence>>(),
  signal: Annotation<AbortSignal>(),
  evidence: Annotation<Evidence>(),
  source: Annotation<string>(),
  reference: Annotation<string>(),
  choice: Annotation<Choice>(),
});

const workflow = new StateGraph(State)
  .addNode("load_evidence", async state => ({evidence:await state.observe()}))
  .addNode("retrieve", async ({evidence,signal}) => {
    const queries = {meal:"meal logging portions",water:"water hydration",workout:"workout logging equipment"};
    const refs = await retrieveKnowledge(queries[evidence.focus],signal);
    const key = evidence.focus === "water" ? "hydration-log" : evidence.focus+"-log";
    const ref = refs.find(item => item.key === key);
    if (!ref) throw new Error("Missing weekly reference");
    return {source:ref.source+" ("+ref.version+")",reference:ref.text};
  })
  .addNode("suggest", async state => ({
    choice: await chooseTactic(state.evidence,state.reference,state.signal),
  }))
  .addEdge(START,"load_evidence")
  .addEdge("load_evidence","retrieve")
  .addEdge("retrieve","suggest")
  .addEdge("suggest",END)
  .compile();

export async function proposeWeek(user: string, zone: string, today: string, signal: AbortSignal) {
  const {earlier, previous} = weekDates(today);
  // Capture the authenticated identity here. The tool has no caller-supplied parameters.
  const journal = tool(async () => {
    const [days,plan] = await Promise.all([
      readHistory(user,zone,[...earlier,...previous]),
      WorkoutPlan.findOne({user,isActive:true}).select("schedule.exercises.exerciseId createdAt").lean(),
    ]);
    const eligible = plan && plan.createdAt <= getDayBoundsInTimezone(zone,previous[0]).startOfDay;
    const schedule = eligible ? plan.schedule.map(day =>
      day.exercises.map(exercise => exercise.exerciseId?.toString() ?? "")) : [];
    return analyzeWeeks(days,schedule);
  },{name:"weekly_evidence",description:"Compare the signed-in owner's completed weeks.",schema:z.strictObject({})});
  const result = await workflow.invoke({observe:() => journal.invoke({}),signal},{signal});
  signal.throwIfAborted();
  const {evidence,source,choice} = result;
  return {evidence,source,...choice,focus:evidence.focus,target:evidence.target};
}
