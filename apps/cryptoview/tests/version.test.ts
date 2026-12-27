// Copyright (C) 2026 Mr-Aurevo-X
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { APP_VERSION } from "../src/lib/appVersion";

test("la version affichée suit package.json, tauri.conf.json et Cargo.toml", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
  const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")) as { version: string };
  const cargo = readFileSync("src-tauri/Cargo.toml", "utf8").match(/^version = "([^"]+)"/m)?.[1];
  assert.equal(pkg.version, APP_VERSION);
  assert.equal(conf.version, APP_VERSION);
  assert.equal(cargo, APP_VERSION);
});

test("la barre de titre : nom puis version, sans MX ni Mr-Aurevo-X", () => {
  const bar = readFileSync("src/components/title-bar.tsx", "utf8").replace(/^\/(\*\*[\s\S]*?\*\/|\/.*(\r?\n\/\/.*)*)/, "");
  assert.match(bar, /<strong>CryptoView<\/strong>\s*<span className="titlebar-version">\{APP_VERSION\}<\/span>/);
  assert.doesNotMatch(bar, /Mr-Aurevo-X|\bMX\b/);
});
