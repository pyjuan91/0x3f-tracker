/// <reference types="vite/client" />
import html from "../../index.html?raw";
import { applyThemePref, loadThemePref, nextThemePref, saveThemePref } from "./themePref";

const root = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  delete root.dataset.theme;
});

describe("themePref", () => {
  it("defaults to system, also for unknown values", () => {
    expect(loadThemePref()).toBe("system");
    localStorage.setItem("ox3f.theme", "purple");
    expect(loadThemePref()).toBe("system");
  });

  it("saves light and dark; system clears the key", () => {
    saveThemePref("dark");
    expect(localStorage.getItem("ox3f.theme")).toBe("dark");
    expect(loadThemePref()).toBe("dark");
    saveThemePref("system");
    expect(localStorage.getItem("ox3f.theme")).toBeNull();
  });

  it("apply sets data-theme; system removes it so CSS follows the OS", () => {
    applyThemePref("light");
    expect(root.dataset.theme).toBe("light");
    applyThemePref("system");
    expect(root).not.toHaveAttribute("data-theme");
  });

  it.each([
    ["light", ["light", "dark", "system"]],
    ["dark", ["dark", "light", "system"]],
  ] as const)("cycles through every choice starting at %s", (first, expected) => {
    const a = nextThemePref("system", first);
    const b = nextThemePref(a, first);
    expect([a, b, nextThemePref(b, first)]).toEqual(expected);
  });
});

describe("early theme script in index.html", () => {
  const code = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
  const run = () => new Function(code)();

  it.each(["light", "dark"])("applies a saved %s theme before the app loads", (t) => {
    localStorage.setItem("ox3f.theme", t);
    run();
    expect(root.dataset.theme).toBe(t);
  });

  it("is inside <head> and ignores unknown values", () => {
    expect(code).not.toBe("");
    expect(html.indexOf("<script>")).toBeLessThan(html.indexOf("</head>"));
    localStorage.setItem("ox3f.theme", "purple");
    run();
    expect(root).not.toHaveAttribute("data-theme");
  });
});
