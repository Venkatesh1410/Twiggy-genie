"use client";

import { useState, type CSSProperties } from "react";
import { AuthPanel } from "@/components/genie/auth-panel";
import type { UserProfile } from "@/components/genie/types";

const ROOM = {
  stone: "#1A1410",
  ivory: "#F6EFE4",
  muted: "#C4B2A0",
  amber: "#E8A04A",
} as const;

const HEADING =
  'var(--font-fraunces), Fraunces, ui-serif, Georgia, serif';
const UI =
  'var(--font-outfit), Outfit, ui-sans-serif, system-ui, sans-serif';

export function EntryScreen({
  onAuthed,
}: {
  onAuthed: (user: UserProfile) => void;
}) {
  const [photoSrc, setPhotoSrc] = useState("/food/hero-entry.jpg");
  const [photoState, setPhotoState] = useState<"loading" | "ready" | "fallback" | "failed">(
    "loading",
  );

  const pageStyle: CSSProperties = {
    position: "relative",
    isolation: "isolate",
    minHeight: "100dvh",
    width: "100%",
    overflow: "auto",
    background: ROOM.stone,
    color: ROOM.ivory,
    fontFamily: UI,
  };

  return (
    <section
      className="twiggy-entry twiggy-page genie-room"
      data-photo={photoState}
      style={{ ...pageStyle, display: "block" }}
    >
      <figure
        className="twiggy-entry-photo"
        style={{
          position: "absolute",
          inset: 0,
          margin: 0,
          overflow: "hidden",
          background: ROOM.stone,
        }}
      >
        {photoState === "failed" ? (
          <p
            className="twiggy-entry-photo-status"
            role="status"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              margin: 0,
              padding: "1.25rem",
              color: ROOM.ivory,
              fontSize: "1rem",
              textAlign: "center",
            }}
          >
            The food photo could not load. You can still log in.
          </p>
        ) : (
          <>
            {photoState === "loading" ? (
              <p
                className="twiggy-entry-photo-status"
                role="status"
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: 1,
                  display: "grid",
                  placeItems: "center",
                  margin: 0,
                  color: ROOM.ivory,
                  background: "rgb(26 20 16 / 42%)",
                }}
              >
                Loading the table photo…
              </p>
            ) : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoSrc}
              alt="A warmly lit table of food"
              onLoad={() =>
                setPhotoState(photoSrc === "/food/hero-entry.jpg" ? "ready" : "fallback")
              }
              onError={() => {
                if (photoSrc !== "/food/hero-table.jpg") {
                  setPhotoSrc("/food/hero-table.jpg");
                  setPhotoState("loading");
                  return;
                }
                setPhotoState("failed");
              }}
              style={{
                display: "block",
                width: "100%",
                height: "100%",
                minHeight: "100dvh",
                objectFit: "cover",
                objectPosition: "center",
              }}
            />
          </>
        )}
        {photoState === "fallback" ? (
          <figcaption
            className="twiggy-entry-photo-status"
            style={{
              position: "absolute",
              top: "0.85rem",
              right: "0.85rem",
              left: "0.85rem",
              zIndex: 3,
              margin: 0,
              padding: "0.55rem 0.8rem",
              borderRadius: "1rem",
              background: "rgb(26 20 16 / 72%)",
              color: ROOM.ivory,
              fontSize: "0.95rem",
            }}
          >
            Entry photo unavailable. Showing the table instead.
          </figcaption>
        ) : null}
      </figure>

      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgb(26 20 16 / 28%) 0%, rgb(26 20 16 / 55%) 48%, rgb(26 20 16 / 82%) 100%)",
          pointerEvents: "none",
        }}
      />

      <div
        className="twiggy-entry-hero mx-auto grid w-full max-w-6xl items-end gap-5 md:grid-cols-[minmax(0,1fr)_26.5rem] md:gap-10 md:px-8 md:pb-12"
        style={{
          position: "relative",
          zIndex: 2,
          minHeight: "100dvh",
          padding: "1.5rem 1.1rem 1.75rem",
          background: "transparent",
          boxShadow: "none",
          borderRadius: 0,
        }}
      >
        <div
          className="twiggy-entry-invite"
          style={{
            display: "grid",
            gap: "0.45rem",
            maxWidth: "28rem",
            color: ROOM.ivory,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontFamily: HEADING,
              fontSize: "clamp(2.4rem, 8vw, 4.2rem)",
              lineHeight: 0.95,
              letterSpacing: "-0.03em",
              fontWeight: 560,
              color: ROOM.ivory,
            }}
          >
            Twiggy Genie
          </h1>
          <p
            style={{
              margin: 0,
              fontFamily: UI,
              fontSize: "1.05rem",
              lineHeight: 1.4,
              color: ROOM.muted,
            }}
          >
            Dinner, confirmed with Yes.
          </p>
        </div>
        <AuthPanel onAuthed={onAuthed} />
      </div>
    </section>
  );
}
