import { redirect } from "next/navigation";
import { getGateSession } from "@/lib/gate/session";
import { sanitizeReturnTo } from "@/lib/gate/returnTo";
import { GateForm } from "@/components/gate/GateForm";
import { Emblem } from "@/components/brand/Emblem";
import { Wordmark } from "@/components/brand/Wordmark";
import { PucukRebung } from "@/components/brand/PucukRebung";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ from?: string }>;
}

export default async function EntrancePage({ searchParams }: PageProps) {
  const sp = await searchParams;
  let session: Awaited<ReturnType<typeof getGateSession>> | null = null;
  try {
    session = await getGateSession();
  } catch {
    // Session secret unconfigured — fall through to a disabled form state.
  }

  const returnTo = sanitizeReturnTo(sp.from);

  if (session?.gatePassed) {
    redirect(returnTo);
  }

  const publicSite = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? "https://malaysiayouthmun.com/";

  return (
    <main
      className="relative min-h-dvh w-full overflow-x-hidden"
      style={{ background: "var(--color-navy)" }}
    >
      {/* Restrained songket edge — guide p.07, "edge band" usage only, never behind body copy. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-6 opacity-70">
        <PucukRebung height={24} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 rotate-180 opacity-70">
        <PucukRebung height={24} />
      </div>

      <div className="mx-auto flex min-h-dvh max-w-[400px] flex-col items-center justify-center px-6 py-16">
        <Emblem variant="darkbg" size={120} />
        <div className="mt-6">
          <Wordmark size="md" />
        </div>

        <h1
          className="mt-10 text-center font-display text-ivory text-xl"
          style={{ letterSpacing: "0.02em" }}
        >
          Secretariat Portal
        </h1>
        <p className="mt-3 text-center text-sm text-ivory/70">
          Enter the Secretariat password to continue.
        </p>

        <div className="mt-8 w-full">
          <GateForm returnTo={returnTo} />
        </div>

        <div className="mt-10 w-full border-t border-ivory/15 pt-6 text-center">
          <p className="text-xs text-ivory/60">Looking for the public conference website?</p>
          <a
            href={publicSite}
            rel="noopener"
            className="mt-3 inline-flex w-full items-center justify-center rounded-sm border border-ivory/30 px-5 py-3 font-label text-xs uppercase text-ivory transition hover:border-gold hover:text-gold"
            style={{ letterSpacing: "0.18em" }}
          >
            Visit Malaysia Youth MUN
          </a>
        </div>
      </div>
    </main>
  );
}
