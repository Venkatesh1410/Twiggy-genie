"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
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
import { CartPanel } from "@/components/genie/cart-panel";
import { EntryScreen } from "@/components/entry-screen";
import { HomeScreen } from "@/components/home-screen";
import { ChatPanel, isRefusalReply } from "@/components/genie/chat-panel";
import { MenuBrowser } from "@/components/genie/menu-browser";
import { OrderPlaced } from "@/components/genie/order-placed";
import { PreviewCard } from "@/components/genie/preview-card";
import { TrackingPanel } from "@/components/genie/tracking-panel";
import { LocationControl } from "@/components/location-control";
import {
  ProfileDropdown,
  type ProfilePrompt,
} from "@/components/profile-dropdown";
import type {
  CartItem,
  CartState,
  Mood,
  OrderState,
  PreviewState,
  UserProfile,
} from "@/components/genie/types";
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
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePrompt, setProfilePrompt] = useState<ProfilePrompt | null>(null);
  const [mood, setMood] = useState<Mood>("default");
  const [cart, setCart] = useState<CartState>({ items: [] });
  const [cartError, setCartError] = useState<string | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [sessionOrderId, setSessionOrderId] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastGenieReply, setLastGenieReply] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [cartStale, setCartStale] = useState(false);
  const homeCuisine = "";
  const moodTouched = useRef(false);

  const signedIn = Boolean(user);

  const refreshCart = useCallback(async () => {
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
        current.address === next.address &&
        current.lat === next.lat &&
        current.lng === next.lng &&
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

  async function handleAuthed(next: UserProfile) {
    setUser(next);
    moodTouched.current = false;
    setMood(moodFromProfile(next.diet));
    setScreen("home");
    window.scrollTo({ top: 0, left: 0 });
    await refreshMe();
    await refreshCart();
    await refreshLatestOrder();
  }

  async function logout() {
    moodTouched.current = false;
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // Clear the browser session even if the revoke call fails.
    }
    setStoredToken(null);
    setUser(null);
    setCart({ items: [] });
    setPreview(null);
    setOrder(null);
    setSessionOrderId(null);
    setLastGenieReply(null);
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
      setScreen("preview");
      window.scrollTo({ top: 0, left: 0 });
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
      if (next) {
        setOrder(next);
        setSessionOrderId(next.id);
      }
      setPreview(null);
      setScreen("placed");
      await refreshCart();
      void refreshLatestOrder();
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

  const genieOpen = signedIn && screen === "chat";

  function applySavedProfile(next: UserProfile) {
    setUser(next);
    moodTouched.current = false;
    setMood(moodFromProfile(next.diet));
    setProfilePrompt(null);
    void refreshCart();
    void refreshLatestOrder();
  }

  function openProfile(prompt: ProfilePrompt | null = null) {
    setProfilePrompt(prompt);
    setProfileOpen(true);
  }

  function closeProfile(open: boolean) {
    setProfileOpen(open);
    if (!open) setProfilePrompt(null);
  }

  useEffect(() => {
    function onProfilePrompt(event: Event) {
      const prompt = (event as CustomEvent<ProfilePrompt>).detail;
      if (!prompt || typeof prompt !== "object") return;
      setProfilePrompt(prompt);
      setProfileOpen(true);
    }
    window.addEventListener("twiggy-profile-prompt", onProfilePrompt);
    return () => window.removeEventListener("twiggy-profile-prompt", onProfilePrompt);
  }, []);

  return (
    <div
      className="twiggy-shell relative min-h-dvh overflow-x-hidden"
      data-mood={mood}
      data-screen={screen}
    >
      <header className="twiggy-header text-foreground">
        <div className="twiggy-header-row">
          <div className="twiggy-title">
            <p className="twiggy-wordmark">Twiggy Genie</p>
          </div>
          {signedIn && user ? (
          <div className="twiggy-actions">
            <div
              className="twiggy-profile-cluster"
              style={{
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                maxWidth: "100%",
              }}
            >
              <LocationControl user={user} onSaved={applySavedProfile} />
              <ProfileDropdown
                open={profileOpen}
                user={user}
                prompt={profilePrompt}
                onOpenChange={closeProfile}
                onSaved={applySavedProfile}
              />
            </div>
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={() => setScreen("home")}>
              Home
            </Button>
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={() => setScreen("menu")}>
              Menu
            </Button>
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={() => setScreen("chat")}>
              Genie
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4"
              onClick={() => openProfile()}
            >
              Profile
            </Button>
            <Button type="button" variant="outline" className="hidden h-11 px-4 md:inline-flex" onClick={logout}>
              Log out
            </Button>
            <Button
              type="button"
              className="h-11 px-4"
              onClick={() => setScreen("cart")}
            >
              Cart · {cartCount}
            </Button>
          </div>
          ) : null}
        </div>
      </header>

      <main className={`twiggy-table-main twiggy-screen mx-auto grid w-full gap-4 px-4 pb-24 md:pb-10 ${genieOpen ? "max-w-3xl" : "max-w-6xl"}`}>
        <div className="grid min-w-0 gap-4">
          {sessionBanner}
          {!sessionReady ? (
            <p className="twiggy-panel px-4 py-3 text-sm" role="status">
              Loading your session…
            </p>
          ) : null}
          {!signedIn && sessionReady ? (
            <EntryScreen onAuthed={(next) => void handleAuthed(next)} />
          ) : null}
          {signedIn ? (
          <>
          {previewError ? (
            <p className="twiggy-alert px-3 py-2 text-sm" role="alert">
              {previewError}
            </p>
          ) : null}

          {screen === "home" && signedIn && user ? (
            <HomeScreen
              user={user}
              cart={cart}
              order={order}
              onOpenMenu={() => setScreen("menu")}
              onOpenGenie={() => setScreen("chat")}
              onOpenCart={() => setScreen("cart")}
              onTrack={() => setScreen("tracking")}
            />
          ) : null}

          {screen === "categories" || screen === "menu" ? (
            <MenuBrowser
              key={`${user?.city ?? ""}-${user?.diet ?? ""}-${screen}`}
              city={user?.city}
              diet={user?.diet}
              allergens={user?.allergens}
              disabled={!signedIn}
              startCuisine={screen === "categories" ? homeCuisine : ""}
              onAdded={() => void refreshCart()}
            />
          ) : null}

          <div className={screen === "chat" ? "genie-room block rounded-[1.35rem]" : "hidden"}>
            <ChatPanel
              disabled={!signedIn || !sessionReady}
              trackedOrder={sessionOrderId && order?.id === sessionOrderId ? order : null}
              onBusyChange={() => undefined}
              onGenieReply={(text) => {
                setLastGenieReply(text);
                if (isRefusalReply(text)) setPreview(null);
              }}
              onUserMessage={() => {
                setLastGenieReply(null);
              }}
              onPreview={(next) => {
                setPreview(next);
                setScreen("preview");
                window.scrollTo({ top: 0, left: 0 });
                void refreshCart();
              }}
              onAfterTurn={async (reply) => {
                await refreshMe();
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
                const placedId = reply.match(/\b(ord_[a-z0-9]+)\b/i)?.[1];
                if (placedId && /\bis placed\b/i.test(reply)) {
                  setSessionOrderId(placedId);
                  setScreen("placed");
                }
              }}
            />
          </div>

          {screen === "cart" ? cartPanel : null}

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
              No order yet.
            </p>
          ) : null}

          {screen === "placed" && !order ? (
            <p className="twiggy-panel px-4 py-3 text-sm" role="status">
              Loading the order…
            </p>
          ) : null}
          </>
          ) : null}
        </div>
      </main>

      {signedIn ? (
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
          Genie
        </Button>
        <Button
          type="button"
          variant={screen === "cart" ? "default" : "outline"}
          onClick={() => setScreen("cart")}
        >
          {cartStale ? "Retry" : `Cart ${cartCount}`}
        </Button>
        <Button type="button" variant="outline" onClick={() => openProfile()}>
          Profile
        </Button>
      </nav>
      ) : null}
    </div>
  );
}
