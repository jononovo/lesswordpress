import { Navigate, Route, Routes } from "react-router";
import { PageNotFound } from "./app-shell/PageNotFound";
import { RootShellLayout } from "./app-shell/RootShellLayout";
import { MemberSignInGate } from "./member-sign-in/MemberSignInGate";
import { MemberListPage } from "./members/MemberListPage";
import { OpenSiteLayout } from "./open-site/OpenSiteLayout";
import { PublishedSiteSettingsProvider } from "./published-sites/PublishedSiteSettingsProvider";
import { SiteDashboardPage } from "./site-dashboard/SiteDashboardPage";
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
            <Route path="members" element={<MemberListPage />} />
            <Route path="*" element={<PageNotFound />} />
          </Route>
          <Route path="sites/:siteId" element={<OpenSiteLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<SiteDashboardPage />} />
          </Route>
        </Routes>
      </PublishedSiteSettingsProvider>
    </MemberSignInGate>
  );
}
