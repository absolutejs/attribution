import { afterEach, expect, test } from "bun:test";
import {
  clearAttributionHealthLog,
  attributionHealthEvents,
  recordAttributionFailure,
} from "../src/healthLog";

afterEach(() => clearAttributionHealthLog());

test("an unparseable response is classified invalid", () => {
  recordAttributionFailure(
    "conversions",
    "api",
    new Error("invalid JSON response from server"),
  );
  expect(attributionHealthEvents("conversions").at(-1)?.kind).toBe("invalid");
});
