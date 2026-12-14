import { describe, expect, it } from "vitest";
import messages from "../../../messages/fr.json";
import { isActivePath, NAV_ITEMS } from "./nav-items";

describe("navigation", () => {
  it("expose les quatre onglets, tous traduits", () => {
    expect(NAV_ITEMS.map((item) => item.key)).toEqual([
      "home",
      "training",
      "nutrition",
      "progress",
    ]);
    for (const item of NAV_ITEMS) expect(messages.Nav[item.key]).toBeTruthy();
  });

  it("ouvre la cuisine sur le menu tout en couvrant toute la section", () => {
    const kitchen = NAV_ITEMS.find((item) => item.key === "nutrition");
    expect(kitchen?.href).toBe("/nutrition/plan");
    expect(kitchen?.section).toBe("/nutrition");
    expect(isActivePath("/nutrition/shopping", kitchen?.section ?? "")).toBe(true);
  });

  it("ne marque l'accueil actif que sur la page d'accueil", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/nutrition", "/")).toBe(false);
  });

  it("garde une section active sur ses sous-pages, sans confondre les préfixes", () => {
    expect(isActivePath("/nutrition/diary", "/nutrition")).toBe(true);
    expect(isActivePath("/nutrition-plan", "/nutrition")).toBe(false);
  });
});
