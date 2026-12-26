import { connection } from "next/server";
import { pingDb } from "@/lib/db";
import { llmEnabled } from "@/lib/genie-llm";
import { mapConfigured } from "@/lib/map-proof";
import { catalogueCounts } from "@/lib/seed";
import { handleRoute, json } from "@/lib/http";

export async function GET(request: Request) {
  return handleRoute(request, async () => {
    await connection();
    const groq = llmEnabled();
    if (!groq) {
      console.warn("GROQ_API_KEY is missing or unusable; Genie will use the deterministic planner.");
    }

    try {
      const db = await pingDb();
      const counts = db ? await catalogueCounts() : { restaurants: 0, dishes: 0 };
      const catalogueOk = counts.restaurants === 120 && counts.dishes === 3000;
      return json(
        {
          ok: db && catalogueOk,
          db,
          groq,
          map: mapConfigured(),
          restaurants: counts.restaurants,
          dishes: counts.dishes,
        },
        db && catalogueOk ? 200 : 503,
      );
    } catch (error) {
      console.error("Health database check failed:", error instanceof Error ? error.message : "unknown");
      return json(
        {
          ok: false,
          db: false,
          groq,
          map: mapConfigured(),
          restaurants: 0,
          dishes: 0,
        },
        503,
      );
    }
  });
}
