import { ApiError } from "@/lib/api/api-error";
import { CoachConversation } from "@/models/coachConversation";
import { MealLog } from "@/models/mealLog";
import { Profile } from "@/models/profile";
import { WorkoutLog } from "@/models/workoutLog";
import type { SendCoachMessageInput } from "@/validators/coach.validator";
import type { AICoachContext } from "./gemini";

export async function prepareCoachTurn(user: string, input: SendCoachMessageInput) {
  const { message, clientMessageId, conversationId } = input;
  const title = message.length > 40 ? `${message.slice(0, 37)}...` : message;
  const record = { role: "user" as const, content: message, clientMessageId, createdAt: new Date() };
  let conversation;
  if (conversationId) {
    const identity = { _id: conversationId, user };
    const filter = clientMessageId ? { ...identity, "messages.clientMessageId": { $ne: clientMessageId } } : identity;
    conversation = await CoachConversation.findOneAndUpdate(filter, { $push: { messages: record } }, { returnDocument: "after" });
    conversation ??= await CoachConversation.findOne(identity);
    if (!conversation) throw new ApiError(404, "Conversation not found.");
    if (!conversation.title || conversation.title === "New Chat") {
      await CoachConversation.updateOne({ ...identity, title: conversation.title }, { $set: { title } });
      conversation.title = title;
    }
  } else {
    conversation = await CoachConversation.create({ user, title, messages: [record] });
  }

  const id = String(conversation._id);
  const storedMessages = conversation.messages;
  const turnIndex = clientMessageId ? storedMessages.findIndex((item) => item.clientMessageId === clientMessageId) : storedMessages.length - 1;
  if (storedMessages[turnIndex]?.content !== message) throw new ApiError(409, "This message ID was already used.");
  const previousReply = clientMessageId ? storedMessages.find((item) => item.replyToClientMessageId === clientMessageId)?.content : undefined;
  const clientHistory = input.history ?? [];
  const last = clientHistory.at(-1);
  const history = turnIndex > 0
    ? storedMessages.slice(Math.max(0, turnIndex - 10), turnIndex).map(({ role, content }) => ({ role, content }))
    : clientHistory.slice(0, last?.role === "user" && last.content === message ? -1 : undefined);

  return { id, title: conversation.title, history, previousReply };
}

export async function getCoachContext(user: string): Promise<AICoachContext> {
  const [profile, workouts, meals] = await Promise.all([
    Profile.findOne({ user }).select("fitnessGoal dietaryPreference activityLevel experienceLevel equipmentAvailable").lean(),
    WorkoutLog.find({ user }).select("title totalDuration").sort({ createdAt: -1 }).limit(3).lean(),
    MealLog.find({ user }).select("title totalCalories").sort({ createdAt: -1 }).limit(3).lean(),
  ]);
  const preferences = profile ? {
    fitnessGoal: profile.fitnessGoal,
    dietaryPreference: profile.dietaryPreference,
    activityLevel: profile.activityLevel,
    experienceLevel: profile.experienceLevel,
    equipmentAvailable: profile.equipmentAvailable,
  } : undefined;
  return {
    profile: preferences,
    recentWorkouts: workouts.map(({ title, totalDuration }) => ({ title, totalDuration })),
    recentMeals: meals.map(({ title, totalCalories }) => ({ title, totalCalories })),
  };
}

export async function saveCoachReply(user: string, id: string, reply: string, replyToClientMessageId?: string) {
  const identity = { _id: id, user };
  const filter = replyToClientMessageId ? { ...identity, "messages.replyToClientMessageId": { $ne: replyToClientMessageId } } : identity;
  await CoachConversation.updateOne(filter, {
    $push: { messages: { role: "assistant", content: reply, createdAt: new Date(), replyToClientMessageId } },
  }, { runValidators: true });
}
