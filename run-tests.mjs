#!/usr/bin/env node
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const data = require("./data.js");
let failures = 0;
const check = (n, c, d) => { if (c) console.log("PASS " + n); else { failures++; console.error("FAIL " + n + (d ? " - " + d : "")); } };
check("catalog has at least 100 entries", data.length >= 100, "got " + data.length);
const ids = new Set(); let dup = null;
for (const s of data) { if (ids.has(s.id)) dup = s.id; ids.add(s.id); }
check("all ids unique", dup === null, dup || "");
const names = new Set(); let dn = null;
for (const s of data) { const k = s.name.toLowerCase(); if (names.has(k)) dn = s.name; names.add(k); }
check("all names unique", dn === null, dn || "");
const missing = [];
for (const s of data) for (const f of ["id","name","creator","desc","cats","type","url","checked"])
  if (!s[f]) missing.push(s.id + ":" + f);
check("required fields present", missing.length === 0, missing.slice(0,5).join(", "));
check("all urls are github repos", data.every(s => /^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(s.url)), "");
check("checked date recorded", data.every(s => s.checked === "2026-11-28"), "");
check("no license claims (unverified by design)", data.every(s => !("license" in s)), "");
check("no open-source claims in descriptions", data.every(s => !/open.source/i.test(s.desc)), "");
if (failures) { console.error(failures + " test(s) failed"); process.exit(1); }
console.log("All tests passed.");
