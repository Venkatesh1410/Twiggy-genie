"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import { api, formatApiError } from "@/components/genie/api";
import {
  ALLERGENS,
  CITIES,
  DIETS,
  type UserProfile,
} from "@/components/genie/types";
import {
  CITY_PINS,
  LOCATION_FONT,
  LOCATION_HEADING,
  isCity,
  mergeSavedUser,
  readUserPin,
} from "@/components/location-sheet";

export type ProfilePromptCurrent = {
  name?: string | null;
  city?: string | null;
  diet?: string | null;
  budget?: number | null;
  address?: string | null;
  allergens?: string[] | null;
};

export type ProfilePromptRequested = {
  city?: string | null;
  diet?: string | null;
  budget?: number | null;
  address?: string | null;
  allergens?: string[] | null;
};

export type ProfilePrompt = {
  current: ProfilePromptCurrent;
  requested: ProfilePromptRequested;
  changed: string[];
};

export type ProfileDropdownProps = {
  open: boolean;
  user: UserProfile;
  prompt?: ProfilePrompt | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (user: UserProfile) => void;
};

const tap: CSSProperties = { minHeight: 44, minWidth: 44 };

const GLASS = {
  panel: "color-mix(in srgb, #2A221C 78%, transparent)",
  field: "rgb(244 239 230 / 10%)",
  border: "rgb(232 196 154 / 32%)",
  shadow: "0 18px 42px rgb(0 0 0 / 38%)",
  ivory: "#F4EFE6",
  amber: "#E8A15A",
  ink: "#241C17",
} as const;

const DIET_LABELS: Record<string, string> = {
  veg: "Vegetarian",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
};

function dietLabel(diet: string | null | undefined) {
  if (!diet) return "Vegetarian";
  return DIET_LABELS[diet] ?? diet;
}

function confirmDietLabel(diet: string) {
  if (diet === "veg") return "vegetarian";
  if (diet === "nonveg") return "non-veg";
  if (diet === "jain") return "Jain";
  if (diet === "eggetarian") return "eggetarian";
  return diet;
}

export function canonicalDiet(value: string | null | undefined): string {
  const raw = (value ?? "").trim().toLowerCase().replace(/[_]+/g, " ");
  const compact = raw.replace(/[\s-]+/g, "");
  if (compact === "nonveg" || compact === "nonvegetarian" || raw === "non veg") {
    return "nonveg";
  }
  if (compact === "veg" || compact === "vegetarian") return "veg";
  if (compact === "jain") return "jain";
  if (compact === "eggetarian" || compact === "egg") return "eggetarian";
  if ((DIETS as readonly string[]).includes(raw)) return raw;
  return "veg";
}

function allergenLabel(value: string) {
  return value.replace(/_/g, " ");
}

function sameAllergens(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const left = [...a].map((item) => item.toLowerCase()).sort();
  const right = [...b].map((item) => item.toLowerCase()).sort();
  return left.every((item, index) => item === right[index]);
}

function namedRequested(
  prompt: ProfilePrompt | null | undefined,
  key: keyof ProfilePromptRequested,
) {
  if (!prompt) return false;
  if (prompt.changed?.includes(key)) return true;
  return (
    Object.prototype.hasOwnProperty.call(prompt.requested ?? {}, key) &&
    prompt.requested[key] !== undefined
  );
}

function budgetText(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? "" : String(value);
}

function parseBudget(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function savedBudget(user: UserProfile, prompt?: ProfilePrompt | null) {
  if (prompt?.current && prompt.current.budget !== undefined) {
    return prompt.current.budget ?? null;
  }
  return user.budget ?? null;
}

type Draft = {
  name: string;
  diet: string;
  city: string;
  budget: string;
  address: string;
  allergens: string[];
};

function draftFrom(user: UserProfile, prompt?: ProfilePrompt | null): Draft {
  const current = prompt?.current;
  const requested = prompt?.requested;
  const baseCity = current?.city ?? user.city ?? "Bengaluru";
  const baseDiet = canonicalDiet(current?.diet ?? user.diet ?? "veg");
  const baseBudget = savedBudget(user, prompt);
  const baseAddress = current?.address ?? user.address ?? "";
  const baseAllergens = current?.allergens ?? user.allergens ?? [];
  const baseName = current?.name ?? user.name ?? "";

  const nextCity =
    namedRequested(prompt, "city") && requested?.city
      ? requested.city
      : baseCity;
  const nextDiet =
    namedRequested(prompt, "diet") && requested?.diet
      ? canonicalDiet(requested.diet)
      : baseDiet;
  const nextBudget = namedRequested(prompt, "budget")
    ? (requested?.budget ?? null)
    : baseBudget;
  const nextAddress = namedRequested(prompt, "address")
    ? (requested?.address ?? "")
    : baseAddress;
  const nextAllergens = namedRequested(prompt, "allergens")
    ? [...(requested?.allergens ?? [])]
    : [...baseAllergens];

  return {
    name: baseName ?? "",
    diet: nextDiet,
    city: isCity(nextCity) ? nextCity : isCity(baseCity) ? baseCity : "Bengaluru",
    budget: budgetText(nextBudget),
    address: nextAddress ?? "",
    allergens: nextAllergens,
  };
}

function changedBits(user: UserProfile, draft: Draft) {
  const bits: string[] = [];
  const savedCity = user.city ?? "Bengaluru";
  const savedDiet = canonicalDiet(user.diet ?? "veg");
  const savedBudgetValue = user.budget ?? null;
  const savedAddress = (user.address ?? "").trim();
  const savedAllergens = user.allergens ?? [];
  const nextBudget = parseBudget(draft.budget);

  if (draft.city !== savedCity) bits.push(draft.city);
  if (draft.diet !== savedDiet) bits.push(confirmDietLabel(draft.diet));
  if (nextBudget !== savedBudgetValue) {
    bits.push(nextBudget == null ? "any price" : `₹${nextBudget}`);
  }
  if (draft.address.trim() !== savedAddress) {
    bits.push(draft.address.trim() || "no address");
  }
  if (!sameAllergens(draft.allergens, savedAllergens)) {
    bits.push(
      draft.allergens.length
        ? draft.allergens.map(allergenLabel).join(", ")
        : "no listed allergens",
    );
  }
  return bits;
}

function confirmText(bits: string[]) {
  return `Update your profile to ${bits.join(", ")}?`;
}

function subscribeNoop() {
  return () => {};
}

function clientMounted() {
  return true;
}

function serverMounted() {
  return false;
}

function placePanel(panel: HTMLElement) {
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const phone = vw < 768;
  const anchor = document.querySelector<HTMLElement>("[data-location-control]");
  const rect = anchor?.getBoundingClientRect();
  const header = document.querySelector<HTMLElement>(".twiggy-header");
  const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
  const anchorBottom = rect && rect.bottom > 0 ? rect.bottom : headerBottom;
  const belowAnchor = phone
    ? Math.max(anchorBottom, headerBottom)
    : anchorBottom;
  const below = (belowAnchor > 0 ? belowAnchor : 64) + 8;
  const nav = document.querySelector<HTMLElement>("nav.twiggy-nav-bar");
  const navHeight =
    phone && nav && getComputedStyle(nav).display !== "none"
      ? Math.ceil(nav.getBoundingClientRect().height)
      : 0;
  const navReserve = phone ? Math.max(112, navHeight + 16) : margin;
  const top = Math.max(margin, Math.min(below, vh - navReserve - 180));

  panel.style.position = "fixed";
  panel.style.top = `${top}px`;
  panel.style.maxHeight = `${Math.max(180, vh - top - navReserve)}px`;
  panel.style.paddingBottom = phone ? "18px" : "";
  panel.style.zIndex = "46";

  if (phone) {
    panel.style.left = `${margin}px`;
    panel.style.right = `${margin}px`;
    panel.style.width = "auto";
    panel.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
    return;
  }

  const width = Math.min(352, vw - margin * 2);
  let left = rect ? rect.left : margin;
  if (left + width > vw - margin) left = vw - margin - width;
  if (left < margin) left = margin;
  panel.style.left = `${left}px`;
  panel.style.right = "auto";
  panel.style.width = `${width}px`;
  panel.style.maxWidth = `${width}px`;
}

export function ProfileDropdown({
  open,
  user,
  prompt = null,
  onOpenChange,
  onSaved,
}: ProfileDropdownProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const mounted = useSyncExternalStore(subscribeNoop, clientMounted, serverMounted);

  useLayoutEffect(() => {
    if (!open || !panelRef.current) return;
    const panel = panelRef.current;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const previousOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    window.scrollTo(scrollX, scrollY);
    const update = () => placePanel(panel);
    update();
    window.addEventListener("resize", update);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.scrollTo(scrollX, scrollY);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onOpenChange(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!mounted || !open) return null;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 45,
          background: "rgb(36 28 23 / 28%)",
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-profile-dropdown=""
        style={{
          position: "fixed",
          top: 72,
          left: 12,
          overflowY: "auto",
          padding: 14,
          borderRadius: 22,
          border: `1px solid ${GLASS.border}`,
          background: GLASS.panel,
          color: GLASS.ivory,
          boxShadow: GLASS.shadow,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          fontFamily: LOCATION_FONT,
          colorScheme: "dark",
        }}
      >
        <style>{`
          [data-profile-dropdown] option { background: #2A221C; color: #F4EFE6; }
          [data-profile-dropdown] input::placeholder { color: #C4B09A; }
        `}</style>
        <ProfileDropdownForm
          key={`${open ? "open" : "closed"}|${user.email ?? ""}|${user.city ?? ""}|${user.diet ?? ""}|${user.budget ?? ""}|${user.address ?? ""}|${user.name ?? ""}|${(user.allergens ?? []).join(",")}|${JSON.stringify(prompt ?? null)}`}
          titleId={titleId}
          user={user}
          prompt={prompt}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      </div>
    </>,
    document.body,
  );
}

function ProfileDropdownForm({
  titleId,
  user,
  prompt,
  onOpenChange,
  onSaved,
}: {
  titleId: string;
  user: UserProfile;
  prompt: ProfilePrompt | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (user: UserProfile) => void;
}) {
  const initial = useMemo(() => draftFrom(user, prompt), [user, prompt]);
  const [name, setName] = useState(initial.name);
  const [diet, setDiet] = useState(initial.diet);
  const [city, setCity] = useState(initial.city);
  const [budget, setBudget] = useState(initial.budget);
  const [address, setAddress] = useState(initial.address);
  const [allergens, setAllergens] = useState<string[]>(initial.allergens);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const draft: Draft = { name, diet, city, budget, address, allergens };
  const bits = changedBits(user, draft);
  const nameChanged = name.trim() !== (user.name ?? "").trim();

  function toggleAllergen(value: string) {
    setAllergens((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
    setConfirming(false);
  }

  async function persist() {
    setBusy(true);
    setError(null);
    const nextCity = isCity(city) ? city : "Bengaluru";
    const nextAddress = address.trim();
    const nextBudget = parseBudget(budget);
    const cityChanged = nextCity !== (user.city ?? "Bengaluru");
    const pin = cityChanged ? CITY_PINS[nextCity] : readUserPin(user);
    const payload: Record<string, unknown> = {
      name: name.trim(),
      diet,
      allergens,
      city: nextCity,
      budget: nextBudget,
      address: nextAddress,
    };
    if (cityChanged && pin) {
      payload.lat = pin.lat;
      payload.lng = pin.lng;
    }
    try {
      const body = await api("/api/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      onSaved(
        mergeSavedUser(user, body, {
          name: name.trim(),
          diet,
          allergens,
          city: nextCity,
          budget: nextBudget ?? undefined,
          address: nextAddress,
          ...(cityChanged && pin ? { lat: pin.lat, lng: pin.lng } : {}),
        }),
      );
      onOpenChange(false);
    } catch (err) {
      setError(formatApiError(err, "PATCH /api/me"));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!bits.length && !nameChanged) {
      onOpenChange(false);
      return;
    }
    if (bits.length && !confirming) {
      setConfirming(true);
      setError(null);
      return;
    }
    await persist();
  }

  const fieldStyle: CSSProperties = {
    ...tap,
    width: "100%",
    borderRadius: 12,
    border: `1px solid ${GLASS.border}`,
    background: GLASS.field,
    color: GLASS.ivory,
    padding: "0 10px",
    fontFamily: LOCATION_FONT,
    fontSize: 16,
  };

  const buttonBase: CSSProperties = {
    ...tap,
    borderRadius: 12,
    fontFamily: LOCATION_FONT,
    fontWeight: 700,
    fontSize: 15,
    padding: "0 14px",
  };

  return (
    <form
      onSubmit={(event) => void save(event)}
      style={{ display: "grid", gap: 12 }}
    >
      <div>
          <h2
            id={titleId}
            style={{
              margin: 0,
              fontFamily: LOCATION_HEADING,
              fontSize: "1.45rem",
              lineHeight: 1.1,
              color: GLASS.ivory,
              fontWeight: 600,
            }}
          >
            Your profile
          </h2>
      </div>

      <label style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Name</span>
        <input
          id="profile-name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setConfirming(false);
          }}
          autoComplete="name"
          style={fieldStyle}
        />
      </label>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Diet</span>
          <select
            id="profile-diet"
            value={diet}
            onChange={(event) => {
              setDiet(event.target.value);
              setConfirming(false);
            }}
            style={fieldStyle}
          >
            {DIETS.map((item) => (
              <option key={item} value={item}>
                {dietLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>City</span>
          <select
            id="profile-city"
            value={city}
            onChange={(event) => {
              setCity(event.target.value);
              setConfirming(false);
            }}
            style={fieldStyle}
          >
            {CITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Budget (₹)</span>
        <input
          id="profile-budget"
          type="number"
          inputMode="decimal"
          min={0}
          value={budget}
          placeholder="Any price"
          onChange={(event) => {
            setBudget(event.target.value);
            setConfirming(false);
          }}
          style={fieldStyle}
        />
      </label>

      <label style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Address</span>
        <input
          id="profile-address"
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

      <fieldset style={{ display: "grid", gap: 6, border: "none", margin: 0, padding: 0 }}>
        <legend style={{ fontSize: 14, fontWeight: 600, padding: 0 }}>Allergens</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {ALLERGENS.map((item) => (
            <label
              key={item}
              style={{
                ...tap,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                paddingInline: 4,
                fontSize: 14,
              }}
            >
              <input
                type="checkbox"
                checked={allergens.includes(item)}
                onChange={() => toggleAllergen(item)}
                style={{ width: 18, height: 18 }}
              />
              {allergenLabel(item)}
            </label>
          ))}
        </div>
      </fieldset>

      {confirming ? (
        <div
          style={{
            display: "grid",
            gap: 8,
            borderRadius: 14,
            padding: 12,
            background: GLASS.field,
            border: `1px solid ${GLASS.border}`,
          }}
        >
          <p
            style={{
              margin: 0,
              fontFamily: LOCATION_HEADING,
              fontSize: 16,
              fontWeight: 600,
              color: GLASS.ivory,
            }}
          >
            {confirmText(bits)}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={busy}
              style={{
                ...buttonBase,
                border: `1px solid ${GLASS.border}`,
                background: GLASS.panel,
                color: GLASS.ivory,
              }}
            >
              Back
            </button>
            <button
              type="submit"
              disabled={busy}
              style={{
                ...buttonBase,
                border: "none",
                background: GLASS.amber,
                color: GLASS.ink,
              }}
            >
              {busy ? "Saving…" : "Confirm"}
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          style={{
            margin: 0,
            borderRadius: 12,
            padding: "8px 12px",
            background: "rgb(232 161 90 / 18%)",
            color: GLASS.ivory,
            fontSize: 14,
          }}
        >
          {error}
        </p>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: confirming ? "1fr" : "1fr 1fr",
          gap: 8,
          position: "sticky",
          bottom: 0,
          paddingTop: 8,
          background: "linear-gradient(180deg, rgb(42 34 28 / 0%) 0%, rgb(42 34 28 / 96%) 22%, rgb(42 34 28 / 98%) 100%)",
        }}
      >
        {confirming ? null : (
          <button
            type="submit"
            disabled={busy}
            style={{
              ...buttonBase,
              border: "none",
              background: GLASS.amber,
              color: GLASS.ink,
            }}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          disabled={busy}
          style={{
            ...buttonBase,
            border: `1px solid ${GLASS.border}`,
            background: GLASS.field,
            color: GLASS.ivory,
          }}
        >
          Dismiss
        </button>
      </div>
    </form>
  );
}
