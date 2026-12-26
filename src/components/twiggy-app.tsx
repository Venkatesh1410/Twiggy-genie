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
import { ChatPanel } from "@/components/genie/chat-panel";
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
import { moodFromProfile } from "@/components/restaurant/themes";

export function TwiggyApp() {
  const [scene, setScene] = useState<SceneId>("street");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mood, setMood] = useState<Mood>("default");
  const [cart, setCart] = useState<CartState>({ items: [] });
  const [cartError, setCartError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [cartStale, setCartStale] = useState(false);
  const touchStartY = useRef<number | null>(null);

  const signedIn = Boolean(user);

  const refreshCart = useCallback(async () => {
    if (!getStoredToken() && !user) return;
    try {
      const body = await api("/api/cart");
      setCart(normalizeCart(body));
      setCartError(null);
      setCartStale(false);
    } catch (err) {
      setCartError(formatApiError(err, "GET /api/cart"));
      setCartStale(true);
    }
  }, [user]);

  const refreshLatestOrder = useCallback(async () => {
    if (!getStoredToken() && !user) return;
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
  }, [user]);

  const refreshMe = useCallback(async () => {
    try {
      const body = await api("/api/me");
      const next = normalizeUser(body);
      setUser(next);
      setMood(moodFromProfile(next.diet));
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
    const timer = window.setInterval(() => {
      void api(`/api/orders/${encodeURIComponent(order.id)}`)
        .then((body) => {
          const next = normalizeOrder(body);
          if (next) setOrder(next);
          setOrderError(null);
        })
        .catch((err) => setOrderError(formatApiError(err, `GET /api/orders/${order.id}`)));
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
    setMood(moodFromProfile(next.diet));
    await refreshMe();
    await refreshCart();
    await refreshLatestOrder();
  }

  function logout() {
    setStoredToken(null);
    setUser(null);
    setCart({ items: [] });
    setPreview(null);
    setOrder(null);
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
      busy={busy}
      onRefresh={() => void refreshCart()}
      onQuantity={(item, quantity) => void changeQuantity(item, quantity)}
      onRemove={(item) => void removeItem(item)}
      onPreview={() => void previewOrder(false)}
    />
  );

  return (
    <div
      className="relative min-h-dvh overflow-x-hidden"
      data-mood={mood}
      onTouchStart={(event) => {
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
        className={`relative z-20 grid gap-2 px-3 py-3 ${
          scene === "street" ? "text-white" : "text-foreground"
        }`}
      >
        <div className="min-w-0">
          <p className="font-heading text-xl tracking-wide">Twiggy Genie</p>
          <p className={`text-xs ${scene === "street" ? "text-white/80" : "text-muted-foreground"}`}>
            A dusk dining room for careful orders
          </p>
        </div>
        <div className="flex flex-wrap justify-start gap-2">
          {scene !== "table" ? (
            <>
              <Button type="button" className="h-10" onClick={() => enterRoom(false)}>
                Enter Twiggy
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-10"
                onClick={() => enterRoom(true)}
              >
                Skip animation
              </Button>
            </>
          ) : (
            <Button type="button" variant="secondary" onClick={() => setScene("street")}>
              Back to street
            </Button>
          )}
          {signedIn ? (
            <>
              <Button type="button" variant="secondary" onClick={() => setProfileOpen(true)}>
                Profile
              </Button>
              <Button type="button" variant="outline" onClick={logout}>
                Log out
              </Button>
            </>
          ) : null}
        </div>
      </header>

      {scene === "street" ? (
        <main className="relative z-20 mx-auto flex min-h-[calc(100dvh-5.5rem)] w-full max-w-6xl flex-col justify-end gap-3 px-3 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-md rounded-2xl bg-black/35 p-3 text-white backdrop-blur-sm md:p-4">
            <h1 className="font-heading text-2xl md:text-3xl">The door is warm. Dinner can wait for a Yes.</h1>
            <p className="mt-2 text-sm text-white/90">Swipe up to enter.</p>
            <p className="mt-2 text-sm text-white/80">
              Use Enter Twiggy, Skip animation, or the login card. Ordering never depends on the camera.
            </p>
          </div>
          {!signedIn ? (
            <AuthPanel onAuthed={(next) => void handleAuthed(next)} />
          ) : null}
          {signedIn ? (
            <div className="rounded-2xl bg-card/95 p-4 shadow-lg">
              <p className="font-medium">Welcome back{user?.name ? `, ${user.name}` : ""}.</p>
              <p className="text-sm text-muted-foreground">
                Enter the dining room to chat, browse, and preview.
              </p>
            </div>
          ) : null}
        </main>
      ) : (
        <main className="relative z-20 mx-auto grid w-full max-w-6xl gap-3 px-3 pb-24 md:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)] md:pb-8">
          <div className="grid gap-3">
            {sessionError ? (
              <div className="grid gap-2 rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive" role="alert">
                <p>{sessionError} Retry to load the session again.</p>
                <Button type="button" variant="secondary" className="h-10" onClick={() => void refreshMe()}>
                  Retry
                </Button>
              </div>
            ) : null}
            {!signedIn ? <AuthPanel onAuthed={(next) => void handleAuthed(next)} /> : null}
            <div className="relative z-10 flex flex-wrap gap-2 pt-1">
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
                  variant={mood === value ? "default" : "secondary"}
                  onClick={() => setMood(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {previewError ? (
              <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive" role="alert">
                {previewError}
              </p>
            ) : null}
            {preview ? (
              <PreviewCard
                preview={preview}
                busy={busy}
                highValueConfirmed={highValueConfirmed}
                onHighValueChange={setHighValueConfirmed}
                onYes={() => void placeOrder()}
                onDismiss={() => setPreview(null)}
                onRepreview={() => void previewOrder(true)}
              />
            ) : null}
            {order ? (
              <TrackingPanel
                order={order}
                error={orderError}
                busy={busy}
                onRefresh={() => void refreshOrder()}
                onCancel={() => void cancelOrder()}
              />
            ) : null}
            <Tabs defaultValue="chat">
              <TabsList>
                <TabsTrigger value="chat">Genie chat</TabsTrigger>
                <TabsTrigger value="menu">Menu fallback</TabsTrigger>
              </TabsList>
              <TabsContent value="chat">
                <ChatPanel
                  disabled={!signedIn || !sessionReady}
                  onPreview={(next) => {
                    setPreview(next);
                    setCartOpen(false);
                  }}
                  onAfterTurn={() => {
                    void (async () => {
                      await refreshCart();
                      try {
                        const body = await api("/api/cart");
                        if (normalizeCart(body).items.length === 0) {
                          setPreview(null);
                          await refreshLatestOrder();
                        }
                      } catch {
                        await refreshLatestOrder();
                      }
                    })();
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
          <aside className="hidden md:block">{cartPanel}</aside>
        </main>
      )}

      {scene !== "street" ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 p-3 md:hidden">
          <Button type="button" className="h-11 w-full" onClick={() => setCartOpen(true)}>
            Cart · {cartCount} {cartCount === 1 ? "dish" : "dishes"}
          </Button>
        </div>
      ) : null}

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Cart</SheetTitle>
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
            setMood(moodFromProfile(next.diet));
          }}
        />
      ) : null}
    </div>
  );
}
