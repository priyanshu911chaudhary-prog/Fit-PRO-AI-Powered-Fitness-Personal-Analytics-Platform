// Validate the runtime configuration before applying any catalog changes.
import "../src/lib/env";
import mongoose from "mongoose";
import { invalidateCatalogCache } from "../src/lib/cache/redis-cache";
import { catalogExercises } from "../src/lib/catalog/exercise-catalog-data";
import { catalogFoods } from "../src/lib/catalog/food-catalog-data";
import { Exercise } from "../src/models/exercise";
import { FoodItem } from "../src/models/foodItem";

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error("MONGODB_URI is required to bootstrap the catalogs");

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await Promise.all([Exercise.createIndexes(), FoodItem.createIndexes()]);

    const exercises = await Exercise.bulkWrite(catalogExercises.map(({ name, ...item }) => ({
      updateOne: {
        filter: { name },
        update: { $setOnInsert: { ...item, createdAt: new Date(), updatedAt: new Date() } },
        upsert: true,
        timestamps: false,
      },
    })), { ordered: false });

    const foods = await FoodItem.bulkWrite(catalogFoods.map(({ name, ...item }) => ({
      updateOne: {
        filter: { name },
        update: { $setOnInsert: { ...item, createdAt: new Date(), updatedAt: new Date() } },
        upsert: true,
        timestamps: false,
      },
    })), { ordered: false });

    await Promise.all([invalidateCatalogCache("exercises"), invalidateCatalogCache("foods")]);
    console.info(`Catalogs ready. Added ${exercises.upsertedCount} exercises and ${foods.upsertedCount} foods.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().then(() => process.exit(0)).catch((error: unknown) => {
  const failure = error as { name?: string; code?: unknown };
  console.error("Catalog bootstrap failed", { name: failure.name, code: failure.code });
  process.exit(1);
});
