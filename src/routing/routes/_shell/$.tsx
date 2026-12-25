import { createFileRoute } from "@tanstack/react-router";
import { NotFoundPage } from "../../../app/NotFoundPage";

/** 外壳内未匹配的任意子路径：在已登录外框主区渲染统一的页面不存在视图。 */
export const Route = createFileRoute("/_shell/$")({
  component: NotFoundPage,
});
