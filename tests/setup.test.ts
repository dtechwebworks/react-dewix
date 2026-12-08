import { describe, expect, it } from "vitest";
import * as reactDewix from "../src/index.js";

describe("react-dewix package setup", () => {
  it("loads the package entrypoint cleanly", () => {
    expect(reactDewix).toBeDefined();
    expect(typeof reactDewix).toBe("object");
  });
});
