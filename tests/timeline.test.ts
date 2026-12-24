import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { YearTimeline } from "../components/map/YearTimeline";
import { describeCoverage, getYearPosition, getYearTicks } from "../lib/timeline";

const range = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
const census = range(2005, 2024).filter((year) => year !== 2020);
const render = (years: number[], year: number) =>
  renderToStaticMarkup(createElement(YearTimeline, { years, year, onYearChange() {}, onDragStart() {} }));

test("the coverage names the range and what is missing from it", () => {
  assert.equal(describeCoverage(range(2000, 2025)), "2000–2025");
  assert.equal(describeCoverage(census), "2005–2024, except 2020");
  assert.equal(describeCoverage([2010, 2011, 2014]), "2010–2014, except 2012 and 2013");
  assert.equal(describeCoverage([2000, 2010, 2020]), "2000–2020, with gaps");
  assert.equal(describeCoverage([2024]), "2024 only");
  assert.equal(describeCoverage([]), "none");
});

test("every year has a tick, and labels keep clear of the ends", () => {
  const ticks = getYearTicks(2005, 2024);
  assert.equal(ticks.length, 20);
  const labels = (first: number, last: number) =>
    getYearTicks(first, last).flatMap((tick) => (tick.label ? [tick.year] : []));
  assert.deepEqual(labels(2005, 2024), [2005, 2010, 2015, 2020, 2024]);
  assert.deepEqual(labels(2000, 2021), [2000, 2005, 2010, 2015, 2021]);
  assert.deepEqual(labels(2024, 2024), [2024]);
  assert.equal(getYearPosition(2015, 2005, 2025), 0.5);
});

test("the timeline copes with a single year, no years and a missing year", () => {
  assert.match(render([2024], 2024), /2024 only/);
  assert.doesNotMatch(render([2024], 2024), /<input/);
  assert.match(render([], 2024), /none/);
  assert.match(render(census, 2020), /No data for 2020/);
  assert.match(render(census, 2020), /aria-valuetext="2020, no data"/);
  assert.match(render(census, 1999), /value="2005"/);
});
