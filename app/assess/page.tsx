import Link from "next/link";
import { Suspense } from "react";
import { AssessApp } from "@/components/assess/AssessApp";
import { SiteFooter, SiteHeader } from "@/components/site";

export const metadata = { title: "Assess a repo · CodeSense" };

export default function AssessPage() {
  return (
    <>
      <SiteHeader wide>
        <Link href="/how-it-works" className="text-[15px] text-slate no-underline hover:text-ink">How it works</Link>
      </SiteHeader>
      <main>
        <Suspense fallback={<p className="mx-auto max-w-[1440px] px-8 py-6 text-slate">Loading…</p>}>
          <AssessApp />
        </Suspense>
      </main>
      <SiteFooter wide />
    </>
  );
}
