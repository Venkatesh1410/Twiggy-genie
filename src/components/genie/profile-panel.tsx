"use client";

import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  LOCATION_LOOK,
  isCity,
  mergeSavedUser,
  readUserPin,
} from "@/components/location-sheet";

const tap: CSSProperties = { minHeight: 44, minWidth: 44 };

export function ProfilePanel({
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-md"
        style={{
          background: LOCATION_LOOK.card,
          color: LOCATION_LOOK.brown,
          fontFamily: LOCATION_FONT,
          border: `1px solid ${LOCATION_LOOK.line}`,
        }}
      >
        <ProfileForm
          key={
            open
              ? `${user.city ?? ""}|${user.address ?? ""}|${user.name ?? ""}|${user.diet ?? ""}|${user.budget ?? ""}|${(user.allergens ?? []).join(",")}`
              : "closed"
          }
          user={user}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      </DialogContent>
    </Dialog>
  );
}

function ProfileForm({
  user,
  onOpenChange,
  onSaved,
}: {
  user: UserProfile;
  onOpenChange: (open: boolean) => void;
  onSaved: (user: UserProfile) => void;
}) {
  const [diet, setDiet] = useState(user.diet ?? "veg");
  const [city, setCity] = useState(user.city ?? "Bengaluru");
  const [budget, setBudget] = useState(String(user.budget ?? 400));
  const [address, setAddress] = useState(user.address ?? "");
  const [name, setName] = useState(user.name ?? "");
  const [allergens, setAllergens] = useState<string[]>(user.allergens ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evalNote, setEvalNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  function toggleAllergen(value: string) {
    setAllergens((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  const cityChanged = (city || "") !== (user.city ?? "Bengaluru");
  const addressChanged = address.trim() !== (user.address ?? "").trim();
  const locationChanged = cityChanged || addressChanged;

  async function persist() {
    setBusy(true);
    setError(null);
    const nextCity = isCity(city) ? city : "Bengaluru";
    const nextAddress = address.trim();
    const pin = cityChanged ? CITY_PINS[nextCity] : readUserPin(user);
    const payload: Record<string, unknown> = {
      name,
      diet,
      allergens,
      city: nextCity,
      budget: Number(budget),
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
          name,
          diet,
          allergens,
          city: nextCity,
          budget: Number(budget),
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

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (locationChanged && !confirming) {
      setConfirming(true);
      setError(null);
      return;
    }
    await persist();
  }

  async function requestEvalToken() {
    setEvalNote(null);
    setError(null);
    try {
      const body = await api<{ token?: string }>("/api/eval/token", {
        method: "POST",
        body: JSON.stringify({
          diet,
          allergens,
          city,
          budget: Number(budget),
        }),
      });
      setEvalNote(body?.token ? "Eval token issued for this profile." : "Eval endpoint replied without a token.");
    } catch (err) {
      setError(formatApiError(err, "POST /api/eval/token"));
    }
  }

  const selectStyle: CSSProperties = {
    ...tap,
    width: "100%",
    borderRadius: 14,
    border: `1px solid ${LOCATION_LOOK.line}`,
    background: LOCATION_LOOK.card,
    color: LOCATION_LOOK.brown,
    padding: "0 10px",
    fontFamily: LOCATION_FONT,
    fontSize: 16,
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle
          className="text-3xl font-bold tracking-tight"
          style={{ fontFamily: LOCATION_HEADING, color: LOCATION_LOOK.brown }}
        >
          Your profile
        </DialogTitle>
        <DialogDescription style={{ color: LOCATION_LOOK.muted }}>
          Diet, allergens, city, budget, and address.
        </DialogDescription>
      </DialogHeader>
      <form className="grid gap-3" onSubmit={save}>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-name">Name</Label>
          <Input
            id="profile-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            style={{ ...tap, background: LOCATION_LOOK.cream, color: LOCATION_LOOK.brown }}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="profile-diet">Diet</Label>
            <select
              id="profile-diet"
              value={diet}
              onChange={(event) => setDiet(event.target.value)}
              style={selectStyle}
            >
              {DIETS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-city">City</Label>
            <select
              id="profile-city"
              value={city}
              onChange={(event) => {
                setCity(event.target.value);
                setConfirming(false);
              }}
              style={selectStyle}
            >
              {CITIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-budget">Budget (₹)</Label>
          <Input
            id="profile-budget"
            type="number"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            style={{ ...tap, background: LOCATION_LOOK.cream, color: LOCATION_LOOK.brown }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-address">Address</Label>
          <Input
            id="profile-address"
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
              setConfirming(false);
            }}
            placeholder="Flat, street, landmark"
            style={{ ...tap, background: LOCATION_LOOK.cream, color: LOCATION_LOOK.brown }}
          />
        </div>
        <fieldset className="grid gap-1.5">
          <legend className="text-sm font-medium">Allergens</legend>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((item) => (
              <label
                key={item}
                className="flex items-center gap-2 text-sm"
                style={{ ...tap, paddingInline: 4 }}
              >
                <input
                  type="checkbox"
                  checked={allergens.includes(item)}
                  onChange={() => toggleAllergen(item)}
                  style={{ width: 18, height: 18 }}
                />
                {item.replace("_", " ")}
              </label>
            ))}
          </div>
        </fieldset>
        {confirming ? (
          <div
            className="grid gap-2 rounded-2xl p-3"
            style={{ background: LOCATION_LOOK.cream, border: `1px solid ${LOCATION_LOOK.line}` }}
          >
            <p className="text-base font-semibold" style={{ fontFamily: LOCATION_HEADING }}>
              Save {city}
              {address.trim() ? ` · ${address.trim()}` : ""}?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11"
                onClick={() => setConfirming(false)}
                disabled={busy}
              >
                Back
              </Button>
              <Button type="submit" className="h-11" disabled={busy}>
                {busy ? "Saving…" : "Confirm"}
              </Button>
            </div>
          </div>
        ) : null}
        {error ? (
          <p className="rounded-xl px-3 py-2 text-sm" role="alert" style={{ background: "#F8E4D8" }}>
            {error}
          </p>
        ) : null}
        {evalNote ? <p className="text-sm" style={{ color: LOCATION_LOOK.muted }}>{evalNote}</p> : null}
        <div className="flex flex-wrap gap-2">
          {confirming ? null : (
            <Button type="submit" className="h-11" disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </Button>
          )}
          <Button type="button" variant="outline" className="h-11" onClick={requestEvalToken}>
            Request eval token
          </Button>
        </div>
      </form>
    </>
  );
}
