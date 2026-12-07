import { Navigate, Route, Routes } from "react-router";
import { PageNotFound } from "./app-shell/PageNotFound";
import { RootShellLayout } from "./app-shell/RootShellLayout";
import { MemberSignInGate } from "./member-sign-in/MemberSignInGate";

/** The builder's screens by address, as hosted LessWordPress's pages. */
export function BuilderApp() {
  return (
    <MemberSignInGate>
      <Routes>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route element={<RootShellLayout />}>
          <Route path="*" element={<PageNotFound />} />
        </Route>
      </Routes>
    </MemberSignInGate>
  );
}
