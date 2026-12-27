"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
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

const ROOM = {
  stone: "#1A1410",
  ivory: "#F6EFE4",
  amber: "#E8A04A",
  glass: "color-mix(in srgb, #1A1410 70%, transparent)",
  line: "color-mix(in srgb, #E8A04A 34%, #1A1410)",
} as const;

const HEADING =
  'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';
const UI =
  'var(--font-outfit), Outfit, ui-sans-serif, system-ui, sans-serif';

const tap: CSSProperties = { minHeight: 44, minWidth: 44 };

const navChip: CSSProperties = {
  ...tap,
  height: 44,
  padding: "0 14px",
  borderRadius: 999,
  border: `1px solid ${ROOM.line}`,
  background: ROOM.glass,
  color: ROOM.ivory,
  fontFamily: UI,
  fontWeight: 600,
  backdropFilter: "blur(16px)",
};

const amberBtn: CSSProperties = {
  ...tap,
  height: 44,
  padding: "0 16px",
  borderRadius: 999,
  border: "none",
  background: ROOM.amber,
  color: ROOM.stone,
  fontFamily: UI,
  fontWeight: 700,
};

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
  const [pendingGenieMessage, setPendingGenieMessage] = useState<string | null>(null);
  const homeCuisine = "";
  const moodTouched = useRef(false);
  const lastGenieMessage = useRef<string | null>(null);
  const pendingProfileMessage = useRef<string | null>(null);
  const profileSaveCommitted = useRef(false);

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
    <div
      className="twiggy-alert twiggy-glass grid gap-2 px-3 py-2 text-sm"
      role="alert"
      style={{
        borderRadius: 18,
        border: `1px solid ${ROOM.line}`,
        background: ROOM.glass,
        color: ROOM.ivory,
      }}
    >
      <p>
        The session could not be loaded. {sessionError} Retry, or log in again if this guest card expired.
      </p>
      <Button
        type="button"
        variant="secondary"
        className="twiggy-amber h-11"
        style={amberBtn}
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
    if (!open) {
      setProfilePrompt(null);
      if (!profileSaveCommitted.current) pendingProfileMessage.current = null;
      profileSaveCommitted.current = false;
    }
  }

  function retryGenieAfterProfileSave(next: UserProfile) {
    profileSaveCommitted.current = true;
    applySavedProfile(next);
    const original = pendingProfileMessage.current;
    pendingProfileMessage.current = null;
    if (original) setPendingGenieMessage(original);
  }

  useEffect(() => {
    function onProfilePrompt(event: Event) {
      const prompt = (event as CustomEvent<ProfilePrompt>).detail;
      if (!prompt || typeof prompt !== "object") return;
      pendingProfileMessage.current = lastGenieMessage.current;
      setProfilePrompt(prompt);
      setProfileOpen(true);
    }
    window.addEventListener("twiggy-profile-prompt", onProfilePrompt);
    return () => window.removeEventListener("twiggy-profile-prompt", onProfilePrompt);
  }, []);

  useEffect(() => {
    const shell = document.querySelector(".twiggy-shell");
    if (shell instanceof HTMLElement) shell.scrollTo({ top: 0, left: 0 });
  }, [screen]);

  const showEntry = !signedIn && sessionReady;

  return (
    <div
      className="twiggy-shell twiggy-page genie-room relative min-h-dvh overflow-x-hidden"
      data-mood={mood}
      data-screen={showEntry ? "entry" : screen}
      style={{
        minHeight: "100dvh",
        height: showEntry ? "auto" : "100dvh",
        overflowY: showEntry ? "visible" : "auto",
        color: ROOM.ivory,
        fontFamily: UI,
        backgroundColor: ROOM.stone,
        backgroundImage: showEntry
          ? "none"
          : `linear-gradient(180deg, rgb(26 20 16 / 78%) 0%, rgb(26 20 16 / 88%) 100%), url("/food/hero-table.jpg")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <style>{`
        @media (max-width: 767px) {
          .twiggy-desktop-only { display: none !important; }
          .twiggy-nav-bar button {
            padding-inline: 0.35rem !important;
            white-space: nowrap;
            font-size: 0.82rem;
          }
        }
        @media (min-width: 768px) {
          .twiggy-phone-only { display: none !important; }
        }
      `}</style>
      {showEntry ? (
        <>
          {sessionBanner ? (
            <div className="absolute inset-x-3 top-3 z-20">{sessionBanner}</div>
          ) : null}
          <EntryScreen onAuthed={(next) => void handleAuthed(next)} />
        </>
      ) : (
        <>
      <header
        className="twiggy-header twiggy-glass text-foreground"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          padding: "0.85rem 1rem 0.8rem",
          background: ROOM.glass,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          borderBottom: `1px solid ${ROOM.line}`,
          color: ROOM.ivory,
        }}
      >
        <div
          className="twiggy-header-row"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.7rem 0.85rem",
          }}
        >
          <div className="twiggy-title">
            <p
              className="twiggy-wordmark"
              style={{
                margin: 0,
                fontFamily: HEADING,
                fontSize: "clamp(1.45rem, 3vw, 2rem)",
                lineHeight: 1.05,
                letterSpacing: "-0.03em",
                fontWeight: 560,
                color: ROOM.ivory,
              }}
            >
              Twiggy Genie
            </p>
          </div>
          {signedIn && user ? (
          <div
            className="twiggy-actions"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "flex-end",
            gap: "0.5rem",
            flex: "1 1 16rem",
          }}
          >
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
                onSaved={retryGenieAfterProfileSave}
              />
            </div>
            <Button type="button" variant="outline" className="twiggy-chip twiggy-desktop-only h-11 px-4" style={navChip} onClick={() => setScreen("home")}>
              Home
            </Button>
            <Button type="button" variant="outline" className="twiggy-chip twiggy-desktop-only h-11 px-4" style={navChip} onClick={() => setScreen("menu")}>
              Menu
            </Button>
            <Button type="button" variant="outline" className="twiggy-chip twiggy-desktop-only h-11 px-4" style={navChip} onClick={() => setScreen("chat")}>
              Genie
            </Button>
            <Button
              type="button"
              variant="outline"
              className="twiggy-chip twiggy-desktop-only h-11 px-4"
              style={navChip}
              onClick={() => openProfile()}
            >
              Profile
            </Button>
            <Button type="button" variant="outline" className="twiggy-chip h-11 px-4" style={navChip} onClick={logout}>
              Log out
            </Button>
            <Button
              type="button"
              className="twiggy-amber twiggy-desktop-only h-11 px-4"
              style={amberBtn}
              onClick={() => setScreen("cart")}
            >
              Cart · {cartCount}
            </Button>
          </div>
          ) : null}
        </div>
      </header>

      <main
        className={`twiggy-table-main twiggy-screen mx-auto grid w-full gap-4 px-4 pb-32 md:pb-10 ${genieOpen ? "max-w-3xl" : "max-w-6xl"}`}
        style={{ color: ROOM.ivory }}
      >
        <div className="grid min-w-0 gap-4">
          {sessionBanner}
          {!sessionReady ? (
            <p
              className="twiggy-panel twiggy-glass px-4 py-3 text-sm"
              role="status"
              style={{
                borderRadius: 18,
                border: `1px solid ${ROOM.line}`,
                background: ROOM.glass,
                color: ROOM.ivory,
              }}
            >
              Loading your session…
            </p>
          ) : null}
          {signedIn ? (
          <>
          {previewError ? (
            <p
              className="twiggy-alert twiggy-glass px-3 py-2 text-sm"
              role="alert"
              style={{
                borderRadius: 14,
                border: `1px solid ${ROOM.line}`,
                background: ROOM.glass,
                color: ROOM.ivory,
              }}
            >
              {previewError}
            </p>
          ) : null}

          {signedIn && user && (screen === "home" || screen === "chat") ? (
            <div
              className={screen === "chat" ? "tg-home-behind-genie" : undefined}
              aria-hidden={screen === "chat" ? true : undefined}
            >
              <HomeScreen
                user={user}
                cart={cart}
                order={order}
                onOpenMenu={() => setScreen("menu")}
                onOpenGenie={() => setScreen("chat")}
                onOpenCart={() => setScreen("cart")}
                onTrack={() => setScreen("tracking")}
                onOpenVoice={() => setScreen("chat")}
                onVoiceTranscript={(text) => {
                  setPendingGenieMessage(text);
                  setScreen("chat");
                }}
              />
            </div>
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

          <div
            className={screen === "chat" ? "genie-chat-layer block rounded-[1.35rem]" : "hidden"}
            style={screen === "chat" ? { position: "relative", zIndex: 1, background: "transparent" } : { display: "none" }}
          >
            <ChatPanel
              disabled={!signedIn || !sessionReady}
              incomingMessage={pendingGenieMessage}
              onIncomingConsumed={() => setPendingGenieMessage(null)}
              trackedOrder={sessionOrderId && order?.id === sessionOrderId ? order : null}
              onBusyChange={() => undefined}
              onGenieReply={(text) => {
                setLastGenieReply(text);
                if (isRefusalReply(text)) setPreview(null);
              }}
              onUserMessage={(text) => {
                lastGenieMessage.current = text;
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
            <p
              className="twiggy-panel twiggy-glass px-4 py-3 text-sm"
              role="status"
              style={{
                borderRadius: 18,
                border: `1px solid ${ROOM.line}`,
                background: ROOM.glass,
                color: ROOM.ivory,
              }}
            >
              No order yet.
            </p>
          ) : null}

          {screen === "placed" && !order ? (
            <p
              className="twiggy-panel twiggy-glass px-4 py-3 text-sm"
              role="status"
              style={{
                borderRadius: 18,
                border: `1px solid ${ROOM.line}`,
                background: ROOM.glass,
                color: ROOM.ivory,
              }}
            >
              Loading the order…
            </p>
          ) : null}
          </>
          ) : null}
        </div>
      </main>

      {signedIn ? (
      <nav
        className="twiggy-nav-bar twiggy-glass twiggy-phone-only"
        aria-label="Ordering"
        style={{
          background: ROOM.glass,
          borderTop: `1px solid ${ROOM.line}`,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        }}
      >
        <Button
          type="button"
          variant={screen === "home" ? "default" : "outline"}
          className={screen === "home" ? "twiggy-amber" : "twiggy-chip"}
          style={screen === "home" ? amberBtn : navChip}
          onClick={() => setScreen("home")}
        >
          Home
        </Button>
        <Button
          type="button"
          variant={screen === "menu" || screen === "categories" ? "default" : "outline"}
          className={screen === "menu" || screen === "categories" ? "twiggy-amber" : "twiggy-chip"}
          style={screen === "menu" || screen === "categories" ? amberBtn : navChip}
          onClick={() => setScreen("menu")}
        >
          Menu
        </Button>
        <Button
          type="button"
          variant={screen === "chat" ? "default" : "outline"}
          className={screen === "chat" ? "twiggy-amber" : "twiggy-chip"}
          style={screen === "chat" ? amberBtn : navChip}
          onClick={() => setScreen("chat")}
        >
          Genie
        </Button>
        <Button
          type="button"
          variant={screen === "cart" ? "default" : "outline"}
          className={screen === "cart" ? "twiggy-amber" : "twiggy-chip"}
          style={screen === "cart" ? amberBtn : navChip}
          onClick={() => setScreen("cart")}
        >
          {cartStale ? "Retry" : cartCount > 0 ? `Cart · ${cartCount}` : "Cart"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="twiggy-chip"
          style={navChip}
          onClick={() => openProfile()}
        >
          Profile
        </Button>
      </nav>
      ) : null}
        </>
      )}
    </div>
  );
}
