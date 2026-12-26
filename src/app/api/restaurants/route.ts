import { connection } from "next/server";
import { optionalUser } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";
import { handleRoute, json, parseBoolean, parseNumberParam } from "@/lib/http";

export async function GET(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const url = new URL(request.url);
    const user = await optionalUser(request);
    const restaurants = await searchRestaurants(
      {
        city: url.searchParams.get("city"),
        cuisine: url.searchParams.get("cuisine"),
        veg: parseBoolean(url.searchParams.get("veg")),
        price: parseNumberParam(url.searchParams.get("price") ?? url.searchParams.get("max_price")),
        rating: parseNumberParam(url.searchParams.get("rating") ?? url.searchParams.get("min_rating")),
        eta: parseNumberParam(url.searchParams.get("eta") ?? url.searchParams.get("max_eta")),
        query: url.searchParams.get("query") ?? url.searchParams.get("q"),
        orderable: parseBoolean(url.searchParams.get("orderable")),
      },
      user,
    );
    return json({ restaurants });
  });
}
