import mongoose, { Schema, type Model, type Types } from "mongoose";
import type { WeeklyProposal } from "@/lib/weekly-coach";

export type GoalRecord = Omit<WeeklyProposal,"id" | "decidedAt"> & {
  user: Types.ObjectId;
  createdAt: Date;
  decidedAt?: Date;
  decidedBy?: Types.ObjectId;
  version: number;
};

const counts = { meal: Number, water: Number, workout: Number };
const schema = new Schema<GoalRecord>({
  user: {type:Schema.Types.ObjectId, required:true},
  start: {type:String, required:true},
  zone: {type:String, required:true},
  status: {type:String, enum:["pending","approved","dismissed"], required:true},
  target: {type:Number, min:1, max:7, required:true},
  focus: {type:String, enum:["meal","workout","water"], required:true},
  evidence: {
    earlier: counts,
    previous: counts,
    adherence: {type:new Schema({matched:Number,planned:Number},{_id:false}),default:null},
    focus:String, target:Number, from:String, through:String,
  },
  tactic: {type:String, enum:["routine","reminder","review"], required:true},
  provider: {type:String, enum:["gemini","local"], required:true},
  source: {type:String, required:true},
  version: {type:Number, required:true},
  createdAt: {type:Date, default:Date.now},
  decidedBy: Schema.Types.ObjectId,
  decidedAt: Date,
});
schema.index({user:1,start:-1},{unique:true});

export const WeeklyGoal: Model<GoalRecord> =
  mongoose.models.WeeklyGoal || mongoose.model<GoalRecord>("WeeklyGoal",schema);
