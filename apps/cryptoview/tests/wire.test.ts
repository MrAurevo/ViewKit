// Copyright (C) 2026 Mr-Aurevo-X
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import test from "node:test";
import { feedsKey } from "../src/lib/feeds";
import type { FeedConfig, WirePayload } from "../src/lib/types";
import { loadWire } from "../src/lib/wire";

const NEWS: FeedConfig = { id: "news", outlet: "Bon", url: "https://news.example/rss", homepage: "https://news.example", desk: "fr", category: "politique", language: "fr", kind: "presse", weight: 1, limit: 10 };
const ANALYSES: FeedConfig = { ...NEWS, id: "pros", url: "https://pros.example/rss", desk: "analyses" };
const feeds = [NEWS];

const rss = () => `<rss><channel><item><title>Le Sénat adopte la loi de finances</title><link>https://news.example/a</link>
  <pubDate>${new Date(Date.now() - 60 * 60 * 1000).toUTCString()}</pubDate><description>Chapeau.</description></item></channel></rss>`;

// L'application vue par la page : les flux, Internet et le fichier de cache.
let net: "up" | "down" | "broken" = "up";
let disk: string | null = null;
let writes = 0;

const invoke = async (command: string, args: { urls: string[]; json: string }) => {
  if (command === "read_cache") return disk;
  if (command === "write_cache") {
    disk = args.json;
    writes += 1;
    return null;
  }
  if (net === "broken") throw new Error("lecture impossible");
  return args.urls.map((url) =>
    net === "up"
      ? { url, status: 200, body: rss(), error: null, ms: 1 }
      : { url, status: null, body: null, error: "Flux injoignable", ms: 1 },
  );
};
Object.assign(globalThis, { window: { __TAURI_INTERNALS__: { invoke } } });

const oldCopy: WirePayload = {
  generatedAt: "2026-12-01T10:00:00.000Z",
  fetchedAt: "2026-12-01T10:00:00.000Z",
  stale: false,
  notice: null,
  windowDays: 14,
  stories: [
    { id: "old", title: "Sujet gardé", summary: "", summaryOutlet: "Bon", url: "https://news.example/old", desks: ["fr"], category: "politique", language: "fr", importance: "standard", publishedAt: "2026-12-01T09:00:00.000Z", sources: [], verification: "single_source" },
  ],
  analyses: [],
  health: [],
};

// Le premier test part sans rien en mémoire : il doit rester le premier.
test("sans Internet au démarrage, une copie ancienne reste affichée", async () => {
  net = "down";
  disk = JSON.stringify({ at: Date.now() - 48 * 60 * 60 * 1000, key: feedsKey(feeds), payload: oldCopy });
  writes = 0;
  const payload = await loadWire(false, feeds);
  assert.equal(payload.stories[0]?.title, "Sujet gardé");
  assert.equal(payload.stale, true);
  assert.equal(payload.notice, "Flux indisponibles. Dernière lecture conservée.");
  assert.equal(writes, 0);
});

test("Internet coupé après une lecture : le journal reste, le disque aussi", async () => {
  net = "up";
  const read = await loadWire(true, feeds);
  assert.equal(read.stories.length, 1);
  const saved = disk;

  net = "down";
  const offline = await loadWire(true, feeds);
  assert.equal(offline.stories.length, 1);
  assert.equal(offline.stale, true);
  assert.equal(offline.notice, "Flux indisponibles. Dernière lecture conservée.");
  assert.equal(disk, saved);
  assert.equal((await loadWire(false, feeds)).stories.length, 1, "la mémoire n'est pas remplacée");

  net = "broken";
  const broken = await loadWire(true, feeds);
  assert.equal(broken.stories.length, 1);
  assert.equal(broken.notice, "Lecture impossible. Dernière copie conservée.");

  net = "up";
  const back = await loadWire(true, feeds);
  assert.equal(back.stale, false);
  assert.equal(back.notice, null);
});

test("des analyses seules sont un résultat, pas une coupure", async () => {
  net = "up";
  const payload = await loadWire(true, [ANALYSES]);
  assert.equal(payload.stories.length, 0);
  assert.equal(payload.analyses.length, 1);
  assert.equal(payload.stale, false);
  assert.match(disk ?? "", /pros\.example|loi de finances/);
});
