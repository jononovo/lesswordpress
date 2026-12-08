import type { ReactNode } from "react";
import { SignOutLink } from "../member-sign-in/SignOutLink";
import { useSignedInMember } from "../member-sign-in/signed-in-member-context";

interface TopBarProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

/** Hosted's header for the top-level screens: the title, the screen's actions, and who is signed in. */
export function TopBar({ title, subtitle, actions }: TopBarProps) {
  const { signedInMember } = useSignedInMember();
  return (
    <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
      <div>
        <h1 className="text-lg font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="text-sm text-neutral-500">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-3">
        {actions}
        <div className="flex items-center gap-3 border-l border-neutral-200 pl-3">
          <span className="hidden text-sm text-neutral-600 sm:inline">{signedInMember.email}</span>
          <SignOutLink />
        </div>
      </div>
    </header>
  );
}
