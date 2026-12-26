"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ALLERGENS,
  CITIES,
  DIETS,
  type UserProfile,
} from "@/components/genie/types";
import { api, extractToken, formatApiError, normalizeUser, setStoredToken } from "@/components/genie/api";

type AuthPanelProps = {
  onAuthed: (user: UserProfile) => void;
};

export function AuthPanel({ onAuthed }: AuthPanelProps) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [diet, setDiet] = useState("veg");
  const [city, setCity] = useState("Bengaluru");
  const [budget, setBudget] = useState("400");
  const [allergens, setAllergens] = useState<string[]>(["peanut"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleAllergen(value: string) {
    setAllergens((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  async function submitLogin(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const token = extractToken(body);
      if (token) setStoredToken(token);
      onAuthed(normalizeUser(body));
    } catch (err) {
      setError(formatApiError(err, "POST /api/auth/login"));
    } finally {
      setBusy(false);
    }
  }

  async function submitSignup(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = await api("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          name,
          diet,
          allergens,
          city,
          budget: Number(budget),
        }),
      });
      const token = extractToken(body);
      if (token) setStoredToken(token);
      if (token || normalizeUser(body).email) {
        onAuthed(normalizeUser(body));
        return;
      }
      const loginBody = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const loginToken = extractToken(loginBody);
      if (loginToken) setStoredToken(loginToken);
      onAuthed(normalizeUser(loginBody));
    } catch (err) {
      setError(formatApiError(err, "POST /api/auth/signup"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="twiggy-panel twiggy-auth w-full max-w-md">
      <CardHeader className="gap-2">
        <p className="twiggy-kicker text-[#A7793D]">Guest card</p>
        <CardTitle className="font-heading text-3xl max-md:text-2xl">Sign in to order</CardTitle>
        <CardDescription className="max-md:hidden">
          Login stays available even if the dining room is still loading.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={mode} onValueChange={(value) => setMode(String(value))}>
          <TabsList className="w-full">
            <TabsTrigger value="login">Log in</TabsTrigger>
            <TabsTrigger value="signup">Sign up</TabsTrigger>
          </TabsList>
          <TabsContent value="login">
            <form className="mt-4 grid gap-4 max-md:mt-3 max-md:gap-3" onSubmit={submitLogin}>
              <div className="grid gap-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={busy} className="h-11">
                {busy ? "Signing in…" : "Log in"}
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="signup">
            <form className="mt-4 grid gap-4" onSubmit={submitSignup}>
              <div className="grid gap-1.5">
                <Label htmlFor="signup-name">Name</Label>
                <Input
                  id="signup-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="signup-email">Email</Label>
                <Input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="signup-password">Password</Label>
                <Input
                  id="signup-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="signup-diet">Diet</Label>
                  <select
                    id="signup-diet"
                    className="twiggy-select"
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
                  <Label htmlFor="signup-city">City</Label>
                  <select
                    id="signup-city"
                    className="twiggy-select"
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
                <Label htmlFor="signup-budget">Budget (₹)</Label>
                <Input
                  id="signup-budget"
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                  required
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
              <Button type="submit" disabled={busy} className="h-11">
                {busy ? "Creating account…" : "Create account"}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
        {error ? (
          <p className="twiggy-alert mt-3 px-3 py-2 text-sm" role="alert">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
