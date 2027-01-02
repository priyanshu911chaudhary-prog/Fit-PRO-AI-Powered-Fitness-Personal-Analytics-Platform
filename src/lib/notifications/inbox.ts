import { NotificationPreferences } from "@/models/notificationPreferences";

// Legacy records without a visibility flag remain available to their owner.
export async function inboxFilter(user: string) {
  const muted = await NotificationPreferences.exists({ user, "channels.inApp": false });
  const now = new Date();
  return {
    user,
    inboxVisible: { $ne: false },
    dismissedAt: null,
    $and: [
      { $or: [{ snoozedUntil: null }, { snoozedUntil: { $lte: now } }] },
      { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
    ],
    ...(muted ? { _id: { $in: [] } } : {}),
  };
}
