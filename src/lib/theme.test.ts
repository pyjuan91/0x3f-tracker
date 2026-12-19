import problemset from "../../src-tauri/resources/problemset.json";
import { SURFACES, WORLD_STYLES, contrastRatio, getWorldStyle, worldColorVars } from "./theme";

describe("theme", () => {
  it("every world color meets AA on both surfaces", () => {
    for (const [id, s] of Object.entries(WORLD_STYLES)) {
      for (const k of ["panel", "bg"] as const) {
        expect(contrastRatio(s.light, SURFACES.light[k]), `${id} light/${k}`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(s.dark, SURFACES.dark[k]), `${id} dark/${k}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("mute meets AA", () => {
    for (const m of ["light", "dark"] as const) {
      expect(contrastRatio(SURFACES[m].mute, SURFACES[m].bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(SURFACES[m].mute, SURFACES[m].panel)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("covers all dataset topics", () => {
    for (const t of problemset.topics) expect(WORLD_STYLES).toHaveProperty(t.id);
  });

  it("fallback style", () => {
    const s = getWorldStyle("unknown", "Foo Bar Baz Qux");
    expect(s).toEqual({ code: "FBB", light: "#5b6472", dark: "#a9b8cc" });
  });

  it("contrastRatio black/white", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
  });

  it("worldColorVars", () => {
    expect(worldColorVars({ code: "X", light: "#111111", dark: "#eeeeee" })).toEqual({
      "--wc-l": "#111111",
      "--wc-d": "#eeeeee",
    });
  });
});
