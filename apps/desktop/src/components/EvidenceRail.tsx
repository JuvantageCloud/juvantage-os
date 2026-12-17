import { useEffect, useMemo, useState } from "react";
import type { EvidenceLine, LoopWithProposal } from "@juvantage/shared";
import { evidenceLinesForLoop, evidenceLinesFromContextPack } from "@juvantage/shared";
import { fetchLoopContext } from "../lib/api";

type Props = {
  loop: LoopWithProposal | null;
  open: boolean;
  onToggle: () => void;
};

export function EvidenceRail({ loop, open, onToggle }: Props) {
  const [pack, setPack] = useState<Awaited<ReturnType<typeof fetchLoopContext>> | null>(null);

  useEffect(() => {
    if (!open || !loop) {
      setPack(null);
      return;
    }
    let cancelled = false;
    void fetchLoopContext(loop.id)
      .then((p) => {
        if (!cancelled) setPack(p);
      })
      .catch(() => {
        if (!cancelled) setPack(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, loop?.id]);

  const lines = useMemo(() => {
    if (!loop) return [] as EvidenceLine[];
    const base = evidenceLinesForLoop({
      source: loop.source,
      objectType: loop.objectType,
      evidence: loop.evidence,
      ambient: loop.ambient,
      routerConf: loop.routerConf,
    });
    const fused = evidenceLinesFromContextPack(pack);
    return [...base, ...fused];
  }, [loop, pack]);

  if (!loop) {
    return (
      <aside className="evidence-rail evidence-rail--idle" aria-label="Context fuse">
        <p className="type-body evidence-rail-idle">Select a loop to see fused context.</p>
      </aside>
    );
  }

  return (
    <aside className={`evidence-rail${open ? " evidence-rail--open" : " evidence-rail--collapsed"}`} aria-label="Context fuse">
      <header className="evidence-rail-head">
        <span className="type-label">Evidence</span>
        <button type="button" className="btn ghost btn-compact evidence-rail-toggle" onClick={onToggle}>
          {open ? "Hide" : "Show"}
        </button>
      </header>
      {open ? (
        lines.length ? (
          <dl className="evidence-lines evidence-lines--rail">
            {lines.map((line: EvidenceLine) => (
              <div key={line.key} className="evidence-line">
                <dt>{line.label}</dt>
                <dd>{line.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="evidence-empty type-body">
            No fused context yet — type in any app (live capture), clip, or sync connectors.
          </p>
        )
      ) : (
        <p className="evidence-rail-collapsed-hint type-body">{lines.length ? `${lines.length} lines` : "Empty"}</p>
      )}
    </aside>
  );
}