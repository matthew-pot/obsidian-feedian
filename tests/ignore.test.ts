import { describe, expect, it } from "vitest";
import { folderFilter, nextFilters } from "../src/ignore";

describe("excluding the article folder from search", () => {
  it("writes a folder the way Obsidian does", () => {
    expect(folderFilter("Feeds")).toBe("Feeds/");
    expect(folderFilter("/Reading/Feeds/")).toBe("Reading/Feeds/");
  });
  it("adds the folder and remembers that it added it", () => {
    expect(nextFilters(["Templates/"], null, "Feeds/")).toEqual({ filters: ["Templates/", "Feeds/"], added: "Feeds/" });
  });
  it("removes only what it added", () => {
    expect(nextFilters(["Templates/", "Feeds/"], "Feeds/", null)).toEqual({ filters: ["Templates/"], added: null });
  });
  it("leaves a filter the user added alone", () => {
    expect(nextFilters(["Feeds/"], null, "Feeds/")).toEqual({ filters: ["Feeds/"], added: null });
    expect(nextFilters(["Feeds/"], null, null)).toEqual({ filters: ["Feeds/"], added: null });
  });
  it("follows the folder when it is renamed", () => {
    expect(nextFilters(["Templates/", "Feeds/"], "Feeds/", "News/")).toEqual({ filters: ["Templates/", "News/"], added: "News/" });
  });
});
