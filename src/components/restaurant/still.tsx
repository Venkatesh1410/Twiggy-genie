export function RestaurantStill({
  scene,
  mood,
}: {
  scene: "street" | "walking" | "table";
  mood: string;
}) {
  const inside = scene !== "street";
  const walking = scene === "walking";

  return (
    <div
      className="twiggy-still"
      data-inside={inside ? "true" : "false"}
      data-scene={scene}
      data-mood={mood}
      aria-hidden="true"
    >
      {inside ? (
        <>
          <div className="twiggy-still-ceiling" />
          <div className="twiggy-still-wall twiggy-still-wall-left" />
          <div className="twiggy-still-wall twiggy-still-wall-right" />
          <div className="twiggy-still-backwall" />
          <div className="twiggy-still-sconce" style={{ left: "18%" }} />
          <div className="twiggy-still-sconce" style={{ right: "18%" }} />
          <div className="twiggy-still-floor" />
          <div className="twiggy-still-lamp" style={{ left: "24%", top: "8%" }} />
          <div className="twiggy-still-lamp" style={{ left: "50%", top: "5%" }} />
          <div className="twiggy-still-lamp" style={{ left: "76%", top: "8%" }} />
          <div className="twiggy-still-sign">Twiggy Genie</div>
          <div className="twiggy-still-side-table" style={{ left: "8%" }} />
          <div className="twiggy-still-side-table" style={{ right: "8%" }} />
          <div className="twiggy-still-table" />
          <div className="twiggy-still-candle" />
          <div className="twiggy-still-chair twiggy-still-chair-left" />
          <div className="twiggy-still-chair twiggy-still-chair-right" />
          <div className="twiggy-still-host">
            <span className="twiggy-still-host-head" />
            <span className="twiggy-still-host-body" />
            <span className="twiggy-still-host-lamp" />
          </div>
          {walking ? <div className="twiggy-still-doorway" /> : null}
        </>
      ) : (
        <>
          <div className="twiggy-still-sky" />
          <div className="twiggy-still-neighbor twiggy-still-neighbor-left" />
          <div className="twiggy-still-neighbor twiggy-still-neighbor-right" />
          <div className="twiggy-still-sidewalk" />
          <div className="twiggy-still-streetlamp" style={{ left: "11%" }} />
          <div className="twiggy-still-streetlamp" style={{ right: "11%" }} />
          <div className="twiggy-still-building">
            <div className="twiggy-still-cornice" />
            <div className="twiggy-still-awning" />
            <div className="twiggy-still-sign">Twiggy Genie</div>
            <div className="twiggy-still-window" style={{ left: "14%", top: "30%" }} />
            <div className="twiggy-still-window" style={{ right: "14%", top: "30%" }} />
            <div className="twiggy-still-door" />
            <div className="twiggy-still-stoop" />
          </div>
        </>
      )}
    </div>
  );
}
