import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { builderApiErrorMessage } from "./builder-api-error-message";

interface BuilderApiData<Data> {
  /**
   * What the last load answered. It stays while the data reloads, or loads
   * for a new `loadKey`, as hosted's pages stay until the next one is ready.
   * A failed load for a new key clears it.
   */
  data: Data | undefined;
  /** Why the last load failed, as screens show it; a failed reload keeps the data it had. */
  loadError: string | undefined;
  /** Loads again, as hosted's screens refresh after a change, and resolves once the load has ended. */
  reload: () => Promise<void>;
}

interface BuilderApiLoadResult<Data> {
  loadKey: string;
  data?: Data;
  loadError?: string;
}

/**
 * Loads a screen's data from the builder API, again whenever `loadKey`
 * (what the data is for, such as a site id or the inbox's filters)
 * changes, and on `reload`. An answer that a newer load overtook is
 * dropped, so a slow one never shows over a newer one.
 */
export function useBuilderApiData<Data>(loadData: () => Promise<Data>, loadKey: string): BuilderApiData<Data> {
  const [loadResult, setLoadResult] = useState<BuilderApiLoadResult<Data>>();
  const latestLoadData = useRef(loadData);
  const latestLoadNumber = useRef(0);

  useLayoutEffect(() => {
    latestLoadData.current = loadData;
  });

  const reload = useCallback(async () => {
    const loadNumber = ++latestLoadNumber.current;
    try {
      const data = await latestLoadData.current();
      if (loadNumber === latestLoadNumber.current) setLoadResult({ loadKey, data });
    } catch (loadFailure) {
      if (loadNumber !== latestLoadNumber.current) return;
      const loadError = builderApiErrorMessage(loadFailure);
      setLoadResult((previousResult) => ({ loadKey, data: previousResult?.loadKey === loadKey ? previousResult.data : undefined, loadError }));
    }
  }, [loadKey]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data: loadResult?.data, loadError: loadResult?.loadKey === loadKey ? loadResult.loadError : undefined, reload };
}
