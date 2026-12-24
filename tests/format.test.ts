import assert from "node:assert/strict";
import test from "node:test";
import { formatMetricValue } from "../lib/format";

test("metric values keep their format per unit", () => {
  assert.equal(formatMetricValue(75532, "USD"), "$75,532");
  assert.equal(formatMetricValue(75532, "USD", { compact: true }), "$75.5K");
  assert.equal(formatMetricValue(4.25, "%"), "4.3%");
  assert.equal(formatMetricValue(51.26, "°F"), "51.3°F");
  assert.equal(formatMetricValue(12.34, "in"), "12.3 in");
  assert.equal(formatMetricValue(1234.6, "events"), "1,235 events");
  assert.equal(formatMetricValue(39431263, "people"), "39,431,263 people");
  assert.equal(formatMetricValue(38.94, "years"), "38.9 years");
  assert.equal(formatMetricValue(null, "USD"), "No data");
});
