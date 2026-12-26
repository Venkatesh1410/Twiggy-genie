export function PlatedFood({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <div className="twiggy-plate" data-size={size} aria-hidden="true">
      <span className="twiggy-plate-rim" />
      <span className="twiggy-plate-well">
        <span className="twiggy-plate-name">{name}</span>
      </span>
    </div>
  );
}
