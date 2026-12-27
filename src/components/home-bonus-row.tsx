"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { api, formatApiError } from "@/components/genie/api";
import { HomeMicButton } from "@/components/voice-controls";

const STONE = "#1A1410";
const IVORY = "#F6EFE4";
const MUTED = "#C4B2A0";
const AMBER = "#E8A04A";
const LINE = "rgb(232 160 74 / 28%)";
const GLASS = "rgb(26 20 16 / 72%)";
const BODY = 'var(--font-outfit, "Outfit"), Outfit, "Segoe UI", sans-serif';
const DISPLAY = 'var(--font-fraunces, "Fraunces"), Fraunces, Georgia, serif';

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  touchAction: "manipulation",
};

type SuggestionDish = {
  dish_id: string;
  name: string;
  restaurant_name: string;
  price: number;
};

type SuggestionSet = {
  slot?: string;
  dishes: SuggestionDish[];
};

export function HomeBonusRow({
  onOpenGenie,
  onOpenVoice,
  onOpenGroup,
  onPickSuggestion,
  onVoiceTranscript,
}: {
  onOpenGenie: () => void;
  onOpenVoice?: () => void;
  onOpenGroup: () => void;
  onPickSuggestion?: (dish: SuggestionDish) => void;
  onVoiceTranscript?: (text: string) => void;
}) {
  const [suggestions, setSuggestions] = useState<SuggestionSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api<SuggestionSet>("/api/suggestions")
      .then((body) => {
        if (cancelled) return;
        setSuggestions({
          slot: typeof body.slot === "string" ? body.slot : undefined,
          dishes: Array.isArray(body.dishes) ? body.dishes : [],
        });
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSuggestions({ dishes: [] });
        setError(formatApiError(err, "GET /api/suggestions"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function openVoice() {
    if (onOpenVoice) onOpenVoice();
    else onOpenGenie();
  }

  function pickSuggestion(dish: SuggestionDish) {
    if (onPickSuggestion) onPickSuggestion(dish);
    else onOpenGenie();
  }

  return (
    <section
      className="tg-bonus-row"
      aria-label="Voice, group order, and today's suggestion"
      style={{
        display: "grid",
        gap: 12,
        padding: 12,
        borderRadius: 24,
        border: `1px solid ${LINE}`,
        background: GLASS,
        color: IVORY,
        fontFamily: BODY,
        backdropFilter: "blur(18px)",
      }}
    >
      <style>{`
        .tg-bonus-row, .tg-bonus-row * { box-sizing: border-box; }
        .tg-bonus-row button { font-family: ${BODY}; }
        .tg-bonus-actions {
          display: flex; flex-wrap: wrap; gap: 8px;
        }
        .tg-bonus-actions button {
          min-height: 44px; min-width: 44px; border-radius: 999px; padding: 0 16px;
          border: 1px solid ${LINE}; background: rgb(246 239 228 / 6%); color: ${IVORY};
          font-weight: 650; cursor: pointer;
        }
        .tg-bonus-actions .tg-bonus-voice {
          background: ${AMBER}; color: ${STONE}; border-color: transparent; font-weight: 700;
        }
        .tg-bonus-hint {
          background: transparent !important; color: ${AMBER} !important;
        }
        .tg-bonus-suggest { display: grid; gap: 8px; }
        .tg-bonus-suggest h2 {
          margin: 0; font-family: ${DISPLAY}; font-size: 1.15rem; letter-spacing: -0.02em; font-weight: 560;
        }
        .tg-bonus-dishes { display: flex; flex-wrap: wrap; gap: 8px; }
        .tg-bonus-dishes button {
          min-height: 44px; border-radius: 16px; padding: 8px 12px; text-align: left;
          border: 1px solid ${LINE}; background: rgb(18 13 10 / 45%); color: ${IVORY}; cursor: pointer;
        }
        .tg-bonus-dishes span { display: block; color: ${MUTED}; font-size: 13px; }
        @media (min-width: 720px) {
          .tg-bonus-row { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>

      <div className="tg-bonus-actions">
        <button type="button" className="tg-bonus-voice" onClick={openVoice} style={tap}>
          Voice
        </button>
        <HomeMicButton
          onTranscript={(text) => {
            setVoiceNote(null);
            if (onVoiceTranscript) onVoiceTranscript(text);
            else openVoice();
          }}
          onUnavailable={(message) => setVoiceNote(message)}
        />
        <button type="button" className="tg-bonus-hint" onClick={onOpenGenie} style={tap}>
          Try: kuch meetha
        </button>
        <button type="button" onClick={onOpenGroup} style={tap}>
          Group order
        </button>
      </div>
      {voiceNote ? (
        <p role="status" style={{ margin: 0, color: AMBER, fontSize: 14 }}>
          {voiceNote}
        </p>
      ) : null}

      <div className="tg-bonus-suggest">
        <h2>Today&apos;s suggestion{suggestions?.slot ? ` · ${suggestions.slot}` : ""}</h2>
        {!error && !suggestions ? (
          <p role="status" style={{ margin: 0, color: MUTED, fontSize: 14 }}>
            Finding dishes for this hour…
          </p>
        ) : null}
        {error ? (
          <p role="status" style={{ margin: 0, color: MUTED, fontSize: 14 }}>
            Suggestions are quiet right now. Ask Genie when you are ready.
          </p>
        ) : null}
        {!error && suggestions && suggestions.dishes.length === 0 ? (
          <p role="status" style={{ margin: 0, color: MUTED, fontSize: 14 }}>
            No safe catalogue dish for this hour. Ask Genie instead.
          </p>
        ) : null}
        {suggestions && suggestions.dishes.length > 0 ? (
          <div className="tg-bonus-dishes">
            {suggestions.dishes.map((dish) => (
              <button
                key={dish.dish_id}
                type="button"
                onClick={() => pickSuggestion(dish)}
                style={tap}
              >
                {dish.name}
                <span>
                  {dish.restaurant_name} · ₹{dish.price}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
