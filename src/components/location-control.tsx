"use client";

import { useState, type CSSProperties } from "react";
import { MapPin } from "lucide-react";
import type { UserProfile } from "@/components/genie/types";
import {
  LOCATION_FONT,
  LocationSheet,
  ROOM_LOOK,
  isCity,
} from "@/components/location-sheet";

function shortAddress(address?: string) {
  const value = address?.trim();
  if (!value) return "Add address";
  return value.length > 22 ? `${value.slice(0, 21)}…` : value;
}

export function LocationControl({
  user,
  onSaved,
}: {
  user: UserProfile;
  onSaved: (user: UserProfile) => void;
}) {
  const [open, setOpen] = useState(false);
  const city = isCity(user.city) ? user.city : user.city?.trim() || "Add city";
  const label = `${city} · ${shortAddress(user.address)}`;

  const buttonStyle: CSSProperties = {
    minHeight: 44,
    minWidth: 44,
    maxWidth: "min(100%, 18rem)",
    flex: "0 1 auto",
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "0 14px",
    borderRadius: 999,
    border: `1px solid ${ROOM_LOOK.line}`,
    background: ROOM_LOOK.glass,
    color: ROOM_LOOK.ivory,
    fontFamily: LOCATION_FONT,
    fontWeight: 600,
    fontSize: 14,
    lineHeight: 1.2,
    textAlign: "left",
    backdropFilter: "blur(16px)",
    WebkitBackdropFilter: "blur(16px)",
    flexShrink: 1,
  };

  return (
    <>
      <button
        type="button"
        className="twiggy-chip twiggy-glass"
        data-location-control=""
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Delivery location ${label}`}
        style={buttonStyle}
      >
        <MapPin size={18} color={ROOM_LOOK.amber} aria-hidden />
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      </button>
      <LocationSheet open={open} onOpenChange={setOpen} user={user} onSaved={onSaved} />
    </>
  );
}
