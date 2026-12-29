// Package-owned offline checks. Only static call metadata is inspected.
const targets = [
  { from: "@absolutejs/attribution", name: "createAttributionStore" },
  { from: "@absolutejs/attribution/google-ads", name: "createGoogleAdsTag" },
  { from: "@absolutejs/attribution/reddit", name: "createRedditPixel" },
];
function inspect(input, { absent, unknown }) {
  function attribution(r) {
    if (r.api !== "createAttributionStore") return;
    r.optionalText("key");
    if (r.get("storage") !== absent)
      r.methods("storage", "getItem", "setItem", "removeItem");
  }
  attribution(input);
}
export default {
  contract: 1,
  check(context) {
    if (!context.reviewSource)
      return [
        {
          id: "source",
          label: "attribution diagnostics",
          status: "skip",
          detail: "Use Doctor 0.147.0 or later for package source checks.",
        },
      ];
    return context.reviewSource(targets, inspect);
  },
};
