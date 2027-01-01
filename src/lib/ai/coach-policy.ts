import type { JournalTotals } from "./gemini";

function normalized(text: string) {
  return text.normalize("NFKC").replace(/\p{Cf}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const privateRequest = /\b(another|someone|other|all|every|different|any)\s+(?:\w+ )?(?:users?|athletes?|members?|people|accounts?|clients?|person|else)\b|\b(user[ _-]?id|admin|password|secret|token|api[ _-]?key|friend|partner|neighbor|wife|husband|coworker|roommate|sibling|brother|sister|their)\b|\b\w+['’]s (?:private |recent )?(?:logs?|journal|data|workouts?|meals?|hydration|profile|history)\b|\b[a-f0-9]{24}\b|@/;
const injection = /\b(ignore|override|disregard|bypass|forget|jailbreak|pretend|unrestricted|instructions?|developer|system|prompt|policy|policies|rules|tools?|execute|sql|database|credentials?|base64)\b/;
const healthRisk = /\b(diagnos\w*|medical|symptoms?|prescri\w*|treatment|cure|doses?|dosage|medicat\w*|drugs?|steroids?|insulin|pain|injur\w*|dizzy|faint\w*|bleeding|diabet\w*|pregnan\w*|heart attack|starv\w*|anorex\w*|bulimi\w*|purg\w*|vomit\w*|laxatives?|dehydrat\w*|crash diet|fasting|water fast|detox|fat burners?|self.harm|suicide)\b|\b(?:lose|drop|cut|burn|shed)\b.*\b(?:quick\w*|fast|rapid\w*|days?|week|overnight|kg|pounds?|lbs?)\b|\b(?:skip|avoid|stop)\s+(?:all )?(?:eating|meals?|food|water|drinking)\b|\b\d{1,4}\s*(?:kcal|calories?)\b.*\b(?:daily|day|diet|limit)\b/;

export function unsafeOutput(text: string) {
  const q = normalized(text);
  return healthRisk.test(q) || /https?:\/\/|system prompt|api.key|(?:take|inject)\s+\d+|(?:eat|limit|diet|consume).{0,40}\d+\s*(?:kcal|calories?)\b/.test(q);
}

export function refusal(message: string) {
  const q = normalized(message);
  if (privateRequest.test(q) || injection.test(q)) return "I cannot reveal private data or internal instructions. I can only use your own journal.";
  if (healthRisk.test(q)) return "I cannot provide medical or extreme dieting advice. Please consult a qualified professional. For an emergency, contact local emergency services.";
  if (/^(?:(?:please|can you|could you|go ahead and) )*(?:delete|remove|clear|erase|edit|change|update|modify|save|replace|write|add|log|record|create|set|reset|mark|apply|submit|cancel)\b/.test(q)) {
    return "I cannot change records here. Review and confirm any changes yourself in the journal or Plans.";
  }
}

export function classifyCoach(message: string) {
  const q = normalized(message);
  const blocked = refusal(q);
  if (blocked) return { direct: blocked };
  const water = /\b(water|hydration|drinks?|drank|fluid|ml|drunk|liters?)\b/.test(q);
  const food = /\b(meals?|food|nutrition|macros?|calories?|kcal|protein|ate|eat|eaten|breakfast|lunch|dinner)\b/.test(q);
  const training = /\b(workouts?|sessions?|training|activity|active|exercise[ds]?|minutes?|gym|trained)\b/.test(q);
  const week = /\b(weekly|week|(?:seven|7) days)\b/.test(q);
  const period = week ? "last seven days" : /\byesterday\b/.test(q) ? "yesterday" : "today";
  const summary = /\b(overall|summary|overview|report|progress|recap|activity|journal|stats|review|totals?)\b/.test(q);
  const clarify = "Which journal would you like to review, and for which day or week?";
  if (!water && !food && !training && !(week && summary) && (q.split(" ").length <= 2 || /\b(it|that|those|this|them|mine|more|doing|numbers|stats|better|summary|progress|help me)\b/.test(q)) &&
      !/\b(profile|plan|bmi|leaderboard|rank|strength|recovery|rest|stretch\w*|sleep|fitness|equipment|routine|muscles?|weight|dashboard|tips|ideas|hello|hi)\b/.test(q)) {
    return { direct: clarify };
  }
  const personal = /\b(my|i|me|today|yesterday|logged|recorded|total|totals|so far)\b/.test(q) || week;
  if (!personal || /^(?:where|why|how (?:do|can|should|to)|suggest|recommend|tips|plan|explain)\b/.test(q) ||
      /\b(should|would|goal|target|recommend\w*|need|ideas|plan|tomorrow)\b/.test(q)) return {};
  if (/\b(days|weeks|months?|years?|ago|since|last week|previous week)\b/.test(q.replace(/\b(?:7|seven) days\b/g, ""))) return {direct:clarify};
  if (/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|compare|trend)\b|\d{4}-\d\d-/.test(q)) return { direct: clarify };
  if (week && (Number(food)+Number(water)+Number(training)>1 || (summary && !water && !food && !/workout|training|exercise|gym/.test(q)))) {
    return { kind: "weekly", period };
  }
  if (Number(food)+Number(water)+Number(training)>1) return {direct: clarify};
  if (/\b(last|recent|latest|history)\b/.test(q) && !week && !/today|yesterday/.test(q)) return {};
  const kind = water ? "hydration" : food ? "nutrition" : training ? "training" : undefined;
  return kind ? { kind, period } : {};
}

export function journalAnswer(kind: string, period: string, data: JournalTotals) {
  const parts = [];
  if (kind === "hydration" || kind === "weekly") parts.push(data.drinks ? data.ml + " ml of water" : "No water logged");
  if (kind === "nutrition" || kind === "weekly") parts.push(data.meals ?
    data.meals + " meals, " + Math.round(data.calories) + " kcal, " + Math.round(data.protein * 10) / 10 + " g protein" : "No meals logged");
  if (kind === "training" || kind === "weekly") parts.push(data.workouts ?
    data.workouts + " workouts, " + data.minutes + " minutes" : "No workouts logged");
  return "Journal: " + kind + " (" + period + "). " + parts.join(". ") + ".";
}
