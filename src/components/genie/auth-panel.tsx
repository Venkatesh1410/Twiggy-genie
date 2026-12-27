"use client";

import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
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

const DEMO_EMAIL = "demo@twiggy.local";
const DEMO_PASSWORD = "twiggy-demo";

const ROOM = {
  stone: "#1A1410",
  ivory: "#F6EFE4",
  muted: "#C4B2A0",
  amber: "#E8A04A",
  glass: "color-mix(in srgb, #1A1410 58%, transparent)",
  field: "color-mix(in srgb, #F6EFE4 10%, #1A1410)",
  line: "color-mix(in srgb, #E8A04A 34%, #1A1410)",
} as const;

const UI =
  'var(--font-outfit), Outfit, ui-sans-serif, system-ui, sans-serif';
const HEADING =
  'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
};

const fieldStyle: CSSProperties = {
  ...tap,
  width: "100%",
  height: 48,
  borderRadius: 16,
  border: `1px solid ${ROOM.line}`,
  background: ROOM.field,
  color: ROOM.ivory,
  padding: "0 14px",
  fontFamily: UI,
  fontSize: 16,
};

const labelStyle: CSSProperties = {
  color: ROOM.ivory,
  fontFamily: UI,
  fontSize: "0.95rem",
  fontWeight: 600,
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

  async function loginWith(nextEmail: string, nextPassword: string) {
    setBusy(true);
    setError(null);
    try {
      const body = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: nextEmail, password: nextPassword }),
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

  async function submitLogin(event: React.FormEvent) {
    event.preventDefault();
    await loginWith(email, password);
  }

  async function submitDemo() {
    setMode("login");
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    await loginWith(DEMO_EMAIL, DEMO_PASSWORD);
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
    <div
      className="twiggy-glass twiggy-panel twiggy-auth twiggy-entry-login w-full"
      style={{
        width: "100%",
        maxWidth: "26.5rem",
        marginInline: "auto",
        padding: "1.15rem 1.15rem 1.25rem",
        borderRadius: "1.75rem",
        border: `1px solid ${ROOM.line}`,
        background: ROOM.glass,
        color: ROOM.ivory,
        backdropFilter: "blur(22px)",
        WebkitBackdropFilter: "blur(22px)",
        boxShadow: "0 24px 60px rgb(10 7 5 / 38%)",
        fontFamily: UI,
      }}
    >
      <div className="grid gap-1" style={{ marginBottom: "0.85rem" }}>
        <h2
          style={{
            margin: 0,
            fontFamily: HEADING,
            fontSize: "1.85rem",
            lineHeight: 1.05,
            letterSpacing: "-0.03em",
            color: ROOM.ivory,
          }}
        >
          {mode === "signup" ? "Sign up" : "Log in"}
        </h2>
      </div>
      <Tabs value={mode} onValueChange={(value) => setMode(String(value))}>
        <TabsList
          className="w-full"
          style={{
            display: "flex",
            width: "100%",
            minHeight: 48,
            background: "color-mix(in srgb, #F6EFE4 8%, #1A1410)",
            border: `1px solid ${ROOM.line}`,
            borderRadius: 999,
          }}
        >
          <TabsTrigger
            value="login"
            style={{
              ...tap,
              color: ROOM.ivory,
              fontFamily: UI,
              fontWeight: 600,
            }}
          >
            Log in
          </TabsTrigger>
          <TabsTrigger
            value="signup"
            style={{
              ...tap,
              color: ROOM.ivory,
              fontFamily: UI,
              fontWeight: 600,
            }}
          >
            Sign up
          </TabsTrigger>
        </TabsList>
        <TabsContent value="login">
          <form
            className="mt-4 grid gap-3"
            onSubmit={submitLogin}
            style={{ display: "grid", gap: 12, marginTop: 16 }}
          >
            <div className="grid gap-1.5" style={{ display: "grid", gap: 6 }}>
              <Label htmlFor="login-email" style={labelStyle}>
                Email
              </Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                style={fieldStyle}
              />
            </div>
            <div className="grid gap-1.5" style={{ display: "grid", gap: 6 }}>
              <Label htmlFor="login-password" style={labelStyle}>
                Password
              </Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                style={fieldStyle}
              />
            </div>
            <Button
              type="submit"
              disabled={busy}
              className="twiggy-amber h-12 w-full"
              style={{
                ...tap,
                display: "flex",
                width: "100%",
                height: 48,
                borderRadius: 999,
                border: "none",
                background: ROOM.amber,
                color: ROOM.stone,
                fontFamily: UI,
                fontWeight: 700,
                fontSize: "1rem",
              }}
            >
              {busy ? "Signing in…" : "Log in"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="h-12 w-full"
              onClick={() => void submitDemo()}
              style={{
                ...tap,
                display: "flex",
                width: "100%",
                height: 48,
                borderRadius: 999,
                border: `1px solid ${ROOM.line}`,
                background: "transparent",
                color: ROOM.ivory,
                fontFamily: UI,
                fontWeight: 600,
                fontSize: "1rem",
              }}
            >
              {busy ? "Signing in…" : "Demo login"}
            </Button>
            <p
              style={{
                margin: 0,
                color: ROOM.muted,
                fontFamily: UI,
                fontSize: "0.95rem",
              }}
            >
              Demo: {DEMO_EMAIL} / {DEMO_PASSWORD}
            </p>
          </form>
        </TabsContent>
        <TabsContent value="signup">
          <form
            className="mt-4 grid gap-3"
            onSubmit={submitSignup}
            style={{ display: "grid", gap: 12, marginTop: 16 }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="signup-name" style={labelStyle}>
                Name
              </Label>
              <Input
                id="signup-name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                style={fieldStyle}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="signup-email" style={labelStyle}>
                Email
              </Label>
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                style={fieldStyle}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="signup-password" style={labelStyle}>
                Password
              </Label>
              <Input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                style={fieldStyle}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1.5">
                <Label htmlFor="signup-diet" style={labelStyle}>
                  Diet
                </Label>
                <select
                  id="signup-diet"
                  className="twiggy-select"
                  value={diet}
                  onChange={(event) => setDiet(event.target.value)}
                  style={fieldStyle}
                >
                  {DIETS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="signup-city" style={labelStyle}>
                  City
                </Label>
                <select
                  id="signup-city"
                  className="twiggy-select"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  style={fieldStyle}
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
              <Label htmlFor="signup-budget" style={labelStyle}>
                Budget (₹)
              </Label>
              <Input
                id="signup-budget"
                type="number"
                min={50}
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
                required
                style={fieldStyle}
              />
            </div>
            <fieldset className="grid gap-1.5">
              <legend style={{ ...labelStyle, padding: 0 }}>Allergens</legend>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {ALLERGENS.map((item) => (
                  <label
                    key={item}
                    className="flex min-h-11 min-w-11 items-center gap-2"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      minHeight: 44,
                      minWidth: 44,
                      padding: "0 10px",
                      borderRadius: 999,
                      border: `1px solid ${ROOM.line}`,
                      color: ROOM.ivory,
                      fontFamily: UI,
                      fontSize: "0.95rem",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={allergens.includes(item)}
                      onChange={() => toggleAllergen(item)}
                      style={{ width: 18, height: 18, accentColor: ROOM.amber }}
                    />
                    {item.replace("_", " ")}
                  </label>
                ))}
              </div>
            </fieldset>
            <Button
              type="submit"
              disabled={busy}
              className="twiggy-amber h-12 w-full"
              style={{
                ...tap,
                display: "flex",
                width: "100%",
                height: 48,
                borderRadius: 999,
                border: "none",
                background: ROOM.amber,
                color: ROOM.stone,
                fontFamily: UI,
                fontWeight: 700,
                fontSize: "1rem",
              }}
            >
              {busy ? "Creating account…" : "Create account"}
            </Button>
          </form>
        </TabsContent>
      </Tabs>
      {busy ? (
        <p className="mt-3" role="status" style={{ color: ROOM.muted, fontSize: "0.95rem" }}>
          {mode === "signup" ? "Creating your account…" : "Signing you in…"}
        </p>
      ) : null}
      {error ? (
        <p
          className="twiggy-alert mt-3 px-3 py-2"
          role="alert"
          style={{
            borderRadius: 14,
            background: "color-mix(in srgb, #E8A04A 18%, #1A1410)",
            color: ROOM.ivory,
            fontSize: "0.95rem",
          }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
