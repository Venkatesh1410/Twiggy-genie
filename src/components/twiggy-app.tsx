"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { PreviewCard } from "@/components/genie/preview-card";
import { ProfilePanel } from "@/components/genie/profile-panel";
import { TrackingPanel } from "@/components/genie/tracking-panel";
import type {
  CartItem,
  CartState,
  Mood,
  OrderState,
  PreviewState,
  SceneId,
  UserProfile,
} from "@/components/genie/types";
import { RestaurantStage } from "@/components/restaurant/stage";
import { TableFigure } from "@/components/restaurant/table-figure";
import { moodFromProfile } from "@/components/restaurant/themes";

type TableFigureState =
  | "idle"
  | "listening"
  | "searching"
  | "cooking"
  | "plating"
  | "waiting"
  | "refused"
  | "sending"
  | "delivered";

function tableCaption(state: TableFigureState) {
  switch (state) {
    case "listening":
      return "Listening at the table";
    case "searching":
      return "Searching the kitchens";
    case "cooking":
      return "Kitchen is cooking";
    case "plating":
      return "Plating the dish";
    case "waiting":
      return "Waiting for your Yes";
    case "refused":
      return "Request refused";
    case "sending":
      return "Out for delivery";
    case "delivered":
      return "Delivered";
    default:
      return "Table is quiet";
  }
}

function tableStateFromUi(input: {
  signedIn: boolean;
  sessionReady: boolean;
  chatBusy: boolean;
  chatPhase: "searching" | "cooking" | "plating" | null;
  cartBusy: boolean;
  cartCount: number;
  previewOpen: boolean;
  orderStatus?: string;
  lastReply: string | null;
}): TableFigureState {
  if (input.lastReply && isRefusalReply(input.lastReply) && !input.chatBusy) return "refused";
  if (input.chatBusy) return input.chatPhase ?? "searching";
  if (input.lastReply && /\bis placed\b/i.test(input.lastReply)) {
    const placedStatus = input.orderStatus?.toUpperCase();
    if (placedStatus === "OUT_FOR_DELIVERY") return "sending";
    if (placedStatus === "DELIVERED") return "delivered";
    return "cooking";
  }
  if (input.previewOpen) return "waiting";
  const status = input.orderStatus?.toUpperCase();
  if (status === "OUT_FOR_DELIVERY") return "sending";
  if (status === "PREPARING" || status === "PLACED" || status === "ACCEPTED") return "cooking";
  if (status === "DELIVERED" && input.cartCount === 0) return "delivered";
  if (input.cartBusy && input.cartCount > 0) return "plating";
  if (input.cartCount > 0) return "plating";
  if (input.signedIn && input.sessionReady) return "listening";
  return "idle";
}

export function TwiggyApp() {
  const [scene, setScene] = useState<SceneId>("street");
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
  const [chatPhase, setChatPhase] = useState<"searching" | "cooking" | "plating" | null>(null);
  const [lastGenieReply, setLastGenieReply] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [cartStale, setCartStale] = useState(false);
  const touchStartY = useRef<number | null>(null);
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

  function enterRoom(skip: boolean) {
    if (skip || reducedMotion) {
      setScene("table");
      return;
    }
    setScene("walking");
    window.setTimeout(() => setScene("table"), 2200);
  }

  async function handleAuthed(next: UserProfile) {
    setUser(next);
    moodTouched.current = false;
    setMood(moodFromProfile(next.diet));
    await refreshMe();
    await refreshCart();
    await refreshLatestOrder();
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

  const tableState = tableStateFromUi({
    signedIn,
    sessionReady,
    chatBusy,
    chatPhase,
    cartBusy: busy,
    cartCount,
    previewOpen: Boolean(preview),
    orderStatus: order?.status,
    lastReply: lastGenieReply,
  });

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
        The table session could not be loaded. {sessionError} Retry, or log in again if this guest card expired.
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

  return (
    <div
      className="twiggy-shell relative min-h-dvh overflow-x-hidden"
      data-mood={mood}
      data-scene={scene}
      data-table-state={scene === "table" ? tableState : undefined}
      onTouchStart={(event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest("form, [data-slot=card], input, textarea, select, button, a, [data-slot=sheet-content], [data-slot=dialog-content]")) {
          touchStartY.current = null;
          return;
        }
        touchStartY.current = event.changedTouches[0]?.clientY ?? null;
      }}
      onTouchEnd={(event) => {
        if (scene !== "street" || touchStartY.current == null) return;
        const endY = event.changedTouches[0]?.clientY ?? touchStartY.current;
        if (touchStartY.current - endY > 56) enterRoom(false);
        touchStartY.current = null;
      }}
      onWheel={(event) => {
        if (scene !== "street" || event.deltaY <= 24) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest("form, [data-slot=card], input, textarea, select")) return;
        enterRoom(false);
      }}
    >
      <RestaurantStage scene={scene} mood={mood} reducedMotion={reducedMotion} />

      <header
        className={`twiggy-header ${
          scene === "street" ? "text-[#F7F3EA]" : "text-foreground"
        }`}
      >
        <div className="twiggy-header-row">
          <div className="twiggy-title">
            <p className="twiggy-kicker">Est. dusk service</p>
            <p className="twiggy-wordmark">Twiggy Genie</p>
            <p className={`mt-1 text-sm ${scene === "street" ? "text-[#F7F3EA]/80" : "text-muted-foreground"}`}>
              A dusk dining room for careful orders
            </p>
          </div>
          <div className="twiggy-actions">
            {scene !== "table" ? (
              <>
                <Button type="button" className="h-10 px-4 max-md:flex-1" onClick={() => enterRoom(false)}>
                  Enter Twiggy
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className={`h-10 px-4 max-md:flex-1 ${scene === "street" ? "border-[#D0AD74]/50 bg-[#191815] text-[#F7F3EA] hover:bg-[#26231E] hover:text-[#F7F3EA]" : ""}`}
                  onClick={() => enterRoom(true)}
                >
                  Skip animation
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setScene("street")}>
                Back to street
              </Button>
            )}
            {signedIn ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className={`h-10 px-4 ${scene === "street" ? "border-[#D0AD74]/50 bg-[#191815]/40 text-[#F7F3EA] hover:bg-[#26231E] hover:text-[#F7F3EA]" : ""}`}
                  onClick={() => setProfileOpen(true)}
                >
                  Profile
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className={`h-10 px-4 ${scene === "street" ? "border-[#D0AD74]/50 bg-[#191815]/40 text-[#F7F3EA] hover:bg-[#26231E] hover:text-[#F7F3EA]" : ""}`}
                  onClick={logout}
                >
                  Log out
                </Button>
              </>
            ) : null}
          </div>
        </div>
        {scene !== "street" ? (
          <div className="twiggy-moods">
            {(
              [
                ["default", "House lamps"],
                ["jain", "Jain / veg"],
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
        ) : null}
      </header>

      {scene === "walking" ? (
        <main className="relative z-20 mx-auto flex min-h-[calc(100dvh-8rem)] w-full max-w-6xl items-end px-3 pb-8">
          <p className="twiggy-panel px-5 py-4 text-sm">
            Walking in. The host is waiting at the table.
          </p>
        </main>
      ) : scene === "street" ? (
        <main className="twiggy-street-main mx-auto flex min-h-[calc(100dvh-8.5rem)] w-full max-w-6xl flex-col justify-end gap-4 px-4 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="grid max-w-md gap-3">
            {sessionBanner}
            <div className="twiggy-street-copy hidden md:block">
              <p className="twiggy-kicker">Tonight</p>
              <h1 className="mt-2 font-heading text-3xl leading-tight md:text-4xl">The door is warm. Dinner can wait for a Yes.</h1>
              <p className="mt-3 text-sm text-[#F7F3EA]/90">Swipe up to enter.</p>
              <p className="mt-2 hidden text-sm text-[#F7F3EA]/75 md:block">
                Use Enter Twiggy, Skip animation, or the login card. Ordering never depends on the camera.
              </p>
            </div>
          </div>
          {!signedIn ? (
            <AuthPanel onAuthed={(next) => void handleAuthed(next)} />
          ) : null}
          {signedIn ? (
            <div className="twiggy-panel w-full max-w-md p-5">
              <p className="font-heading text-2xl">Welcome back{user?.name ? `, ${user.name}` : ""}.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Enter the dining room to chat, browse, and preview.
              </p>
            </div>
          ) : null}
        </main>
      ) : (
        <main className="twiggy-table-main mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 md:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
          <div className="md:col-span-2">
            <TableFigure state={tableState} reducedMotion={reducedMotion} />
            <p className="twiggy-kicker mt-2" role="status">
              {tableCaption(tableState)}
            </p>
          </div>
          <div className="grid min-w-0 gap-4">
            {sessionBanner}
            {tableState === "refused" ? (
              <p className="twiggy-alert px-3 py-2 text-sm" role="status">
                Genie refused this request. The table is holding, and the cart was left unchanged.
                Ask for a dish that fits the saved profile, or update the profile.
              </p>
            ) : null}
            {!sessionReady ? (
              <p className="twiggy-panel px-4 py-3 text-sm" role="status">
                Loading your table session…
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
            {preview ? (
              <div className="max-md:order-1">
                <PreviewCard
                  preview={preview}
                  busy={busy}
                  highValueConfirmed={highValueConfirmed}
                  onHighValueChange={setHighValueConfirmed}
                  onYes={() => void placeOrder()}
                  onDismiss={() => setPreview(null)}
                  onRepreview={() => void previewOrder(true)}
                />
              </div>
            ) : null}
            <div className={preview ? "max-md:order-2" : "max-md:order-1"}>
            <Tabs defaultValue="chat">
              <TabsList>
                <TabsTrigger value="chat">Genie chat</TabsTrigger>
                <TabsTrigger value="menu">Menu fallback</TabsTrigger>
              </TabsList>
              <TabsContent value="chat">
                <ChatPanel
                  disabled={!signedIn || !sessionReady}
                  onBusyChange={(next) => {
                    setChatBusy(next);
                    if (!next) setChatPhase(null);
                  }}
                  onPhaseChange={setChatPhase}
                  onGenieReply={(text) => {
                    setLastGenieReply(text);
                    if (isRefusalReply(text)) setPreview(null);
                  }}
                  onUserMessage={(text) => {
                    setLastGenieReply(null);
                    if (/\bspicy\b/i.test(text)) {
                      moodTouched.current = true;
                      setMood("spicy");
                    }
                  }}
                  onPreview={(next) => {
                    setPreview(next);
                    setCartOpen(false);
                  }}
                  onAfterTurn={async () => {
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
                  }}
                />
              </TabsContent>
              <TabsContent value="menu">
                <MenuBrowser
                  city={user?.city}
                  diet={user?.diet}
                  allergens={user?.allergens}
                  disabled={!signedIn}
                  onAdded={() => void refreshCart()}
                />
              </TabsContent>
            </Tabs>
            </div>
            {order && !(order.status === "DELIVERED" && (cartCount > 0 || preview)) ? (
              <div className="max-md:order-3">
                <TrackingPanel
                  order={order}
                  error={orderError}
                  busy={busy}
                  onRefresh={() => void refreshOrder()}
                  onCancel={() => void cancelOrder()}
                />
              </div>
            ) : null}
          </div>
          <aside className="hidden min-w-0 md:block">{cartPanel}</aside>
        </main>
      )}

      {scene === "table" ? (
        <div className="twiggy-cart-bar md:hidden">
          <Button type="button" className="h-12 w-full" onClick={() => setCartOpen(true)}>
            {cartStale
              ? "Cart needs Retry"
              : `Cart · ${cartCount} ${cartCount === 1 ? "dish" : "dishes"}`}
          </Button>
        </div>
      ) : null}

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-md border-t border-[#A7793D]/30 bg-card">
          <div className="mx-auto mt-2 h-px w-12 bg-[#A7793D]/50" aria-hidden="true" />
          <SheetHeader>
            <SheetTitle className="font-heading text-2xl">Cart</SheetTitle>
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
