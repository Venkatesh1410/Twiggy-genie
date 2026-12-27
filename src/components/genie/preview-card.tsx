"use client";

import { useEffect, useRef } from "react";
import {
  DeliveryProof,
  DishPhoto,
  TicketFacts,
  TicketStyles,
  allergenLabel,
  deliveryEtaMinutes,
  dietLabel,
  rupeeLabel,
} from "@/components/genie/delivery-proof";
import type { CartItem, PreviewState } from "@/components/genie/types";

function DishRow({ item, restaurant }: { item: CartItem; restaurant?: string }) {
  const diet = dietLabel(item.veg_type);
  const lineTotal = typeof item.price === "number" ? item.price * item.quantity : item.price;
  const kitchenName = item.restaurant_name?.trim() || restaurant?.trim();

  return (
    <li>
      <div className="twiggy-ticket-row">
        <DishPhoto name={item.name} size="md" />
        <div className="twiggy-ticket-stack">
          <div className="twiggy-ticket-split">
            <div>
              <p className="dish-name" style={{ margin: 0, fontSize: "1.25rem", lineHeight: 1.2 }}>
                {item.name}
              </p>
              {kitchenName ? (
                <p className="twiggy-ticket-muted" style={{ margin: "0.25rem 0 0" }}>
                  {kitchenName}
                </p>
              ) : null}
            </div>
            <p className="twiggy-ticket-price">{rupeeLabel(typeof lineTotal === "number" ? lineTotal : undefined)}</p>
          </div>
          <p style={{ margin: 0 }}>
            Quantity {item.quantity}
            {typeof item.price === "number" ? ` · ${rupeeLabel(item.price)} each` : null}
          </p>
          <p className="twiggy-ticket-muted" style={{ margin: 0 }}>
            {[diet, allergenLabel(item.allergens)].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
    </li>
  );
}

export function PreviewCard({
  preview,
  busy,
  highValueConfirmed,
  onHighValueChange,
  onYes,
  onDismiss,
  onRepreview,
}: {
  preview: PreviewState;
  busy?: boolean;
  highValueConfirmed: boolean;
  onHighValueChange: (value: boolean) => void;
  onYes: () => void;
  onDismiss: () => void;
  onRepreview: () => void;
}) {
  const highValue =
    Boolean(preview.high_value) || (typeof preview.total === "number" && preview.total > 2000);
  const quantity = preview.items.reduce((sum, item) => sum + item.quantity, 0);
  const canPlace =
    !busy &&
    Boolean(preview.confirmation_id) &&
    preview.items.length > 0 &&
    (!highValue || highValueConfirmed);
  const yesRef = useRef<HTMLButtonElement>(null);
  const eta = deliveryEtaMinutes(preview.map_proof, preview.eta);

  useEffect(() => {
    const revealYes = () => {
      const button = yesRef.current;
      if (!button) return;
      const nav = document.querySelector("nav.twiggy-nav-bar");
      const limit =
        nav instanceof HTMLElement && getComputedStyle(nav).display !== "none"
          ? nav.getBoundingClientRect().top
          : window.innerHeight;
      const box = button.getBoundingClientRect();
      if (box.bottom > limit - 8) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const delta = box.bottom - limit + 16;
        const shell = button.closest(".twiggy-shell");
        if (shell instanceof HTMLElement) {
          shell.scrollBy({ top: delta, left: 0, behavior: reduce ? "auto" : "smooth" });
        } else {
          window.scrollBy({ top: delta, left: 0, behavior: reduce ? "auto" : "smooth" });
        }
      }
    };
    revealYes();
    const timer = window.setTimeout(revealYes, 280);
    return () => window.clearTimeout(timer);
  }, [preview.confirmation_id, preview.total]);

  return (
    <section className="twiggy-ticket twiggy-panel twiggy-preview">
      <TicketStyles />
      <h2>Confirm</h2>

      {busy && preview.items.length === 0 ? (
        <p role="status" style={{ margin: 0 }}>
          Loading preview…
        </p>
      ) : preview.items.length === 0 ? (
        <p style={{ margin: 0 }}>This preview has no dishes.</p>
      ) : (
        <ul className="twiggy-ticket-list">
          {preview.items.map((item) => (
            <DishRow key={item.id} item={item} restaurant={preview.restaurant_name} />
          ))}
        </ul>
      )}

      {preview.items.length > 0 ? (
        <>
          <TicketFacts
            proof={preview.map_proof}
            fallbackEta={preview.eta}
            quantity={quantity}
          />
          <DeliveryProof proof={preview.map_proof} fallbackEta={preview.eta} compact showFacts={false} />
        </>
      ) : null}

      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">Total</span>
        <strong>{rupeeLabel(preview.total)}</strong>
      </div>
      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">ETA</span>
        <strong className="twiggy-ticket-eta">{typeof eta === "number" ? `${eta} min` : "Pending"}</strong>
      </div>

      {highValue ? (
        <label className="twiggy-check">
          <input
            type="checkbox"
            checked={highValueConfirmed}
            onChange={(event) => onHighValueChange(event.target.checked)}
          />
          <span>
            Above ₹2000
            {typeof preview.total === "number" ? ` · ${rupeeLabel(preview.total)}` : ""}. Confirm this total.
          </span>
        </label>
      ) : null}

      <div className="twiggy-ticket-stack twiggy-confirm-actions">
        {highValue && !preview.confirmation_id ? (
          <button
            type="button"
            className="twiggy-btn-ink"
            onClick={onRepreview}
            disabled={busy || !highValueConfirmed}
          >
            Preview again
          </button>
        ) : null}
        <button
          ref={yesRef}
          type="button"
          className="twiggy-btn-primary"
          onClick={onYes}
          disabled={!canPlace}
          style={{ minHeight: 56, fontSize: "1.1rem" }}
        >
          {busy ? "Placing order…" : "Yes"}
        </button>
        <button type="button" className="twiggy-btn-ghost" onClick={onDismiss} style={{ width: "100%", minHeight: 48 }}>
          Change order
        </button>
      </div>
    </section>
  );
}
