import { describe, expect, it } from "vitest";
import { interp, snapPct } from "./interp";

describe("interp", () => {
  const xs = [100, 200, 300];
  const ys = [0, 1000, -500];
  it("hits points exactly", () => {
    expect(interp(xs, ys, 200)).toBe(1000);
  });
  it("is linear between points", () => {
    expect(interp(xs, ys, 150)).toBe(500);
    expect(interp(xs, ys, 250)).toBe(250);
  });
  it("clamps outside the window", () => {
    expect(interp(xs, ys, 50)).toBe(0);
    expect(interp(xs, ys, 400)).toBe(-500);
  });
  it("snaps to 0.25%", () => {
    expect(snapPct(1.13)).toBe(1.25);
    expect(snapPct(-2.12)).toBe(-2.0);
  });
});
