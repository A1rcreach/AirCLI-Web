import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { FilmGradeOverlay } from "./FilmGradeOverlay";

describe("FilmGradeOverlay", () => {
  it("渲染零依赖内联 SVG 胶片噪点与镜头暗角调色层", () => {
    const { container } = render(<FilmGradeOverlay />);
    const root = container.querySelector('[data-part="film-grade"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("feTurbulence")?.getAttribute("type")).toBe("fractalNoise");
    expect(container.querySelector(".ac-film-vignette")).not.toBeNull();
  });
});
