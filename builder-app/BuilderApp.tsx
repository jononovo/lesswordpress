import { Navigate, Route, Routes } from "react-router";
import { PageNotFound } from "./app-shell/PageNotFound";
import { RootShellLayout } from "./app-shell/RootShellLayout";
import { MasterFilesPage } from "./master-files/MasterFilesPage";
import { MemberSignInGate } from "./member-sign-in/MemberSignInGate";
import { MemberListPage } from "./members/MemberListPage";
import { OpenSiteLayout } from "./open-site/OpenSiteLayout";
import { PublishedSiteSettingsProvider } from "./published-sites/PublishedSiteSettingsProvider";
import { SiteDashboardPage } from "./site-dashboard/SiteDashboardPage";
import { SiteFilesPage } from "./site-files/SiteFilesPage";
import { SiteImagesPage } from "./site-images/SiteImagesPage";
import { SiteNewsPage } from "./site-news/SiteNewsPage";
import { SiteVersionsPage } from "./site-versions/SiteVersionsPage";
import { SiteListPage } from "./sites/SiteListPage";
import { SubmissionDetailPage } from "./submissions/SubmissionDetailPage";
import { SubmissionListPage } from "./submissions/SubmissionListPage";

/** The builder's screens by address, as hosted LessWordPress's pages. */
export function BuilderApp() {
  return (
    <MemberSignInGate>
      <PublishedSiteSettingsProvider>
        <Routes>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route element={<RootShellLayout />}>
            <Route path="dashboard" element={<SiteListPage />} />
            <Route path="submissions" element={<SubmissionListPage />} />
            <Route path="submissions/:submissionId" element={<SubmissionDetailPage />} />
            <Route path="members" element={<MemberListPage />} />
            <Route path="master-files" element={<MasterFilesPage />} />
            <Route path="*" element={<PageNotFound />} />
          </Route>
          <Route path="sites/:siteId" element={<OpenSiteLayout />}>
            <Route index element={<Navigate to="files" replace />} />
            <Route path="dashboard" element={<SiteDashboardPage />} />
            <Route path="files" element={<SiteFilesPage />} />
            <Route path="news" element={<SiteNewsPage />} />
            <Route path="versions" element={<SiteVersionsPage />} />
            <Route path="images" element={<SiteImagesPage />} />
          </Route>
        </Routes>
      </PublishedSiteSettingsProvider>
    </MemberSignInGate>
  );
}
