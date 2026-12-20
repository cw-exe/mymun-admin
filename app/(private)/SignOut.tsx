"use client";

import { useRouter } from "next/navigation";

export function SignOut() {
  const router = useRouter();
  const onClick = async () => {
    await fetch("/api/gate/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-sm border border-ivory/20 px-3 py-2 font-label text-xs uppercase text-ivory/80 transition hover:border-gold hover:text-gold"
      style={{ letterSpacing: "0.18em" }}
    >
      Sign out
    </button>
  );
}
