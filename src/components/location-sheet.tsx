"use client";

import { useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { MapPin } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api, formatApiError, normalizeUser } from "@/components/genie/api";
import { CITIES, type UserProfile } from "@/components/genie/types";

export const LOCATION_LOOK = {
  cream: "#F4EFE6",
  card: "#FFF9F2",
  brown: "#241C17",
  saffron: "#D4683A",
  muted: "#6B5348",
  line: "color-mix(in srgb, #241C17 14%, #F4EFE6)",
} as const;

export const LOCATION_FONT =
  'var(--font-outfit), Outfit, ui-sans-serif, system-ui, sans-serif';
export const LOCATION_HEADING =
  'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';

export const CITY_PINS: Record<(typeof CITIES)[number], { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871 },
  Mumbai: { lat: 19.05897, lng: 72.87822 },
  Delhi: { lat: 28.62248, lng: 77.21457 },
  Hyderabad: { lat: 17.38923, lng: 78.48036 },
  Chennai: { lat: 13.06893, lng: 80.27467 },
  Pune: { lat: 18.51159, lng: 73.87447 },
};

export type LocatedUser = UserProfile & {
  lat?: number;
  lng?: number;
};

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asFinite(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function isCity(value: string | undefined): value is (typeof CITIES)[number] {
  return Boolean(value && (CITIES as readonly string[]).includes(value));
}

export function cityPin(city: string | undefined) {
  return isCity(city) ? CITY_PINS[city] : CITY_PINS.Bengaluru;
}

export function readUserPin(user: UserProfile): { lat: number; lng: number } | null {
  const rec = user as LocatedUser;
  const lat = asFinite(rec.lat);
  const lng = asFinite(rec.lng);
  if (lat == null || lng == null) return null;
  return { lat, lng };
}

export function mergeSavedUser(
  current: UserProfile,
  body: unknown,
  patch: Partial<LocatedUser>,
): LocatedUser {
  const rec = asRecord(body);
  const raw = asRecord(rec?.user) ?? rec ?? {};
  const normalized = normalizeUser(body);
  const lat = asFinite(raw.lat) ?? asFinite(patch.lat) ?? readUserPin(current)?.lat ?? undefined;
  const lng = asFinite(raw.lng) ?? asFinite(patch.lng) ?? readUserPin(current)?.lng ?? undefined;
  return {
    ...current,
    ...normalized,
    ...patch,
    lat,
    lng,
  };
}

function parsePinInput(latText: string, lngText: string): { lat: number; lng: number } | null {
  if (!latText.trim() && !lngText.trim()) return null;
  const lat = Number(latText);
  const lng = Number(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function pinLabel(pin: { lat: number; lng: number } | null, city: string) {
  if (!pin) return `${city} pin`;
  const fallback = cityPin(city);
  if (Math.abs(pin.lat - fallback.lat) < 0.00002 && Math.abs(pin.lng - fallback.lng) < 0.00002) {
    return `${city} pin`;
  }
  return `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`;
}

function subscribeDesktop(onStoreChange: () => void) {
  const mq = window.matchMedia("(min-width: 768px)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function desktopSnapshot() {
  return window.matchMedia("(min-width: 768px)").matches;
}

function useDesktop() {
  return useSyncExternalStore(subscribeDesktop, desktopSnapshot, () => false);
}

function locationFormKey(user: UserProfile) {
  const pin = readUserPin(user);
  return `${user.city ?? ""}|${user.address ?? ""}|${pin?.lat ?? ""}|${pin?.lng ?? ""}`;
}

export function LocationSheet({
  open,
  onOpenChange,
  user,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserProfile;
  onSaved: (user: UserProfile) => void;
}) {
  const desktop = useDesktop();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        showCloseButton={false}
        className="gap-0 overflow-y-auto p-0"
        style={{
          background: LOCATION_LOOK.cream,
          color: LOCATION_LOOK.brown,
          fontFamily: LOCATION_FONT,
          maxHeight: desktop ? "100dvh" : "92dvh",
          width: desktop ? "min(26rem, 100vw)" : "100%",
          borderColor: LOCATION_LOOK.line,
        }}
      >
        <LocationSheetForm
          key={open ? locationFormKey(user) : "closed"}
          user={user}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      </SheetContent>
    </Sheet>
  );
}

function LocationSheetForm({
  user,
  onOpenChange,
  onSaved,
}: {
  user: UserProfile;
  onOpenChange: (open: boolean) => void;
  onSaved: (user: UserProfile) => void;
}) {
  const savedCity = isCity(user.city) ? user.city : "Bengaluru";
  const savedAddress = user.address ?? "";
  const savedPin = readUserPin(user) ?? cityPin(savedCity);

  const [city, setCity] = useState(savedCity);
  const [address, setAddress] = useState(savedAddress);
  const [latText, setLatText] = useState(String(savedPin.lat));
  const [lngText, setLngText] = useState(String(savedPin.lng));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const draftPin = useMemo(() => parsePinInput(latText, lngText), [latText, lngText]);
  const pinEmpty = !latText.trim() && !lngText.trim();
  const pinInvalid = !pinEmpty && !draftPin;

  function chooseCity(next: (typeof CITIES)[number]) {
    setCity(next);
    const pin = CITY_PINS[next];
    setLatText(String(pin.lat));
    setLngText(String(pin.lng));
    setConfirming(false);
    setError(null);
  }

  function useCityPin() {
    const pin = CITY_PINS[city];
    setLatText(String(pin.lat));
    setLngText(String(pin.lng));
    setConfirming(false);
  }

  function useMyLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError("Location unavailable");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatText(pos.coords.latitude.toFixed(5));
        setLngText(pos.coords.longitude.toFixed(5));
        setConfirming(false);
      },
      () => setError("Location blocked"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function requestSave() {
    if (pinInvalid) {
      setError("Pin needs lat and lng");
      return;
    }
    setError(null);
    setConfirming(true);
  }

  async function confirmSave() {
    const pin = draftPin ?? CITY_PINS[city];
    const nextAddress = address.trim();
    setBusy(true);
    setError(null);
    try {
      const body = await api("/api/me", {
        method: "PATCH",
        body: JSON.stringify({
          city,
          address: nextAddress,
          lat: pin.lat,
          lng: pin.lng,
        }),
      });
      onSaved(
        mergeSavedUser(user, body, {
          city,
          address: nextAddress,
          lat: pin.lat,
          lng: pin.lng,
        }),
      );
      onOpenChange(false);
    } catch (err) {
      setError(formatApiError(err, "PATCH /api/me"));
    } finally {
      setBusy(false);
    }
  }

  const fieldStyle: CSSProperties = {
    ...tap,
    width: "100%",
    borderRadius: 14,
    border: `1px solid ${LOCATION_LOOK.line}`,
    background: LOCATION_LOOK.card,
    color: LOCATION_LOOK.brown,
    padding: "0 12px",
    fontFamily: LOCATION_FONT,
    fontSize: 16,
  };

  return (
    <>
        <SheetHeader className="gap-1 px-4 pt-4 pb-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle
                className="text-[1.65rem] leading-none"
                style={{ fontFamily: LOCATION_HEADING, color: LOCATION_LOOK.brown }}
              >
                Delivery location
              </SheetTitle>
              <SheetDescription className="sr-only">
                City, address, and delivery pin
              </SheetDescription>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close"
              style={{
                ...tap,
                borderRadius: 999,
                border: `1px solid ${LOCATION_LOOK.line}`,
                background: LOCATION_LOOK.card,
                color: LOCATION_LOOK.brown,
                fontFamily: LOCATION_FONT,
                fontWeight: 600,
              }}
            >
              Close
            </button>
          </div>
        </SheetHeader>

        <div className="grid gap-4 px-4 pb-6">
          <fieldset className="grid gap-2">
            <legend
              className="text-sm font-semibold"
              style={{ color: LOCATION_LOOK.brown, fontFamily: LOCATION_FONT }}
            >
              City
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {CITIES.map((item) => {
                const selected = city === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => chooseCity(item)}
                    aria-pressed={selected}
                    style={{
                      ...tap,
                      borderRadius: 14,
                      border: selected
                        ? `2px solid ${LOCATION_LOOK.saffron}`
                        : `1px solid ${LOCATION_LOOK.line}`,
                      background: selected ? LOCATION_LOOK.saffron : LOCATION_LOOK.card,
                      color: selected ? LOCATION_LOOK.card : LOCATION_LOOK.brown,
                      fontFamily: LOCATION_FONT,
                      fontWeight: 600,
                    }}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="grid gap-1.5">
            <span className="text-sm font-semibold">Address</span>
            <input
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                setConfirming(false);
              }}
              placeholder="Flat, street, landmark"
              autoComplete="street-address"
              style={fieldStyle}
            />
          </label>

          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Delivery pin</span>
              <span className="inline-flex items-center gap-1 text-sm" style={{ color: LOCATION_LOOK.muted }}>
                <MapPin size={16} aria-hidden />
                {pinLabel(draftPin, city)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1">
                <span className="text-xs font-medium" style={{ color: LOCATION_LOOK.muted }}>
                  Lat
                </span>
                <input
                  inputMode="decimal"
                  value={latText}
                  onChange={(event) => {
                    setLatText(event.target.value);
                    setConfirming(false);
                  }}
                  style={fieldStyle}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs font-medium" style={{ color: LOCATION_LOOK.muted }}>
                  Lng
                </span>
                <input
                  inputMode="decimal"
                  value={lngText}
                  onChange={(event) => {
                    setLngText(event.target.value);
                    setConfirming(false);
                  }}
                  style={fieldStyle}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={useCityPin}
                style={{
                  ...tap,
                  borderRadius: 14,
                  border: `1px solid ${LOCATION_LOOK.line}`,
                  background: LOCATION_LOOK.card,
                  color: LOCATION_LOOK.brown,
                  fontFamily: LOCATION_FONT,
                  fontWeight: 600,
                }}
              >
                City pin
              </button>
              <button
                type="button"
                onClick={useMyLocation}
                style={{
                  ...tap,
                  borderRadius: 14,
                  border: `1px solid ${LOCATION_LOOK.line}`,
                  background: LOCATION_LOOK.card,
                  color: LOCATION_LOOK.brown,
                  fontFamily: LOCATION_FONT,
                  fontWeight: 600,
                }}
              >
                My location
              </button>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl px-3 py-2 text-sm"
              style={{ background: "#F8E4D8", color: LOCATION_LOOK.brown }}
            >
              {error}
            </p>
          ) : null}

          {confirming ? (
            <div
              className="grid gap-3 rounded-2xl p-3"
              style={{ background: LOCATION_LOOK.card, border: `1px solid ${LOCATION_LOOK.line}` }}
            >
              <p className="text-base font-semibold" style={{ fontFamily: LOCATION_HEADING }}>
                Save {city}
                {address.trim() ? ` · ${address.trim()}` : ""}?
              </p>
              <p className="text-sm" style={{ color: LOCATION_LOOK.muted }}>
                Pin {pinLabel(draftPin ?? CITY_PINS[city], city)}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={busy}
                  style={{
                    ...tap,
                    borderRadius: 14,
                    border: `1px solid ${LOCATION_LOOK.line}`,
                    background: LOCATION_LOOK.cream,
                    color: LOCATION_LOOK.brown,
                    fontFamily: LOCATION_FONT,
                    fontWeight: 600,
                  }}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => void confirmSave()}
                  disabled={busy}
                  style={{
                    ...tap,
                    borderRadius: 14,
                    border: "none",
                    background: LOCATION_LOOK.saffron,
                    color: LOCATION_LOOK.card,
                    fontFamily: LOCATION_FONT,
                    fontWeight: 700,
                  }}
                >
                  {busy ? "Saving…" : "Confirm"}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={requestSave}
              style={{
                ...tap,
                width: "100%",
                borderRadius: 14,
                border: "none",
                background: LOCATION_LOOK.saffron,
                color: LOCATION_LOOK.card,
                fontFamily: LOCATION_FONT,
                fontWeight: 700,
              }}
            >
              Save location
            </button>
          )}
        </div>
    </>
  );
}
