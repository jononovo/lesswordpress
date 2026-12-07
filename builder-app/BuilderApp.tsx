import { Navigate, Route, Routes } from "react-router";
import { PageNotFound } from "./app-shell/PageNotFound";
import { RootShellLayout } from "./app-shell/RootShellLayout";
import { MemberSignInGate } from "./member-sign-in/MemberSignInGate";
import { PublishedSiteSettingsProvider } from "./published-sites/PublishedSiteSettingsProvider";
import { SiteListPage } from "./sites/SiteListPage";

/** The builder's screens by address, as hosted LessWordPress's pages. */
export function BuilderApp() {
  return (
    <MemberSignInGate>
      <PublishedSiteSettingsProvider>
        <Routes>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route element={<RootShellLayout />}>
            <Route path="dashboard" element={<SiteListPage />} />
            <Route path="*" element={<PageNotFound />} />
          </Route>
        </Routes>
      </PublishedSiteSettingsProvider>
    </MemberSignInGate>
  );
}
