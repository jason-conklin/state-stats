import { geoAlbers, geoAlbersUsa, geoPath, type GeoPermissibleObjects, type GeoProjection } from "d3-geo";
import type { Geometry } from "geojson";
import { getUSOutline, getUSStateFeatures } from "./mapData";

export type Point = [number, number];

export type StateShape = {
  id: string;
  name: string;
  d: string;
};

/**
 * Everything the map draws, already projected into one fixed frame. The projection is linear in
 * its scale, so the client fits this frame to any viewport with a single transform and never has
 * to project geometry again.
 */
export type MapGeometry = {
  states: StateShape[];
  /** The states merged into one shape, for the shadow under the map. */
  outline: string;
  bounds: [Point, Point];
  /** Points along the outlines of Alaska and California, which the legend can run into. */
  westernOutline: Point[];
  /** Lines every 10 degrees, and the ones halfway between them. */
  graticule: { major: string; minor: string };
  labels: {
    pacific: Point;
    atlantic: Point;
    atlanticCompact: Point;
    gulf: Point;
  };
};

const SCALE = 1300;
const TRANSLATE: Point = [487.5, 305];

const GRID_STEP = 5;
const GRID_WEST = -180;
const GRID_EAST = -10;
const GRID_SOUTH = -60;
const GRID_NORTH = 85;

/** The lower 48's part of geoAlbersUsa, without its clipping, so it also covers the oceans. */
const mainland = geoAlbers().scale(SCALE).translate(TRANSLATE);

function projectMainland(longitude: number, latitude: number): Point {
  const point = mainland([longitude, latitude]);
  if (!point) throw new Error(`Cannot project ${longitude}, ${latitude}`);
  return point;
}

const format = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * Meridians and parallels in the mainland's projection. On a conic projection every meridian is a
 * straight line and every parallel an arc around the point where the meridians meet, so two points
 * and a radius describe each line exactly.
 */
function buildGraticule(): MapGeometry["graticule"] {
  const [centralX, y0] = projectMainland(-96, 0);
  const [x1, y1] = projectMainland(-36, 0);
  const [x2, y2] = projectMainland(-36, 60);
  const apex: Point = [centralX, y1 + ((centralX - x1) * (y2 - y1)) / (x2 - x1)];
  if (!(apex[1] < y0)) throw new Error("The meridians should meet north of the map");

  const lines = { major: "", minor: "" };
  const add = (degrees: number, line: string) => {
    lines[degrees % 10 === 0 ? "major" : "minor"] += line;
  };

  for (let longitude = GRID_WEST; longitude <= GRID_EAST; longitude += GRID_STEP) {
    add(longitude, `M${format(projectMainland(longitude, GRID_NORTH))}L${format(projectMainland(longitude, GRID_SOUTH))}`);
  }
  for (let latitude = GRID_SOUTH; latitude <= GRID_NORTH; latitude += GRID_STEP) {
    const radius = (projectMainland(-96, latitude)[1] - apex[1]).toFixed(1);
    add(
      latitude,
      `M${format(projectMainland(GRID_WEST, latitude))}A${radius} ${radius} 0 0 0 ${format(projectMainland(GRID_EAST, latitude))}`,
    );
  }
  return lines;
}

const WESTERN_STATE_IDS = new Set(["02", "06"]);

/** A state's outline as points about four units apart, which is plenty to tell what covers it. */
function sampleOutline(project: GeoProjection, geometry: Geometry): Point[] {
  const polygons =
    geometry.type === "MultiPolygon" ? geometry.coordinates : geometry.type === "Polygon" ? [geometry.coordinates] : [];
  const points = new Map<string, Point>();
  for (const [ring] of polygons) {
    for (const [longitude, latitude] of ring) {
      const projected = project([longitude, latitude]);
      if (!projected) continue;
      const point: Point = [Math.round(projected[0] / 4) * 4, Math.round(projected[1] / 4) * 4];
      points.set(point.join(), point);
    }
  }
  return [...points.values()];
}

let cached: MapGeometry | null = null;

export function getMapGeometry(excludedStateIds: ReadonlySet<string>): MapGeometry {
  if (cached) return cached;

  const projection = geoAlbersUsa().scale(SCALE).translate(TRANSLATE);
  const path = geoPath(projection).digits(2);
  const features = getUSStateFeatures().filter(
    // The atlas also holds the territories, which this projection cannot place.
    (feature) => feature.properties.name && !excludedStateIds.has(feature.properties.stateId),
  );

  cached = {
    states: features.map((feature) => ({
      id: feature.properties.stateId,
      name: feature.properties.name ?? feature.properties.stateId,
      d: path(feature as GeoPermissibleObjects) ?? "",
    })),
    outline: path(getUSOutline(features.map((feature) => feature.properties.stateId))) ?? "",
    bounds: path.bounds({ type: "FeatureCollection", features } as GeoPermissibleObjects),
    westernOutline: features
      .filter((feature) => WESTERN_STATE_IDS.has(feature.properties.stateId))
      .flatMap((feature) => sampleOutline(projection, feature.geometry)),
    graticule: buildGraticule(),
    labels: {
      pacific: projectMainland(-127.2, 35.6),
      atlantic: projectMainland(-67.8, 36.2),
      atlanticCompact: projectMainland(-70.6, 36.2),
      gulf: projectMainland(-90, 29.5),
    },
  };
  return cached;
}
