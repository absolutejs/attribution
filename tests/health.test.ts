import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  GoogleDataManagerError,
  sendGoogleAdsDataManagerConversion,
  type GoogleDataManagerOptions,
} from "../src/googleAds";
import {
  clearAttributionHealthLog,
  createAttributionHealthChecks,
  type AttributionHealthCheckName,
} from "../src/health";

beforeEach(() => clearAttributionHealthLog());
afterEach(() => clearAttributionHealthLog());

const run = async (name: AttributionHealthCheckName) => {
  const check = createAttributionHealthChecks({ graceMs: 0 }).find(
    (entry) => entry.name === name,
  );
  if (!check) throw new Error(`no check ${name}`);
  return check.check();
};

const conversion = {
  consent: {
    adPersonalization: "denied" as const,
    adUserData: "granted" as const,
  },
  eventTimestamp: "2026-12-21T00:00:00.000Z",
  identifiers: { gclid: "click-1" },
  transactionId: "order-1",
};
const options = (
  extra: Partial<GoogleDataManagerOptions>,
): GoogleDataManagerOptions => ({
  accessToken: async () => "token",
  accountId: "123",
  conversionActionId: "456",
  ...extra,
});
const send = (extra: Partial<GoogleDataManagerOptions>) =>
  sendGoogleAdsDataManagerConversion(options(extra), conversion);
const rejection = async (extra: Partial<GoogleDataManagerOptions>) => {
  try {
    await send(extra);
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
};

describe("attribution health", () => {
  test("names its checks", () => {
    expect(createAttributionHealthChecks().map((check) => check.name)).toEqual([
      "attribution_conversions",
      "attribution_credentials",
    ]);
  });

  test("a delivered conversion passes", async () => {
    await send({
      fetch: async () => new Response(JSON.stringify({ requestId: "r" })),
    });
    expect((await run("attribution_conversions")).status).toBe("pass");
    expect((await run("attribution_credentials")).status).toBe("pass");
  });

  test("5xx is retryable and fails delivery; 400 is not retryable", async () => {
    for (let index = 0; index < 3; index += 1) {
      const error = await rejection({
        fetch: async () => new Response("down", { status: 503 }),
      });
      expect(error).toBeInstanceOf(GoogleDataManagerError);
      expect(error).toMatchObject({ retryable: true, status: 503 });
    }
    expect((await run("attribution_conversions")).status).toBe("fail");
    expect(
      await rejection({
        fetch: async () => new Response("bad", { status: 400 }),
      }),
    ).toMatchObject({ retryable: false, status: 400 });
  });

  test("Google that never answers times out, retryable", async () => {
    const error = await rejection({
      fetch: (_url, init) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          ),
        ),
      timeoutMs: 5,
    });
    expect(error).toMatchObject({ retryable: true, status: null });
    expect(String(error)).toContain("did not answer within 5 ms");
  });

  test("401 and a failing token provider fail credentials", async () => {
    expect(
      await rejection({
        fetch: async () => new Response("no", { status: 401 }),
      }),
    ).toMatchObject({ retryable: false, status: 401 });
    expect((await run("attribution_credentials")).status).toBe("fail");
    clearAttributionHealthLog();
    await rejection({
      accessToken: async () => {
        throw new Error("invalid_grant");
      },
    });
    expect((await run("attribution_credentials")).status).toBe("fail");
  });
});
