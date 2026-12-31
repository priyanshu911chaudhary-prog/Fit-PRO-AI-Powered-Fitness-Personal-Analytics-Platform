import { Schema } from "mongoose";

export interface ActivityEvent {
  date: string;
  weekStart: string;
  scorePending: boolean;
  attempts: number;
  due: Date;
  lease?: string;
  failed?: boolean;
}

// Embedded so that the activity and pending work share one atomic insert,
// including on standalone MongoDB. No event is created for historical rows.
export const activityEventField = {
  type: new Schema<ActivityEvent>({
    date: { type: String, required: true },
    weekStart: { type: String, required: true },
    scorePending: { type: Boolean, required: true },
    attempts: { type: Number, required: true },
    due: { type: Date, required: true },
    lease: String,
    failed: Boolean,
  }, { _id: false }),
  select: false,
  default: undefined,
};
