/* Static diagram of the crew, for the how-it-works page. The live version is components/assess/FlowStrip.tsx. */

type Node = { id: string; label: string; sub: string; letter: string; x: number; y: number; color: string; code?: boolean };

const NODES: Node[] = [
  { id: "prepass", label: "Prepass", sub: "plain code", letter: "P", x: 60, y: 170, color: "var(--agent-code)", code: true },
  { id: "lead", label: "Lead", sub: "plans", letter: "L", x: 190, y: 170, color: "var(--agent-lead)" },
  { id: "auditor", label: "Auditor", sub: "advisories", letter: "A", x: 190, y: 290, color: "var(--agent-auditor)" },
  { id: "inv", label: "Investigators", sub: "3 in parallel", letter: "I", x: 340, y: 170, color: "var(--agent-investigators)" },
  { id: "critic", label: "Critic", sub: "checks", letter: "C", x: 490, y: 170, color: "var(--agent-critic)" },
  { id: "planner", label: "Planner", sub: "decides", letter: "P", x: 630, y: 170, color: "var(--agent-planner)" },
  { id: "report", label: "Report", sub: "plain code", letter: "R", x: 750, y: 170, color: "var(--agent-code)", code: true },
];
const R = 20;
const at = (id: string) => NODES.find((n) => n.id === id)!;
const halo = { paintOrder: "stroke" as const, stroke: "var(--surface)", strokeWidth: 5, strokeLinejoin: "round" as const };

function Arc({ from, to, h, label }: { from: string; to: string; h: number; label: string }) {
  const a = at(from), b = at(to);
  return (
    <g>
      <path d={`M ${a.x} ${a.y - R} C ${a.x} ${a.y - h}, ${b.x} ${b.y - h}, ${b.x} ${b.y - R - 2}`} fill="none" stroke="var(--signal)" strokeWidth="2" markerEnd="url(#fd-arrow-signal)" />
      <text x={(a.x + b.x) / 2} y={a.y - h * 0.75 - 6} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--signal-deep)" {...halo}>
        {label}
      </text>
    </g>
  );
}

function Line({ from, to }: { from: string; to: string }) {
  const a = at(from), b = at(to);
  return <line x1={a.x + R} y1={a.y} x2={b.x - R - 4} y2={b.y} stroke="var(--muted)" strokeWidth="1.5" markerEnd="url(#fd-arrow-muted)" />;
}

export function FlowDiagram() {
  const aud = at("auditor"), inv = at("inv");
  return (
    <svg
      viewBox="0 40 810 310"
      className="block h-auto w-full"
      role="img"
      aria-label="The crew: the Prepass feeds the Lead and the Auditor. The Lead's questions go to the Investigators; the Auditor sends advisories to trace. The Critic checks every answer, sends weak ones back to the Investigators, sends gaps back to the Lead, and returns the plan to the Planner once. The Planner's output becomes the Report."
    >
      <defs>
        {[
          ["fd-arrow-signal", "var(--signal)"],
          ["fd-arrow-muted", "var(--muted)"],
        ].map(([id, c]) => (
          <marker key={id} id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
          </marker>
        ))}
      </defs>

      <Line from="prepass" to="lead" />
      <Line from="lead" to="inv" />
      <Line from="inv" to="critic" />
      <Line from="critic" to="planner" />
      <Line from="planner" to="report" />
      <path d={`M ${at("prepass").x + 16} ${at("prepass").y + 12} C ${at("prepass").x + 70} ${at("prepass").y + 30}, ${aud.x - 70} ${aud.y}, ${aud.x - R - 4} ${aud.y}`} fill="none" stroke="var(--muted)" strokeWidth="1.5" markerEnd="url(#fd-arrow-muted)" />
      <path d={`M ${aud.x + R} ${aud.y} C ${aud.x + 90} ${aud.y}, ${inv.x - 50} ${inv.y + 20}, ${inv.x - R - 3} ${inv.y + 9}`} fill="none" stroke="var(--signal)" strokeWidth="2" markerEnd="url(#fd-arrow-signal)" />
      <text x={aud.x + 50} y={aud.y - 14} fontSize="13" fontWeight="600" fill="var(--signal-deep)" {...halo}>
        traces
      </text>

      <Arc from="critic" to="inv" h={70} label="redo" />
      <Arc from="critic" to="lead" h={140} label="gaps" />
      <Arc from="critic" to="planner" h={70} label="plan review" />

      {NODES.map((n) => (
        <g key={n.id}>
          <circle cx={n.x} cy={n.y} r={R} fill={n.code ? "var(--surface)" : n.color} stroke={n.color} strokeWidth={n.code ? 1.5 : 0} strokeDasharray={n.code ? "4 3" : undefined} />
          <text x={n.x} y={n.y + 5} textAnchor="middle" fontSize="15" fontWeight="600" fill={n.code ? "var(--muted)" : "var(--on-agent)"}>
            {n.letter}
          </text>
          <text x={n.x} y={n.y + R + 20} textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--ink)" {...halo}>
            {n.label}
          </text>
          <text x={n.x} y={n.y + R + 38} textAnchor="middle" fontSize="12" fill="var(--slate)" {...halo}>
            {n.sub}
          </text>
        </g>
      ))}
    </svg>
  );
}
