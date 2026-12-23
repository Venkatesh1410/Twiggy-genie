import { catalogueCounts } from "@/lib/seed";
import { handleRoute, json } from "@/lib/http";

export async function GET(request: Request) {
  return handleRoute(request, async () => {
    const counts = await catalogueCounts();
    return json({
      ok: counts.restaurants === 120 && counts.dishes === 3000,
      restaurants: counts.restaurants,
      dishes: counts.dishes,
    });
  });
}
