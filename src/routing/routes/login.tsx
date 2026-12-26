import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "../../modules/login/LoginPage";
import { parseLoginSearch } from "../../session";
import { hardNavigate } from "../../navigation";

/** 登录页在外框之外。 */
export const Route = createFileRoute("/login")({
  validateSearch: parseLoginSearch,
  component: function LoginRoute() {
    const { redirect } = Route.useSearch();
    return <LoginPage redirect={redirect} onSignedIn={hardNavigate} />;
  },
});
