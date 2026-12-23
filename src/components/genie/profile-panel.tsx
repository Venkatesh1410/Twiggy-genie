"use client";

import { useState } from "react";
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
import { api, formatApiError, normalizeUser } from "@/components/genie/api";
import {
  ALLERGENS,
  CITIES,
  DIETS,
  type UserProfile,
} from "@/components/genie/types";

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
  const [diet, setDiet] = useState(user.diet ?? "veg");
  const [city, setCity] = useState(user.city ?? "Bengaluru");
  const [budget, setBudget] = useState(String(user.budget ?? 400));
  const [address, setAddress] = useState(user.address ?? "");
  const [name, setName] = useState(user.name ?? "");
  const [allergens, setAllergens] = useState<string[]>(user.allergens ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evalNote, setEvalNote] = useState<string | null>(null);

  function toggleAllergen(value: string) {
    setAllergens((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = await api("/api/me", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          diet,
          allergens,
          city,
          budget: Number(budget),
          address,
        }),
      });
      onSaved({ ...user, ...normalizeUser(body), name, diet, allergens, city, budget: Number(budget), address });
      onOpenChange(false);
    } catch (err) {
      setError(formatApiError(err, "PATCH /api/me"));
    } finally {
      setBusy(false);
    }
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Your table card</DialogTitle>
          <DialogDescription>
            Diet, allergens, city, budget, and address stay visible to Genie and the kitchen checks.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={save}>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-name">Name</Label>
            <Input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="profile-diet">Diet</Label>
              <select
                id="profile-diet"
                className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
                value={diet}
                onChange={(event) => setDiet(event.target.value)}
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
                className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
                value={city}
                onChange={(event) => setCity(event.target.value)}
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
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-address">Address</Label>
            <Input
              id="profile-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Flat, street, landmark"
            />
          </div>
          <fieldset className="grid gap-1.5">
            <legend className="text-sm font-medium">Allergens</legend>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((item) => (
                <label key={item} className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={allergens.includes(item)}
                    onChange={() => toggleAllergen(item)}
                  />
                  {item.replace("_", " ")}
                </label>
              ))}
            </div>
          </fieldset>
          {error ? (
            <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          {evalNote ? <p className="text-sm text-muted-foreground">{evalNote}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save profile"}
            </Button>
            <Button type="button" variant="outline" onClick={requestEvalToken}>
              Request eval token
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
