"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  api,
  deleteCartItem,
  formatApiError,
  getStoredToken,
  normalizeCart,
  normalizeOrder,
  normalizePreview,
  normalizeUser,
  patchCartItem,
  setStoredToken,
} from "@/components/genie/api";
import { AuthPanel } from "@/components/genie/auth-panel";
import { CartPanel } from "@/components/genie/cart-panel";
import { ChatPanel, isRefusalReply } from "@/components/genie/chat-panel";
import { MenuBrowser } from "@/components/genie/menu-browser";
import { OrderPlaced } from "@/components/genie/order-placed";
import { PreviewCard } from "@/components/genie/preview-card";
import { ProfilePanel } from "@/components/genie/profile-panel";
import { TrackingPanel } from "@/components/genie/tracking-panel";
import type {
  CartItem,
  CartState,
  Mood,
  OrderState,
  PreviewState,
  UserProfile,
} from "@/components/genie/types";
import { CUISINES } from "@/components/genie/types";
import { RestaurantStage } from "@/components/restaurant/stage";
import { moodFromProfile } from "@/components/restaurant/themes";

type AppScreen =
  | "home"
  | "categories"
  | "menu"
  | "chat"
  | "cart"
  | "preview"
  | "placed"
  | "tracking";

export function TwiggyApp() {
  const [screen, setScreen] = useState<AppScreen>("home");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mood, setMood] = useState<Mood>("default");
  const [cart, setCart] = useState<CartState>({ items: [] });
  const [cartError, setCartError] = useState<string | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [lastGenieReply, setLastGenieReply] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [cartStale, setCartStale] = useState(false);
  const [homeCuisine, setHomeCuisine] = useState("");
  const [introSkipped, setIntroSkipped] = useState(false);
  const moodTouched = useRef(false);

  const signedIn = Boolean(user);

  const refreshCart = useCallback(async () => {
    if (!getStoredToken()) return;
    setCartLoading(true);
    try {
      const body = await api("/api/cart");
      setCart(normalizeCart(body));
      setCartError(null);
      setCartStale(false);
    } catch (err) {
      setCartError(formatApiError(err, "GET /api/cart"));
      setCartStale(true);
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshLatestOrder = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const body = (await api("/api/orders")) as { orders?: unknown[] };
      const latest = Array.isArray(body.orders) ? body.orders[0] : null;
      const next = latest ? normalizeOrder(latest) : null;
      if (next) {
        setOrder(next);
        setOrderError(null);
      }
    } catch (err) {
      setOrderError(formatApiError(err, "GET /api/orders"));
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const body = await api("/api/me");
      const next = normalizeUser(body);
      setUser((current) =>
        current &&
        current.email === next.email &&
        current.diet === next.diet &&
        current.city === next.city &&
        current.budget === next.budget &&
        current.name === next.name &&
        JSON.stringify(current.allergens ?? []) === JSON.stringify(next.allergens ?? [])
          ? current
          : next,
      );
      if (!moodTouched.current) setMood(moodFromProfile(next.diet));
      setSessionError(null);
      setSessionReady(true);
      return true;
    } catch (err) {
      if (getStoredToken()) {
        setSessionError(formatApiError(err, "GET /api/me"));
      }
      setSessionReady(true);
      return false;
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.mood = mood;
    return () => {
      delete document.documentElement.dataset.mood;
    };
  }, [mood]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      void (async () => {
        const ok = await refreshMe();
        if (ok) {
          await refreshCart();
          await refreshLatestOrder();
        }
      })();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [refreshCart, refreshLatestOrder, refreshMe]);

  useEffect(() => {
    if (!order?.id) return;
    const watchedId = order.id;
    const timer = window.setInterval(() => {
      void api(`/api/orders/${encodeURIComponent(watchedId)}`)
        .then((body) => {
          const next = normalizeOrder(body);
          setOrder((current) => (current?.id === watchedId && next ? next : current));
          setOrderError(null);
        })
        .catch((err) => setOrderError(formatApiError(err, `GET /api/orders/${watchedId}`)));
    }, 8000);
    return () => window.clearInterval(timer);
  }, [order?.id]);

  function skipIntro() {
    setIntroSkipped(true);
    setScreen(signedIn ? "menu" : "home");
  }

  async function handleAuthed(next: UserProfile) {
    setUser(next);
    moodTouched.current = false;
    setMood(moodFromProfile(next.diet));
    await refreshMe();
    await refreshCart();
    await refreshLatestOrder();
    setScreen("home");
  }

  function logout() {
    moodTouched.current = false;
    setStoredToken(null);
    setUser(null);
    setCart({ items: [] });
    setPreview(null);
    setOrder(null);
    setLastGenieReply(null);
    setChatBusy(false);
    setScreen("home");
  }

  async function changeQuantity(item: CartItem, quantity: number) {
    setBusy(true);
    try {
      await patchCartItem(item, quantity);
      await refreshCart();
      setPreview(null);
    } catch (err) {
      setCartError(formatApiError(err, "PATCH /api/cart"));
    } finally {
      setBusy(false);
    }
  }

  async function removeItem(item: CartItem) {
    setBusy(true);
    try {
      await deleteCartItem(item);
      await refreshCart();
      setPreview(null);
    } catch (err) {
      setCartError(formatApiError(err, "DELETE /api/cart"));
    } finally {
      setBusy(false);
    }
  }

  async function previewOrder(confirmHigh = false) {
    setBusy(true);
    setPreviewError(null);
    try {
      const body = await api("/api/orders/preview", {
        method: "POST",
        body: JSON.stringify({
          high_value_confirmed: confirmHigh || undefined,
        }),
      });
      const next = normalizePreview(body);
      if (!next) {
        setPreviewError("POST /api/orders/preview returned no confirmation_id.");
        return;
      }
      setPreview(next);
      setHighValueConfirmed(confirmHigh);
      setCartOpen(false);
      setScreen("preview");
    } catch (err) {
      setPreviewError(formatApiError(err, "POST /api/orders/preview"));
    } finally {
      setBusy(false);
    }
  }

  async function placeOrder() {
    if (!preview) return;
    setBusy(true);
    setPreviewError(null);
    try {
      const body = await api("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          high_value_confirmed: preview.high_value ? highValueConfirmed : undefined,
        }),
      });
      const next = normalizeOrder(body);
      if (next) setOrder(next);
      setPreview(null);
      await refreshCart();
      await refreshLatestOrder();
      setScreen("placed");
    } catch (err) {
      setPreviewError(formatApiError(err, "POST /api/orders"));
    } finally {
      setBusy(false);
    }
  }

  async function refreshOrder() {
    if (!order) return;
    try {
      const body = await api(`/api/orders/${encodeURIComponent(order.id)}`);
      const next = normalizeOrder(body);
      if (next) setOrder(next);
      setOrderError(null);
    } catch (err) {
      setOrderError(formatApiError(err, `GET /api/orders/${order.id}`));
    }
  }

  async function cancelOrder() {
    if (!order) return;
    setBusy(true);
    try {
      const body = await api(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: "POST",
      });
      const next = normalizeOrder(body);
      if (next) setOrder(next);
      else setOrder({ ...order, status: "cancelled" });
    } catch (err) {
      setOrderError(formatApiError(err, `POST /api/orders/${order.id}/cancel`));
    } finally {
      setBusy(false);
    }
  }

  const cartCount = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.quantity, 0),
    [cart.items],
  );

  const cartPanel = (
    <CartPanel
      cart={cart}
      error={cartError}
      stale={cartStale}
      loading={cartLoading || (signedIn && !sessionReady)}
      busy={busy}
      refused={Boolean(lastGenieReply && isRefusalReply(lastGenieReply))}
      onRefresh={() => void refreshCart()}
      onQuantity={(item, quantity) => void changeQuantity(item, quantity)}
      onRemove={(item) => void removeItem(item)}
      onPreview={() => void previewOrder(false)}
    />
  );

  const sessionBanner = sessionError ? (
    <div className="twiggy-alert grid gap-2 px-3 py-2 text-sm" role="alert">
      <p>
        The session could not be loaded. {sessionError} Retry, or log in again if this guest card expired.
      </p>
      <Button
        type="button"
        variant="secondary"
        className="h-10"
        onClick={() => {
          setSessionReady(false);
          void refreshMe().then((ok) => {
            if (ok) {
              void refreshCart();
              void refreshLatestOrder();
            }
          });
        }}
      >
        Retry
      </Button>
    </div>
  ) : null;

  const refused = Boolean(lastGenieReply && isRefusalReply(lastGenieReply) && !chatBusy);

  return (
    <div
      className="twiggy-shell relative min-h-dvh overflow-x-hidden"
      data-mood={mood}
      data-screen={screen}
    >
      <RestaurantStage scene="table" mood={mood} reducedMotion={reducedMotion} />

      <header className="twiggy-header text-foreground">
        <div className="twiggy-header-row">
          <div className="twiggy-title">
            <p className="twiggy-kicker">Food ordering</p>
            <p className="twiggy-wordmark">Twiggy Genie</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Browse kitchens, ask Genie, and confirm every order with Yes.
            </p>
          </div>
          <div className="twiggy-actions">
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={() => setScreen("home")}>
              Home
            </Button>
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={() => setScreen("menu")}>
              Menu
            </Button>
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={() => setScreen("chat")}>
              Chat
            </Button>
            <Button type="button" variant="outline" className="h-11 px-4" onClick={skipIntro}>
              Skip
            </Button>
            {signedIn ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 px-4"
                  onClick={() => setProfileOpen(true)}
                >
                  Profile
                </Button>
                <Button type="button" variant="outline" className="h-11 px-4" onClick={logout}>
                  Log out
                </Button>
              </>
            ) : null}
            <Button
              type="button"
              className="h-11 px-4"
              onClick={() => {
                setScreen("cart");
                setCartOpen(true);
              }}
            >
              Cart · {cartCount}
            </Button>
          </div>
        </div>
        <div className="twiggy-moods">
          {(
            [
              ["default", "House"],
              ["jain", "Jain"],
              ["night", "Late night"],
              ["dessert", "Dessert"],
              ["spicy", "Spicy"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={mood === value ? "default" : "outline"}
              onClick={() => {
                moodTouched.current = true;
                setMood(value);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </header>

      <main className="twiggy-table-main twiggy-screen mx-auto grid w-full max-w-6xl gap-4 px-4 pb-24 md:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] md:pb-10">
        <div className="grid min-w-0 gap-4">
          {sessionBanner}
          {refused ? (
            <p className="twiggy-alert px-3 py-2 text-sm" role="status">
              Genie refused this request. The cart was left unchanged. Ask for a dish that fits the
              saved profile, or update the profile.
            </p>
          ) : null}
          {!sessionReady ? (
            <p className="twiggy-panel px-4 py-3 text-sm" role="status">
              Loading your session…
            </p>
          ) : null}
          {!signedIn && sessionReady ? (
            <AuthPanel onAuthed={(next) => void handleAuthed(next)} />
          ) : null}
          {previewError ? (
            <p className="twiggy-alert px-3 py-2 text-sm" role="alert">
              {previewError} The kitchen has not started. Preview again when the cart looks right.
            </p>
          ) : null}

          {screen === "home" ? (
            <section className="grid gap-4">
              <div className="twiggy-panel grid gap-3 p-5">
                <p className="twiggy-kicker">Home</p>
                <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl">
                  {signedIn
                    ? `Hungry${user?.name ? `, ${user.name}` : ""}?`
                    : "Order dinner after you sign in."}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {introSkipped
                    ? "You skipped ahead. Browse a category, open Genie chat, or fill the cart."
                    : "Pick a category, open a dish, or send the example prompt to Genie. Mood buttons only change the look."}
                </p>
                <div className="twiggy-home-actions flex flex-wrap gap-2">
                  <Button type="button" className="h-11" onClick={() => setScreen("menu")} disabled={!signedIn}>
                    Browse menu
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11"
                    onClick={() => setScreen("chat")}
                    disabled={!signedIn}
                  >
                    Genie chat
                  </Button>
                  {order ? (
                    <Button type="button" variant="outline" className="h-11" onClick={() => setScreen("tracking")}>
                      Track order
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="twiggy-category-row" aria-label="Home categories">
                {CUISINES.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    variant="outline"
                    disabled={!signedIn}
                    onClick={() => {
                      setHomeCuisine(item);
                      setScreen("categories");
                    }}
                  >
                    {item}
                  </Button>
                ))}
              </div>
            </section>
          ) : null}

          {screen === "categories" || screen === "menu" ? (
            <MenuBrowser
              key={`${homeCuisine}-${screen}`}
              city={user?.city}
              diet={user?.diet}
              allergens={user?.allergens}
              disabled={!signedIn}
              startCuisine={screen === "categories" ? homeCuisine : ""}
              onAdded={() => void refreshCart()}
            />
          ) : null}

          <div className={screen === "chat" ? "block" : "hidden"}>
            <ChatPanel
              disabled={!signedIn || !sessionReady}
              onBusyChange={setChatBusy}
              onGenieReply={(text) => {
                setLastGenieReply(text);
                if (isRefusalReply(text)) setPreview(null);
              }}
              onUserMessage={() => {
                setLastGenieReply(null);
              }}
              onPreview={(next) => {
                setPreview(next);
                setCartOpen(false);
                setScreen("preview");
                void refreshCart();
              }}
              onAfterTurn={async (reply) => {
                await refreshCart();
                try {
                  const body = await api("/api/cart");
                  if (normalizeCart(body).items.length === 0) {
                    setPreview(null);
                  }
                } catch {
                  /* keep the last cart error path in refreshCart */
                }
                await refreshLatestOrder();
                if (/\bis placed\b/i.test(reply)) {
                  setScreen("placed");
                }
              }}
            />
          </div>

          {screen === "cart" ? (
            <p className="twiggy-panel px-4 py-3 text-sm md:hidden" role="status">
              The cart sheet is open. Change quantities, then preview the order.
            </p>
          ) : null}

          {screen === "preview" && preview ? (
            <PreviewCard
              preview={preview}
              busy={busy}
              highValueConfirmed={highValueConfirmed}
              onHighValueChange={setHighValueConfirmed}
              onYes={() => void placeOrder()}
              onDismiss={() => {
                setPreview(null);
                setScreen("cart");
              }}
              onRepreview={() => void previewOrder(true)}
            />
          ) : null}

          {screen === "placed" && order ? (
            <OrderPlaced order={order} onTrack={() => setScreen("tracking")} />
          ) : null}

          {screen === "tracking" && order ? (
            <TrackingPanel
              order={order}
              error={orderError}
              busy={busy}
              onRefresh={() => void refreshOrder()}
              onCancel={() => void cancelOrder()}
            />
          ) : null}

          {screen === "tracking" && !order ? (
            <p className="twiggy-panel px-4 py-3 text-sm" role="status">
              No order is on the ticket yet. Preview the cart and press Yes to place one.
            </p>
          ) : null}

          {screen === "placed" && !order ? (
            <p className="twiggy-panel px-4 py-3 text-sm" role="status">
              The order ticket is still loading. Open tracking in a moment, or retry from the cart.
            </p>
          ) : null}
        </div>
        <aside className="hidden min-w-0 md:block">{cartPanel}</aside>
      </main>

      <nav className="twiggy-nav-bar md:hidden" aria-label="Ordering">
        <Button type="button" variant={screen === "home" ? "default" : "outline"} onClick={() => setScreen("home")}>
          Home
        </Button>
        <Button
          type="button"
          variant={screen === "menu" || screen === "categories" ? "default" : "outline"}
          onClick={() => setScreen("menu")}
        >
          Menu
        </Button>
        <Button type="button" variant={screen === "chat" ? "default" : "outline"} onClick={() => setScreen("chat")}>
          Chat
        </Button>
        <Button
          type="button"
          variant={screen === "cart" ? "default" : "outline"}
          onClick={() => {
            setScreen("cart");
            setCartOpen(true);
          }}
        >
          {cartStale ? "Retry" : `Cart ${cartCount}`}
        </Button>
      </nav>

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-[#E0B15A]/30 bg-card md:hidden">
          <SheetHeader>
            <SheetTitle className="text-2xl font-bold tracking-tight text-white">Cart</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">{cartPanel}</div>
        </SheetContent>
      </Sheet>

      {user ? (
        <ProfilePanel
          key={`${user.email ?? "guest"}-${user.city ?? ""}-${user.diet ?? ""}`}
          open={profileOpen}
          onOpenChange={setProfileOpen}
          user={user}
          onSaved={(next) => {
            setUser(next);
            moodTouched.current = false;
            setMood(moodFromProfile(next.diet));
          }}
        />
      ) : null}
    </div>
  );
}
