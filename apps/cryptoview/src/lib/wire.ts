// Copyright (C) 2026 Mr-Aurevo-X
// SPDX-License-Identifier: GPL-3.0-or-later

import { clusterItems } from "./cluster";
import { fetchFeeds, inDesktop, readCache, writeCache } from "./desktop";
import { FEEDS, feedsKey } from "./feeds";
import { looksLikeFeed, parseFeed } from "./rss";
import type { FeedConfig, SourceHealth, WireItem, WirePayload } from "./types";

const TTL_MS = 10 * 60 * 1000;
const WINDOW_DAYS = 14;

/** `key` : empreinte des sources lues (absente dans les caches d'avant la 0.3). */
type CacheEntry = { at: number; key?: string; payload: WirePayload };

let memory: CacheEntry | null = null;

function failure(feedId: string, outlet: string, desk: SourceHealth["desk"], error: string, status: number | null, ms: number): SourceHealth {
  return { id: feedId, outlet, desk, ok: false, status, error, items: 0, ms };
}

function isEntry(value: unknown): value is CacheEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as CacheEntry;
  if (typeof entry.at !== "number" || !Array.isArray(entry.payload?.stories) || !Array.isArray(entry.payload?.health)) return false;
  if (!Array.isArray(entry.payload.analyses)) entry.payload.analyses = [];
  return true;
}

async function readDisk(): Promise<CacheEntry | null> {
  if (!inDesktop()) return null;
  try {
    const raw = await readCache();
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isEntry(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeDisk(entry: CacheEntry): Promise<void> {
  if (!inDesktop()) return;
  try {
    await writeCache(JSON.stringify(entry));
  } catch {
    // Le cache disque est un confort. Le journal reste lisible sans lui.
  }
}

async function pullAll(now: number, feeds: FeedConfig[]): Promise<{ health: SourceHealth; items: WireItem[] }[]> {
  if (!inDesktop()) {
    return feeds.map((feed) => ({
      health: failure(feed.id, feed.outlet, feed.desk, "Hors de l'application", null, 0),
      items: [],
    }));
  }
  const bodies = await fetchFeeds(feeds.map((feed) => feed.url));
  const byUrl = new Map(bodies.map((body) => [body.url, body]));
  return feeds.map((feed) => {
    const got = byUrl.get(feed.url);
    if (!got) return { health: failure(feed.id, feed.outlet, feed.desk, "Flux injoignable", null, 0), items: [] };
    if (got.error || got.body == null) {
      return { health: failure(feed.id, feed.outlet, feed.desk, got.error ?? "Flux injoignable", got.status, got.ms), items: [] };
    }
    if (!looksLikeFeed(got.body)) {
      return { health: failure(feed.id, feed.outlet, feed.desk, "Réponse inattendue", got.status, got.ms), items: [] };
    }
    // Un flux mal formé ne doit faire tomber que sa propre source, jamais tout le journal.
    let items: WireItem[];
    try {
      items = parseFeed(got.body, feed, now);
    } catch {
      return { health: failure(feed.id, feed.outlet, feed.desk, "Réponse inattendue", got.status, got.ms), items: [] };
    }
    return {
      health: { id: feed.id, outlet: feed.outlet, desk: feed.desk, ok: true, status: got.status, error: null, items: items.length, ms: got.ms },
      items,
    };
  });
}

async function collect(now: number, feeds: FeedConfig[]): Promise<WirePayload> {
  const results = await pullAll(now, feeds);
  const all = results.flatMap((result) => result.items);
  const items = all.filter((item) => item.desk !== "analyses");
  const analyses = all
    .filter((item) => item.desk === "analyses")
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
    .slice(0, 80);
  const health = results
    .map((result) => result.health)
    .sort((left, right) => left.desk.localeCompare(right.desk) || left.outlet.localeCompare(right.outlet, "fr"));
  const stories = clusterItems(items).slice(0, 280);
  const silent = health.filter((source) => !source.ok).length;
  const outside = !inDesktop();
  return {
    generatedAt: new Date(now).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    stale: outside,
    notice: outside
      ? "CryptoView se lit dans sa fenêtre, sur cet ordinateur."
      : silent > 0
        ? `${silent} source${silent > 1 ? "s" : ""} muette${silent > 1 ? "s" : ""} sur ${health.length}.`
        : null,
    windowDays: WINDOW_DAYS,
    stories,
    analyses,
    health,
  };
}

function empty(now: number, notice: string): WirePayload {
  return {
    generatedAt: new Date(now).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    stale: true,
    notice,
    windowDays: WINDOW_DAYS,
    stories: [],
    analyses: [],
    health: [],
  };
}

/** Aucun sujet alors qu'une source d'actualité devait en donner : c'est une coupure, pas un journal. */
function nothingRead(payload: WirePayload, feeds: FeedConfig[]): boolean {
  return payload.stories.length === 0 && (payload.analyses.length === 0 || feeds.some((feed) => feed.desk !== "analyses"));
}

function newest(left: CacheEntry | null, right: CacheEntry | null): CacheEntry | null {
  if (!left) return right;
  if (!right) return left;
  return right.at > left.at ? right : left;
}

export async function loadWire(force = false, feeds: FeedConfig[] = FEEDS): Promise<WirePayload> {
  const now = Date.now();
  const key = feedsKey(feeds);
  if (!force && memory && memory.key === key && now - memory.at < TTL_MS) return memory.payload;
  const disk = await readDisk();
  if (!force && disk && disk.key === key && now - disk.at < TTL_MS) {
    memory = disk;
    return disk.payload;
  }
  // Hors ligne, la dernière copie reste affichée, quel que soit son âge et même si la liste de flux a changé : mieux vaut elle que rien.
  const fallback = newest(disk, memory);
  try {
    const payload = await collect(now, feeds);
    if (nothingRead(payload, feeds)) {
      // Hors ligne, chaque flux répond en erreur : ce résultat vide n'est ni gardé en mémoire ni écrit sur le disque.
      if (fallback && feeds.length > 0) {
        return { ...fallback.payload, stale: true, notice: "Flux indisponibles. Dernière lecture conservée." };
      }
      return { ...payload, stale: feeds.length > 0 };
    }
    const entry = { at: now, key, payload };
    memory = entry;
    await writeDisk(entry);
    return payload;
  } catch {
    if (fallback) return { ...fallback.payload, stale: true, notice: "Lecture impossible. Dernière copie conservée." };
    return empty(now, "Aucune source n'a répondu.");
  }
}

/** Sujets et analyses de `next` absents de `current`. */
export function newStoryCount(current: WirePayload, next: WirePayload): number {
  const known = new Set([...current.stories.map((story) => story.id), ...(current.analyses ?? []).map((item) => item.id)]);
  return next.stories.filter((story) => !known.has(story.id)).length + (next.analyses ?? []).filter((item) => !known.has(item.id)).length;
}
