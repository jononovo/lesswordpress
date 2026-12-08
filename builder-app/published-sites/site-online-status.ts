/** A site's two counts of changes to its live version, as the builder API answers them with the site. */
interface SiteLiveVersionChangeCounts {
  liveVersionChangeCount: number;
  /** The count the version last put online was built from; null until the site is first put online. */
  onlineLiveVersionChangeCount: number | null;
}

/** Is the live version online as it is now: was the version last put online built from its latest change? */
export function siteLiveVersionIsOnline(site: SiteLiveVersionChangeCounts): boolean {
  return site.onlineLiveVersionChangeCount === site.liveVersionChangeCount;
}

/** Has the site been put online at least once? Until then its addresses lead nowhere. */
export function siteHasBeenPutOnline(site: Pick<SiteLiveVersionChangeCounts, "onlineLiveVersionChangeCount">): boolean {
  return site.onlineLiveVersionChangeCount !== null;
}
