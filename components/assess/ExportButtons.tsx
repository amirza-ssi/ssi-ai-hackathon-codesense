"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui";
import { download } from "@/lib/download";
import { toMarkdown } from "@/lib/export";
import { buildReportDoc } from "@/lib/report-doc";
import type { Report } from "@/lib/types";

/* Export the report as Markdown or PDF. The PDF renderer loads only when someone asks for a PDF. */
export function ExportButtons({ report }: { report: Report }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const base = buildReportDoc(report).fileBase;

  const exportMarkdown = () => {
    download(`${base}.md`, toMarkdown(report), "text/markdown;charset=utf-8");
    setMessage("Markdown saved.");
  };

  const exportPdf = async () => {
    setBusy(true);
    setMessage("Preparing the PDF…");
    try {
      const { renderReportPdf } = await import("@/lib/report-pdf");
      const blob = await renderReportPdf(report, window.location.origin);
      download(`${base}.pdf`, blob);
      setMessage("PDF saved.");
    } catch (err) {
      setMessage(`Couldn't build the PDF: ${(err as Error).message}. The Markdown export still works.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={exportMarkdown}>
        <FileDown aria-hidden="true" size={18} strokeWidth={1.5} />
        Export Markdown
      </Button>
      <Button onClick={exportPdf} disabled={busy} aria-busy={busy}>
        <FileDown aria-hidden="true" size={18} strokeWidth={1.5} />
        {busy ? "Preparing PDF…" : "Export PDF"}
      </Button>
      <span role="status" aria-live="polite" className="text-[13px] leading-5 text-slate">
        {message}
      </span>
    </div>
  );
}
