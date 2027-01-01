import { Bmi } from "@/models/bmi";
import type { IProfile } from "@/models/profile";
import { calculateBMI } from "@/lib/fitness-calc";

// Both first-read paths use the same unique key in the BMI collection.
// A normal measurement keeps its independently generated ID.
export async function ensureBmiBaseline(profile: IProfile) {
  const { user, weight, height } = profile;
  const filter = { _id: profile._id, user };
  const now = new Date();
  try {
    return await Bmi.findOneAndUpdate(
      filter,
      {
        $setOnInsert: {
          weight,
          height,
          ...calculateBMI(weight, height),
          date: profile.createdAt || now,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true, timestamps: false },
    ).orFail();
  } catch (error) {
    // A concurrent insert can win after the upsert's initial lookup.
    if (error instanceof Error && "code" in error && error.code === 11000) {
      const winner = await Bmi.findOne(filter);
      if (winner) return winner;
    }
    throw error;
  }
}
