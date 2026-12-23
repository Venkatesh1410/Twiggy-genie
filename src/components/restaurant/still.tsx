export function RestaurantStill({
  inside,
  mood,
}: {
  inside: boolean;
  mood: string;
}) {
  return (
    <div
      className="twiggy-still"
      data-inside={inside ? "true" : "false"}
      data-mood={mood}
      aria-hidden="true"
    >
      {inside ? (
        <>
          <div className="twiggy-still-sign">Twiggy Genie</div>
          <div className="twiggy-still-table" />
        </>
      ) : (
        <div className="twiggy-still-building">
          <div className="twiggy-still-sign">Twiggy Genie</div>
          <div className="twiggy-still-window" style={{ left: "12%", top: "28%" }} />
          <div className="twiggy-still-window" style={{ right: "12%", top: "28%" }} />
          <div className="twiggy-still-door" />
        </div>
      )}
    </div>
  );
}
