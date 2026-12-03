import { describe, expect, it } from "vitest";
import { demoData } from "@/features/memories/demo";
import { ageInMonths, applyFilters, defaultFilters } from "@/features/memories/model";
describe("journal dates and filters", () => {
  it("uses the memory date and handles short calendar months", () => {
    expect(ageInMonths("2022-01-31","2022-02-28")).toBe(1);
    expect(ageInMonths("2020-02-29","2024-02-28")).toBe(47);
    expect(ageInMonths("2022-04-01","2022-03-30")).toBeNull();
    expect(ageInMonths("","2022-03-30")).toBeNull();
  });
  it("preserves Emily’s original spelling and approximate age with no invented dates", () => {
    const demo=demoData("he");
    expect(demo.children[0]).toMatchObject({birthDate:"",approximateAge:4});
    expect(demo.memories[0]).toMatchObject({content:"רישותים",correctWord:"שירותים",date:""});
    expect(applyFilters(demo.memories,demo.children,{...defaultFilters,query:"שירותים"}).map(m=>m.id)).toEqual(["emily-word"]);
  });
  it("combines category, audio, dates and child search", () => {
    const demo=demoData("en");
    const list=applyFilters(demo.memories,demo.children,{...defaultFilters,category:"audio",query:"EmIlY",from:"2026-05-01",to:"2026-05-19"});
    expect(list.map(m=>m.id)).toEqual(["song"]);
  });
});