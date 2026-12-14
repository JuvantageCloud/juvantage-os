import type { SettingsSection } from "./SettingsWorkbench";
import type { OsDogfoodMetrics } from "../lib/api";
import { dogfoodMetricsBlurb } from "./SettingsWorkbench";
import { PlanUsagePanel } from "./PlanUsagePanel";

type HealthState =
  | { status: "loading" }
  | { status: "ok"; service: string; llm: boolean }
  | { status: "error"; message: string };

type BandFilter = "all" | "critical" | "high" | "normal" | "quiet";
type SourceFilter = "all" | "mail" | "clip" | "calendar";

type Props = {
  section: SettingsSection;
  apiBase: string;
  health: HealthState;
  userLabel: string | null;
  metrics: OsDogfoodMetrics | null;
  band: BandFilter;
  sourceFilter: SourceFilter;
  setBand: (b: BandFilter) => void;
  setSourceFilter: (s: SourceFilter) => void;
  onLogout: () => void;
  onOpenConnect: () => void;
  onOpenSyncDebug: () => void;
  onRefreshMetrics: () => void;
  onNotify: (text: string, tone?: "info" | "error" | "success") => void;
  pct: (rate: number | null) => string;
  arbiterAxTrusted?: boolean | null;
  notesAutomationOk?: boolean | null;
  arbiterDebounceSeconds?: number | null;
  onArbiterDebounceChange?: (seconds: number) => void;
  onRecheckAccessibility?: () => void;
};

const APP_PATHS = {
  downloads: "~/Downloads/JuvantageOS",
  data: "~/Library/Application Support/JuvantageOS",
  packages: "~/Library/Application Support/JuvantageOS/packages",
};

export function DesktopSettingsContent(props: Props) {
  const { section } = props;

  if (section === "privacy") {
    return (
      <div className="settings-page">
        <h1 className="settings-page-title">Privacy & sensors</h1>
        <p className="type-body">
          <strong>On:</strong> Gmail + Calendar when linked, frontmost app and window title while you are
          active, and clips you mark with <strong>⌘⇧L</strong>.
        </p>
        <p className="type-body">
          <strong>Not yet:</strong> full-screen OCR. V2 episodic eyes in the roadmap, not this build.
        </p>
        <div className="form-row">
          <span>Eyes pause when idle ≥90s</span>
          <span className="ok">On</span>
        </div>
        <div className="form-row">
          <span>Raw ambient purge</span>
          <span className="type-body">≤24h</span>
        </div>
        <p className="meta-mono type-body">{props.apiBase}</p>
        {props.health.status === "ok" ? (
          <p className="ok type-body">
            Brain up · {props.health.service}
            {props.health.llm ? " · LLM ready" : " · template drafts (no LLM key)"}
          </p>
        ) : null}
        {props.health.status === "error" ? (
          <p className="err type-body">{props.health.message}</p>
        ) : null}
      </div>
    );
  }

  if (section === "account") {
    return (
      <div className="settings-page">
        <h1 className="settings-page-title">Account</h1>
        <p className="ok type-body">{props.userLabel}</p>
        <button type="button" className="btn" onClick={props.onLogout}>
          Sign out
        </button>
      </div>
    );
  }

  if (section === "plan") {
    return <PlanUsagePanel onNotify={props.onNotify} onOpenConnect={props.onOpenConnect} />;
  }

  if (section === "files") {
    return (
      <div className="settings-page">
        <h1 className="settings-page-title">Files &amp; folders</h1>
        <p className="settings-page-lede">
          Jos stores approvals and packages under Application Support. Downloads from mail attachments land
          in Downloads unless you change this in V1.
        </p>
        <div className="settings-surface">
          {Object.entries(APP_PATHS).map(([key, path]) => (
            <div key={key} className="form-row">
              <span className="type-label" style={{ textTransform: "capitalize" }}>
                {key}
              </span>
              <code className="type-body">{path}</code>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === "filters") {
    return (
      <div className="settings-page">
        <h1 className="settings-page-title">Loop filters</h1>
        <p className="settings-page-lede">Narrow what appears under Work. Default hides noisy screen clips.</p>
        <div className="settings-surface">
        <div className="chips" style={{ marginBottom: 0 }}>
          <span className="chip-label">Urgency</span>
          {(
            [
              ["all", "All"],
              ["critical", "Urgent"],
              ["high", "Soon"],
              ["normal", "Normal"],
              ["quiet", "Quiet"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip ${props.band === id ? "on" : ""}`}
              onClick={() => props.setBand(id)}
            >
              {label}
            </button>
          ))}
          <span className="chip-label">From</span>
          {(
            [
              ["all", "All"],
              ["mail", "Mail"],
              ["clip", "Clips"],
              ["calendar", "Calendar"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip ${props.sourceFilter === id ? "on" : ""}`}
              onClick={() => props.setSourceFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        </div>
      </div>
    );
  }

  if (section === "arbiter") {
    return (
      <div className="settings-page settings-page--arbiter">
        <h1 className="settings-page-title">Local Event Arbiter</h1>
        <p className="settings-page-lede">
          Host-level capture, debounce, and app allowlist. Live badges reflect the Mac shell when
          you run from Xcode.
        </p>
        <div className="settings-surface">
          <h2 className="settings-section-title">Intent triage (brain)</h2>
          <div className="form-row">
            <span>LLM intent extract</span>
            <span className={props.health.status === "ok" && props.health.llm ? "ok" : "type-body"}>
              {props.health.status === "ok" && props.health.llm
                ? "On · ANTHROPIC_API_KEY set"
                : "Off · rules + buffer only"}
            </span>
          </div>
          <p className="type-body settings-hint">
            Toggle server-side with <code>ARBITER_LLM_INTENT=0</code> on the API host, then restart{" "}
            <code>dev:os</code>.
          </p>
        </div>
        <div className="settings-surface">
          <h2 className="settings-section-title">Event capture</h2>
          <div className="form-row">
            <span>Frontmost app only</span>
            <span className="ok">On</span>
          </div>
          {props.arbiterDebounceSeconds != null && props.onArbiterDebounceChange ? (
            <label className="form-row form-row--stack">
              <span>
                Debounce window{" "}
                <strong>{props.arbiterDebounceSeconds.toFixed(1)}s</strong>
              </span>
              <input
                type="range"
                min={0.5}
                max={5}
                step={0.25}
                value={props.arbiterDebounceSeconds}
                onChange={(e) => props.onArbiterDebounceChange?.(Number(e.target.value))}
              />
              <span className="type-body settings-hint">
                How long the Mac host waits after you stop typing before sending a line to the brain
                (0.5–5s).
              </span>
            </label>
          ) : (
            <div className="form-row">
              <span>Debounce window</span>
              <span className="type-body">1.5s default · open the Mac app to adjust</span>
            </div>
          )}
          <div className="form-row">
            <span>Target apps</span>
            <span className="type-body">Notes, Mail, Messages, Safari, Chrome, TextEdit</span>
          </div>
        </div>
        <div className="settings-surface">
          <h2 className="settings-section-title">Permissions</h2>
          <div className="form-row">
            <span>Accessibility (live line-watch)</span>
            <span className={props.arbiterAxTrusted ? "ok" : "type-body"}>
              {props.arbiterAxTrusted == null
                ? "Browser only — open Mac app"
                : props.arbiterAxTrusted
                  ? "Trusted"
                  : "Not trusted — toggle in System Settings"}
            </span>
          </div>
          {props.onRecheckAccessibility ? (
            <div className="settings-actions">
              <button type="button" className="btn ghost btn-xs" onClick={props.onRecheckAccessibility}>
                Recheck accessibility
              </button>
            </div>
          ) : null}
          <div className="form-row">
            <span>Automation · Notes (Pull)</span>
            <span className={props.notesAutomationOk ? "ok" : "type-body"}>
              {props.notesAutomationOk == null
                ? "Mac app only"
                : props.notesAutomationOk
                  ? "Allowed"
                  : "Enable Notes under Privacy → Automation"}
            </span>
          </div>
          <div className="form-row">
            <span>Full Disk Access</span>
            <span className="type-body">Optional — Messages sentinel (chat.db)</span>
          </div>
        </div>
        <p className="meta-mono type-body">Reference: assets/product-ui/arbiter-v1/mockups/07-settings-arbiter-governance.jpg</p>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <h1 className="settings-page-title">Developer</h1>
      <p className="settings-page-lede">Dogfood stats help us tune Jos. You can ignore them day to day.</p>
      <p className="type-body">{dogfoodMetricsBlurb(props.metrics)}</p>
      <div className="settings-actions">
        <button type="button" className="btn" onClick={props.onRefreshMetrics}>
          Update stats
        </button>
        <button type="button" className="btn ghost" onClick={props.onOpenSyncDebug}>
          Open connector cache (debug)
        </button>
      </div>
      {props.metrics ? (
        <div className="settings-surface settings-metrics type-body">
          <div className="form-row">
            <span>Clear rate</span>
            <span>{props.pct(props.metrics.clearRate)}</span>
          </div>
          <div className="form-row">
            <span>Accept rate</span>
            <span>{props.pct(props.metrics.acceptRate)}</span>
          </div>
          <div className="form-row">
            <span>Edit rate</span>
            <span>{props.pct(props.metrics.editRate)}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}