export type DeskRailId = "work" | "connect" | "inbox" | "settings";

type Props = {
  active: DeskRailId;
  onSelect: (id: DeskRailId) => void;
  compact?: boolean;
};

const ITEMS: { id: DeskRailId; label: string; title: string }[] = [
  { id: "work", label: "Close", title: "Work — close loops" },
  { id: "connect", label: "G", title: "Google — link ears" },
  { id: "inbox", label: "◇", title: "Connector cache & sync" },
  { id: "settings", label: "⚙", title: "Settings" },
];

export function DeskIconRail({ active, onSelect, compact }: Props) {
  return (
    <nav className={`desk-icon-rail${compact ? " desk-icon-rail--compact" : ""}`} aria-label="App">
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`desk-icon-rail-btn${active === item.id ? " on" : ""}`}
          title={item.title}
          aria-label={item.title}
          aria-current={active === item.id ? "page" : undefined}
          onClick={() => onSelect(item.id)}
        >
          <span className="desk-icon-rail-glyph" aria-hidden>
            {item.label}
          </span>
          {!compact ? <span className="desk-icon-rail-text">{item.title.split(" — ")[0]}</span> : null}
        </button>
      ))}
    </nav>
  );
}