import { Document, Font, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { buildReportDoc, type Cite, type Level, type ReportDoc } from "./report-doc";
import type { Report } from "./types";

/*
 * The report as a PDF, built in the browser (loaded only when someone exports).
 * Colors are the CodeSense design tokens (light theme); fonts are Inter and JetBrains Mono from /public/fonts.
 */

const C = {
  paper: "#f6f8fa",
  ink: "#0e1a2b",
  slate: "#4a5568",
  muted: "#64748b",
  line: "#dde3ea",
  signal: "#14b8a6",
  signalDeep: "#0f766e",
  level: {
    low: { fg: "#15803d", bg: "#dcfce7" },
    medium: { fg: "#b45309", bg: "#fef3c7" },
    high: { fg: "#b91c1c", bg: "#fee2e2" },
  } as Record<Level, { fg: string; bg: string }>,
};

let fontsFrom: string | null = null;
/** base: a URL origin in the browser, or a directory path in Node. */
export function registerFonts(base: string) {
  if (fontsFrom === base) return;
  const at = (f: string) => `${base.replace(/\/$/, "")}/${f}`;
  Font.register({
    family: "Inter",
    fonts: [
      { src: at("fonts/Inter-Regular.ttf"), fontWeight: 400 },
      { src: at("fonts/Inter-SemiBold.ttf"), fontWeight: 600 },
    ],
  });
  Font.register({ family: "JetBrains Mono", src: at("fonts/JetBrainsMonoNL-Regular.ttf") });
  // No hyphenation: an inserted "-" would misquote code. Citations and searches wrap between items instead.
  Font.registerHyphenationCallback((word) => [word]);
  fontsFrom = base;
}

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 10, lineHeight: 1.5, color: C.ink, paddingTop: 44, paddingBottom: 56, paddingHorizontal: 48 },
  brand: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  brandMark: { fontSize: 12, fontWeight: 600 },
  brandWord: { fontSize: 11, marginLeft: 6 },
  h1: { fontSize: 22, fontWeight: 600, lineHeight: 1.25, letterSpacing: -0.3 },
  meta: { fontSize: 9, color: C.slate, marginTop: 4 },
  h2: { fontSize: 14, fontWeight: 600, marginTop: 22, marginBottom: 8 },
  h3: { fontSize: 11, fontWeight: 600, marginTop: 10, marginBottom: 4 },
  small: { fontSize: 8.5, color: C.slate },
  muted: { color: C.slate },
  mono: { fontFamily: "JetBrains Mono", fontSize: 8.5 },
  link: { color: C.signalDeep, textDecoration: "none" },
  banner: { marginTop: 14, padding: 10, borderRadius: 6, backgroundColor: C.level.medium.bg, color: C.level.medium.fg, fontSize: 9.5 },
  summary: { marginTop: 16, flexDirection: "row", gap: 10 },
  box: { flex: 1, padding: 12, borderRadius: 8, backgroundColor: C.paper },
  panel: { padding: 12, borderRadius: 8, backgroundColor: C.paper },
  items: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 1 },
  label: { fontSize: 8.5, color: C.slate, marginBottom: 2 },
  big: { fontSize: 15, fontWeight: 600 },
  row: { flexDirection: "row", gap: 8, alignItems: "flex-start", paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line },
  pill: { fontSize: 8, fontWeight: 600, paddingVertical: 2, paddingHorizontal: 7, borderRadius: 99 },
  card: { padding: 10, marginBottom: 6, borderRadius: 6, borderWidth: 1, borderColor: C.line },
  th: { fontSize: 8, fontWeight: 600, color: C.slate },
  footer: { position: "absolute", bottom: 24, left: 48, right: 48, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.muted },
});

function Pill({ level, children }: { level: Level | null; children: ReactNode }) {
  const c = level ? C.level[level] : { fg: C.slate, bg: C.paper };
  return <Text style={[s.pill, { color: c.fg, backgroundColor: c.bg }]}>{children}</Text>;
}

function Cites({ cites }: { cites: Cite[] }) {
  if (!cites.length) return null;
  return (
    <View style={s.items}>
      {cites.map((c, i) =>
        c.href ? (
          <Link key={i} src={c.href} style={[s.mono, s.link]}>
            {c.label}
          </Link>
        ) : (
          <Text key={i} style={s.mono}>
            {c.label}
          </Text>
        )
      )}
    </View>
  );
}

/* Answers are short Markdown: paragraphs, bullet lists, **bold** and `code`. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <Text key={i} style={{ fontWeight: 600 }}>
            {p.slice(2, -2)}
          </Text>
        ) : p.startsWith("`") && p.endsWith("`") ? (
          <Text key={i} style={s.mono}>
            {p.slice(1, -1)}
          </Text>
        ) : (
          <Text key={i}>{p.replace(/(^|\s)\*([^*]+)\*/g, "$1$2")}</Text>
        )
      )}
    </>
  );
}

function MarkdownLite({ md }: { md: string }) {
  const blocks = md.replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <View>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
          return (
            <View key={i} style={{ marginBottom: 4 }}>
              {lines.map((l, j) => (
                <View key={j} style={{ flexDirection: "row", gap: 6 }}>
                  <Text style={s.muted}>{/^\s*\d+\./.test(l) ? l.match(/\d+/)![0] + "." : "•"}</Text>
                  <Text style={{ flex: 1 }}>
                    <Inline text={l.replace(/^\s*([-*]|\d+\.)\s+/, "")} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        const heading = /^#{1,6}\s+/.test(b);
        return (
          <Text key={i} style={{ marginBottom: 4, fontWeight: heading ? 600 : 400 }}>
            <Inline text={b.replace(/^#{1,6}\s+/, "").replace(/\n/g, " ")} />
          </Text>
        );
      })}
    </View>
  );
}

export function ReportPdf({ d }: { d: ReportDoc }) {
  const a = d.assessment;
  return (
    <Document title={`Takeover assessment: ${d.repoLabel} @ ${d.commit}`} author="CodeSense" subject="Takeover assessment" creator="CodeSense" producer="CodeSense">
      <Page size="A4" style={s.page} wrap>
        <View style={s.brand}>
          <Text style={s.brandMark}>
            {"{"}
            <Text style={{ color: C.signal }}>•</Text>
            {"}"}
          </Text>
          <Text style={s.brandWord}>
            Code<Text style={{ fontWeight: 600 }}>Sense</Text>
          </Text>
        </View>

        <Text style={s.h1}>Takeover assessment</Text>
        <Text style={s.meta}>
          <Link src={d.repoUrl} style={s.link}>
            {d.repoLabel}
          </Link>
          {"  ·  commit "}
          {d.commitUrl ? (
            <Link src={d.commitUrl} style={[s.link, s.mono]}>
              {d.commit}
            </Link>
          ) : (
            <Text style={s.mono}>{d.commit}</Text>
          )}
          {`  ·  generated ${d.generated}`}
        </Text>

        {d.partial && (
          <Text style={s.banner}>
            Partial report. The run stopped before every step finished. What&apos;s here was checked; what&apos;s missing is listed in the verification log.
          </Text>
        )}

        {a ? (
          <View wrap={false}>
            <View style={s.summary}>
              <View style={s.box}>
                <Text style={s.label}>Risk</Text>
                <View style={{ flexDirection: "row" }}>
                  <Pill level={a.risk}>{a.riskLabel}</Pill>
                </View>
              </View>
              <View style={s.box}>
                <Text style={s.label}>Effort range</Text>
                <Text style={s.big}>{a.effort}</Text>
                <Text style={s.small}>{a.assumptions}</Text>
              </View>
            </View>
            <View style={[s.panel, { marginTop: 10 }]}>
              <Text style={s.label}>Recommendation</Text>
              <Text style={{ fontSize: 11 }}>{a.recommendation}</Text>
            </View>
          </View>
        ) : (
          <Text style={[s.panel, { marginTop: 16 }]}>The run stopped before the planner finished, so there is no risk rating. The answers that did finish are below.</Text>
        )}

        <Text style={[s.small, { marginTop: 10 }]}>
          {d.stats.verified} of {d.stats.answered} answers verified · {d.stats.asked} questions asked · {d.stats.minutes} min · {d.stats.tokens} tokens{d.stats.cached ? ` (${d.stats.cached} from cache)` : ""}
        </Text>

        {a && (
          <View>
            <Text style={s.h2} minPresenceAhead={80}>Top risks</Text>
            {a.topRisks.map((t, i) => (
              <View key={i} style={s.row} wrap={false}>
                <View style={{ width: 72 }}>
                  <Pill level={t.level}>{t.levelLabel}</Pill>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text>{t.title}</Text>
                  <Cites cites={t.cites} />
                </View>
              </View>
            ))}
          </View>
        )}

        <Text style={s.h2} minPresenceAhead={80}>Dependency advisories</Text>
        {d.findings.length ? (
          <View>
            <View style={[s.row, { borderTopWidth: 0, paddingVertical: 3 }]}>
              <Text style={[s.th, { flex: 2.2 }]}>Package</Text>
              <Text style={[s.th, { flex: 1.4 }]}>Advisories</Text>
              <Text style={[s.th, { width: 58 }]}>Severity</Text>
              <Text style={[s.th, { width: 62 }]}>Fixed in</Text>
              <Text style={[s.th, { flex: 1.3 }]}>Used in code?</Text>
            </View>
            {d.findings.map((f, i) => (
              <View key={i} style={s.row} wrap={false}>
                <View style={{ flex: 2.2, gap: 1 }}>
                  <Text style={s.mono}>{f.pkg}</Text>
                  {f.declared && <Text style={[s.small, { color: C.level.medium.fg }]}>Declared version, no lockfile</Text>}
                  <Text style={s.small}>{f.summary}</Text>
                </View>
                <View style={{ flex: 1.4 }}>
                  {f.advisories.map((x, j) => (
                    <Link key={j} src={x.href!} style={[s.link, s.mono]}>
                      {x.label}
                    </Link>
                  ))}
                </View>
                <View style={{ width: 58, flexDirection: "row" }}>
                  <Pill level={f.level}>{f.severityLabel}</Pill>
                </View>
                <View style={{ width: 62 }}>
                  <Text style={s.mono}>{f.fixedIn}</Text>
                  {f.latest && <Text style={s.small}>latest {f.latest}</Text>}
                </View>
                <View style={{ flex: 1.3, gap: 2 }}>
                  <View style={{ flexDirection: "row" }}>
                    <Pill level={f.usageLevel}>{f.usageLabel}</Pill>
                  </View>
                  <Cites cites={f.cites} />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={s.muted}>{d.findingsNote}</Text>
        )}
        {d.uncheckedNote ? <Text style={[s.small, { marginTop: 6, color: C.level.medium.fg }]}>{d.uncheckedNote}</Text> : null}

        {d.phases && (
          <View>
            <Text style={s.h2} minPresenceAhead={120}>
              Modernization plan
            </Text>
            {d.phases.map((p, i) => (
              <View key={i}>
                <Text style={s.h3} minPresenceAhead={80}>
                  {p.title}
                </Text>
                {!p.items.length && <Text style={s.muted}>Nothing in this phase.</Text>}
                {p.items.map((it, j) => (
                  <View key={j} style={s.card} wrap={false}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ fontWeight: 600, flex: 1 }}>{it.title}</Text>
                      <View style={{ flexDirection: "row", gap: 4 }}>
                        <Pill level={null}>Effort {it.effort}</Pill>
                        <Pill level={it.level}>{it.riskLabel}</Pill>
                      </View>
                    </View>
                    <Text style={[s.muted, { marginTop: 2 }]}>{it.why}</Text>
                    <Cites cites={it.cites} />
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        <Text style={s.h2} minPresenceAhead={120}>
          Onboarding Q&amp;A
        </Text>
        {d.qa.map((q, i) => (
          // Answers are capped at about 200 words, so each item fits on a page: keep it together.
          <View key={i} style={{ marginBottom: 12, paddingTop: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }} wrap={false}>
            <View>
              <Text style={{ fontWeight: 600, fontSize: 11 }}>{q.question}</Text>
              <View style={{ flexDirection: "row", gap: 4, marginVertical: 4 }}>
                <Pill level={q.verified ? "low" : "medium"}>{q.verified ? "Verified" : "Unverified"}</Pill>
                <Pill level={null}>{q.confidence} confidence</Pill>
                {q.redone && <Pill level={null}>Redone after critic review</Pill>}
              </View>
            </View>
            <MarkdownLite md={q.answer} />
            {q.criticNote && <Text style={[s.small, { color: C.level.medium.fg }]}>Critic: {q.criticNote}</Text>}
            <Cites cites={q.cites} />
            {q.absence.length > 0 && (
              <View style={[s.items, { marginTop: 1 }]}>
                <Text style={s.small}>Searched, no matches:</Text>
                {q.absence.map((a, j) => (
                  <Text key={j} style={s.mono}>
                    {a}
                  </Text>
                ))}
              </View>
            )}
            {!q.cites.length && !q.absence.length && <Text style={[s.small, { color: C.level.medium.fg }]}>No evidence cited.</Text>}
          </View>
        ))}

        {d.log.length > 0 && (
          <View>
            <Text style={s.h2} minPresenceAhead={80}>Verification log</Text>
            {d.log.map((l, i) => (
              <View key={i} style={[s.row, { paddingVertical: 4 }]} wrap={false}>
                <Text style={[s.mono, { width: 34, color: C.slate }]}>{l.at}</Text>
                <Text style={{ width: 70, fontWeight: 600, fontSize: 9 }}>{l.kind}</Text>
                <Text style={{ flex: 1, fontSize: 9 }}>{l.detail}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={[s.small, { marginTop: 18 }]}>{d.disclaimer}</Text>

        <View style={s.footer} fixed>
          <Text>
            CodeSense · {d.repoLabel} @ {d.commit}
          </Text>
          {/* No page numbers: any `render` prop sends every page through @react-pdf/layout 5.2's relayout,
              which re-resolves lineHeight on each pass until reports past ~10 pages fail ("unsupported number"). */}
          <Text>Generated {d.generated}</Text>
        </View>
      </Page>
    </Document>
  );
}

/** Builds the PDF in the browser. fontBase is the site origin that serves /fonts. */
export async function renderReportPdf(report: Report, fontBase: string): Promise<Blob> {
  registerFonts(fontBase);
  return pdf(<ReportPdf d={buildReportDoc(report)} />).toBlob();
}
