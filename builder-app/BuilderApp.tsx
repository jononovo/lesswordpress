import { useEffect, useState } from "react";
import { builderApiClient } from "./builder-api-client";

type BuilderApiStatus = "checking" | "reachable" | "unreachable";

export function BuilderApp() {
  const [builderApiStatus, setBuilderApiStatus] = useState<BuilderApiStatus>("checking");

  useEffect(() => {
    builderApiClient.api.health
      .$get()
      .then((response) => setBuilderApiStatus(response.ok ? "reachable" : "unreachable"))
      .catch(() => setBuilderApiStatus("unreachable"));
  }, []);

  return (
    <main>
      <h1>LessWordPress</h1>
      <p>Builder API: {builderApiStatus}</p>
    </main>
  );
}
