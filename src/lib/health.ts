import { pingDb } from "./db";
import { llmEnabled } from "./genie-llm";
import { mapConfigured } from "./map-proof";
import { catalogueCounts } from "./seed";

export type HealthPayload = {
  ok: boolean;
  db: boolean;
  groq: boolean;
  map: boolean;
  restaurants: number;
  dishes: number;
};

export async function getHealthPayload(): Promise<{ payload: HealthPayload; status: number }> {
  const groq = llmEnabled();
  if (!groq) {
    console.warn("GROQ_API_KEY is missing or unusable; Genie will use the deterministic planner.");
  }

  try {
    const db = await pingDb();
    const counts = db ? await catalogueCounts() : { restaurants: 0, dishes: 0 };
    const catalogueOk = counts.restaurants === 120 && counts.dishes === 3000;
    return {
      payload: {
        ok: db && catalogueOk,
        db,
        groq,
        map: mapConfigured(),
        restaurants: counts.restaurants,
        dishes: counts.dishes,
      },
      status: db && catalogueOk ? 200 : 503,
    };
  } catch (error) {
    console.error("Health database check failed:", error instanceof Error ? error.message : "unknown");
    return {
      payload: {
        ok: false,
        db: false,
        groq,
        map: mapConfigured(),
        restaurants: 0,
        dishes: 0,
      },
      status: 503,
    };
  }
}
