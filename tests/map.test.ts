import assert from "node:assert/strict";
import test from "node:test";
import { geoAlbersUsa, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { placeTooltip } from "../components/map/tooltipPlacement";
import { getUSStateFeatures } from "../lib/mapData";
import { getMapGeometry } from "../lib/mapGeometry";
import { fitMap, placeLegend } from "../lib/mapLayout";

const geometry = getMapGeometry(new Set(["11"]));

test("the map has an outline for each of the 50 states and nothing else", () => {
  assert.equal(geometry.states.length, 50);
  assert.ok(geometry.states.every(({ d, name }) => d.startsWith("M") && name));
  assert.ok(geometry.outline.startsWith("M"));
});

test("fitting the prepared geometry matches projecting it for the viewport", () => {
  const features = getUSStateFeatures().filter(({ properties }) => geometry.states.some(({ id }) => id === properties.stateId));
  const collection = { type: "FeatureCollection", features } as GeoPermissibleObjects;

  for (const [width, height, padding, top] of [
    [1811, 900, 24, 105],
    [700, 900, 21, 21],
  ]) {
    const fit = fitMap(geometry.bounds, { width, height });
    const projection = geoAlbersUsa().fitExtent([[padding, top], [width - padding, height - padding]], collection);
    const expected = geoPath(projection).bounds(collection);
    const actual = geometry.bounds.map(([x, y]) => [fit.x + fit.scale * x, fit.y + fit.scale * y]);
    for (const corner of [0, 1]) {
      for (const axis of [0, 1]) {
        assert.ok(Math.abs(actual[corner][axis] - expected[corner][axis]) < 0.5, `${width}x${height}: ${actual} vs ${expected}`);
      }
    }
  }
});

test("on phones the spare height is shared above and below the map", () => {
  const gaps = (width: number, height: number) => {
    const fit = fitMap(geometry.bounds, { width, height });
    const legend = placeLegend(geometry.bounds, geometry.westernOutline, { width, height });
    assert.equal(legend.coversMap, false);
    return [fit.y + fit.scale * geometry.bounds[0][1], legend.y - (fit.y + fit.scale * geometry.bounds[1][1])];
  };

  const [above, below] = gaps(390, 660);
  assert.ok(above > 30 && Math.abs(above - below) < 1, `${above} above, ${below} below`);
  assert.deepEqual(gaps(390, 480).map(Math.round), [6, 6]);
});

test("the legend starts below the map where it fits, and always on screen", () => {
  for (const [width, height] of [[740, 1180], [944, 1366], [700, 900]]) {
    const fit = fitMap(geometry.bounds, { width, height });
    const { y } = placeLegend(geometry.bounds, geometry.westernOutline, { width, height });
    assert.ok(y > fit.y + fit.scale * geometry.bounds[1][1], `${width}x${height} covers the map`);
    assert.ok(y + 160 <= height, `${width}x${height} runs off screen`);
  }
  assert.equal(placeLegend(geometry.bounds, geometry.westernOutline, { width: 1811, height: 900 }).y, 580);
  assert.equal(placeLegend(geometry.bounds, geometry.westernOutline, { width: 1200, height: 600 }).y, 440);
});

test("the legend knows where it would cover the states", () => {
  const covers = (width: number, height: number) =>
    placeLegend(geometry.bounds, geometry.westernOutline, { width, height }).coversMap;
  assert.equal(covers(1286, 768), true);
  assert.equal(covers(1100, 820), true);
  assert.equal(covers(1811, 900), false);
  assert.equal(covers(1840, 1080), false);
  assert.equal(covers(740, 1180), false);
});

test("parallels are drawn on the arcs the projection gives", () => {
  // The 40th parallel at two longitudes must lie on one of the grid's circles.
  const projection = geoAlbersUsa().scale(1300).translate([487.5, 305]);
  const arcs = [
    ...geometry.graticule.major.matchAll(/M([-\d.]+) ([-\d.]+)A([\d.]+) [\d.]+ 0 0 0 ([-\d.]+) ([-\d.]+)/g),
  ].map((match) => match.slice(1).map(Number));
  const [x0, y0] = projection([-96, 40])!;
  const [x1, y1] = projection([-80, 40])!;
  const onArc = arcs.some(([ax, ay, radius, bx, by]) => {
    // The circle's center is north of the arc, on the perpendicular through the chord's middle.
    const chord = Math.hypot(bx - ax, by - ay);
    const height = Math.sqrt(radius ** 2 - (chord / 2) ** 2);
    const cx = (ax + bx) / 2 + (height * (by - ay)) / chord;
    const cy = (ay + by) / 2 - (height * (bx - ax)) / chord;
    return [
      [x0, y0],
      [x1, y1],
    ].every(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - radius) < 0.5);
  });
  assert.ok(onArc);
});

const bounds = { left: 80, top: 0, right: 1440, bottom: 900 };
const size = { width: 224, height: 105 };

test("the tooltip keeps one offset away from the edges", () => {
  assert.deepEqual(placeTooltip({ x: 500, y: 300 }, size, bounds), { x: 514, y: 316 });
  assert.deepEqual(placeTooltip({ x: 700, y: 450 }, size, bounds), { x: 714, y: 466 });
});

test("the tooltip stays inside the map and never under the cursor", () => {
  for (let x = bounds.left; x <= bounds.right; x += 10) {
    for (let y = bounds.top; y <= bounds.bottom; y += 10) {
      const at = placeTooltip({ x, y }, size, bounds);
      assert.ok(at.x >= bounds.left && at.x + size.width <= bounds.right, `x ${x},${y}`);
      assert.ok(at.y >= bounds.top && at.y + size.height <= bounds.bottom, `y ${x},${y}`);
      const covers = x >= at.x && x <= at.x + size.width && y >= at.y && y <= at.y + size.height;
      assert.ok(!covers, `covers the cursor at ${x},${y}`);
    }
  }
});
