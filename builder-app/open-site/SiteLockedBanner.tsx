import { Lock } from "lucide-react";
import { Notice } from "../builder-ui/Notice";

/** Hosted's banner on a locked site's Files, News and Images screens, in the words of the API's refusal. */
export function SiteLockedBanner() {
  return (
    <Notice tone="warn" title="Site is locked">
      <span className="inline-flex items-center gap-1.5">
        <Lock className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
        <span>
          Unlock from the dashboard to edit. New files under <code className="font-mono text-xs">pages/news/</code> are still allowed.
        </span>
      </span>
    </Notice>
  );
}
