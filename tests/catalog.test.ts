import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "@prisma/client";
import { dataSources, metrics, syncCatalog } from "../lib/metrics";

type Row = { id: string } & Record<string, unknown>;

function fakePrisma(sourceRows: Row[], metricRows: Row[]) {
  const written: string[] = [];
  const table = (rows: Row[]) => ({
    findMany: async () => rows,
    upsert: async ({ where }: { where: { id: string } }) => written.push(where.id),
  });
  return { written, client: { dataSource: table(sourceRows), metric: table(metricRows) } as unknown as PrismaClient };
}

const sourceRows = dataSources.map((source) => ({ ...source }));
const metricRows = metrics.map((metric) => ({ ...metric, isDefault: Boolean(metric.isDefault) }));

test("a catalog that is up to date is only read", async () => {
  const { client, written } = fakePrisma(sourceRows, metricRows);
  await syncCatalog(client);
  assert.deepEqual(written, []);
});

test("missing and changed entries are written, and only those", async () => {
  const { client, written } = fakePrisma(
    sourceRows.slice(1),
    metricRows.map((row, index) => (index === 2 ? { ...row, name: "Old name" } : row)),
  );
  await syncCatalog(client);
  assert.deepEqual(written, [dataSources[0].id, metrics[2].id]);
});
