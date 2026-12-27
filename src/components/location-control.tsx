"use client";

import { useState, type CSSProperties } from "react";
import { MapPin } from "lucide-react";
import type { UserProfile } from "@/components/genie/types";
import {
  LOCATION_FONT,
  LOCATION_LOOK,
  LocationSheet,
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
    maxWidth: "min(100%, 16.5rem)",
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "0 12px",
    borderRadius: 999,
    border: `1px solid ${LOCATION_LOOK.line}`,
    background: LOCATION_LOOK.card,
    color: LOCATION_LOOK.brown,
    fontFamily: LOCATION_FONT,
    fontWeight: 600,
    fontSize: 14,
    lineHeight: 1.2,
    textAlign: "left",
  };

  return (
    <>
      <button
        type="button"
        data-location-control=""
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Delivery location ${label}`}
        style={buttonStyle}
      >
        <MapPin size={18} color={LOCATION_LOOK.saffron} aria-hidden />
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
