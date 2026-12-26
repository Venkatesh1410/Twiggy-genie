"use client";

import { Component, type ReactNode } from "react";

type TableFigureState =
  | "idle"
  | "listening"
  | "searching"
  | "cooking"
  | "plating"
  | "waiting"
  | "refused"
  | "sending"
  | "delivered";

const FIGURE_STATES: readonly TableFigureState[] = [
  "idle",
  "listening",
  "searching",
  "cooking",
  "plating",
  "waiting",
  "refused",
  "sending",
  "delivered",
];

class FigureGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          className="twiggy-table-figure"
          data-state="idle"
          data-reduced="true"
          aria-hidden="true"
        >
          <div className="twiggy-cook">
            <span className="twiggy-cook-hat" />
            <span className="twiggy-cook-head" />
            <span className="twiggy-cook-body" />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function CookFigure({
  state,
  reducedMotion,
}: {
  state: TableFigureState;
  reducedMotion: boolean;
}) {
  const pose = FIGURE_STATES.includes(state) ? state : "idle";

  return (
    <div
      className="twiggy-table-figure"
      data-state={pose}
      data-reduced={reducedMotion ? "true" : "false"}
      aria-hidden="true"
    >
      <div className="twiggy-cook">
        <span className="twiggy-cook-shadow" />
        <span className="twiggy-cook-leg twiggy-cook-leg-left" />
        <span className="twiggy-cook-leg twiggy-cook-leg-right" />
        <span className="twiggy-cook-body" />
        <span className="twiggy-cook-apron" />
        <span className="twiggy-cook-arm twiggy-cook-arm-left" />
        <span className="twiggy-cook-arm twiggy-cook-arm-right" />
        <span className="twiggy-cook-head" />
        <span className="twiggy-cook-hat" />
        <span className="twiggy-cook-notepad" />
        <span className="twiggy-cook-pan" />
        <span className="twiggy-cook-steam twiggy-cook-steam-a" />
        <span className="twiggy-cook-steam twiggy-cook-steam-b" />
        <span className="twiggy-cook-tray" />
        <span className="twiggy-cook-plate" />
        <span className="twiggy-cook-stop" />
      </div>
    </div>
  );
}

export function TableFigure({
  state,
  reducedMotion,
}: {
  state: "idle" | "listening" | "searching" | "cooking" | "plating" | "waiting" | "refused" | "sending" | "delivered";
  reducedMotion: boolean;
}) {
  return (
    <FigureGuard>
      <CookFigure state={state} reducedMotion={reducedMotion} />
    </FigureGuard>
  );
}
