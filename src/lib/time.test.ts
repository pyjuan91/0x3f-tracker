import { formatRelative } from "./time";

const now = new Date("2026-12-18T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe("formatRelative", () => {
  it("null is never synced", () => expect(formatRelative(null, now)).toBe("never synced"));
  it("under a minute", () => expect(formatRelative(ago(59_000), now)).toBe("just now"));
  it("minutes", () => expect(formatRelative(ago(5 * 60_000), now)).toBe("5m ago"));
  it("hours", () => expect(formatRelative(ago(3 * 3_600_000), now)).toBe("3h ago"));
  it("days", () => expect(formatRelative(ago(2 * 86_400_000), now)).toBe("2d ago"));
});
