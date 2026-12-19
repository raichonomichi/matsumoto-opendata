import { expect, it } from "vitest";
import towns from "../data/car-free-towns.json";
import { findTown, townName } from "./car-free-address";

it("resolves every town suggestion to its own representative point", () => {
  for (const town of towns) expect(findTown(townName(town))).toEqual(town);
});

it("matches the longest normalized town before the house number", () => {
  for (const name of ["中山台", "蟻ケ崎台", "宮渕本村"]) {
    expect(findTown(`長野県松本市${name}12-3`)?.town).toBe(name);
  }
  expect(findTown("松本市深志１丁目1-1")?.town).toBe("深志一丁目");
  expect(findTown("松本市")).toBeUndefined();
});
