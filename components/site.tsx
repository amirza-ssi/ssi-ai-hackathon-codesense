import Link from "next/link";
import { Logo } from "./ui";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader({ children, wide }: { children?: React.ReactNode; wide?: boolean }) {
  return (
    <header className="border-b border-line bg-surface">
      <nav aria-label="Main" className={`mx-auto flex ${wide ? "max-w-[1440px]" : "max-w-[1200px]"} flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8`}>
        <Link href="/" aria-label="CodeSense home" className="flex min-h-11 items-center no-underline">
          <Logo />
        </Link>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {children}
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter({ wide }: { wide?: boolean }) {
  return (
    <footer className="border-t border-line">
      <div className={`mx-auto flex ${wide ? "max-w-[1440px]" : "max-w-[1200px]"} flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-8`}>
        <Logo size={16} />
        <p className="m-0 max-w-[600px] text-[13px] leading-5 text-slate">
          A first pass that speeds engineers up, never a replacement for their review. Built for the SSI Agentic AI Hackathon.
        </p>
      </div>
    </footer>
  );
}
