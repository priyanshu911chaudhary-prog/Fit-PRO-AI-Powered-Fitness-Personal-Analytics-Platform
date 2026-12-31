import { activityEventField, type ActivityEvent } from "./activityEvent";
import mongoose, { Document, Model, Schema } from "mongoose";

export interface IWaterLog extends Document {
  activityEvent?: ActivityEvent;
  user: mongoose.Types.ObjectId;
  amountMl: number;
  date: Date;
  createdAt: Date;
  updatedAt: Date;
}

const waterLogSchema = new Schema<IWaterLog>(
  {
    activityEvent: activityEventField,
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    amountMl: {
      type: Number,
      required: true,
      min: 1,
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

waterLogSchema.index({ "activityEvent.due": 1 }, { sparse: true });
waterLogSchema.index({ user: 1, date: -1 });

export const WaterLog: Model<IWaterLog> =
  mongoose.models.WaterLog || mongoose.model<IWaterLog>("WaterLog", waterLogSchema);

export default WaterLog;
