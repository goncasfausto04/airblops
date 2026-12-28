/**
 * The heavy meshes (gloves, cuffs, the soldiers' bodies): each is made once, by a few workers while the page goes on, and
 * shared by everything that shows it. Keys are in mesh-recipes.js.
 *
 *   meshFor(key)     the geometry: from the workers, or made at once if they haven't got to it (never dispose or change it)
 *   order(keys)      have the workers make these, after what they already have to do
 *   ready(keys)      the same, ahead of the rest; a promise that settles once they are all there
 *
 * Without workers (an old browser, a blocked script) the page makes them itself, one at a time between frames.
 */
import * as THREE from 'three';
import { makeMesh } from './mesh-recipes.js';

const made = new Map(), waiting = new Map();   // key -> geometry; key -> what to call when it is there
const queue = [], busy = new Set();            // keys nobody has begun; keys a worker is on
/** Leaves two cores to the page and the browser. */
const COUNT = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
let workers = [], broken = typeof Worker === 'undefined', alone = false;

function keep(key, geo) {
  if (!made.has(key)) made.set(key, geo);
  waiting.get(key)?.forEach((done) => done());
  waiting.delete(key);
}
export function meshFor(key) {
  if (!made.has(key)) {
    const i = queue.indexOf(key);
    if (i >= 0) queue.splice(i, 1);
    keep(key, makeMesh(key));   // (a worker may be on it too: its copy is dropped when it comes)
  }
  return made.get(key);
}

export function order(keys) {
  keys.forEach((key) => { if (!made.has(key) && !busy.has(key) && !queue.includes(key)) queue.push(key); });
  feed();
}
export function ready(keys) {
  const missing = [...new Set(keys)].filter((key) => !made.has(key)), first = missing.filter((key) => !busy.has(key));
  first.forEach((key) => { const i = queue.indexOf(key); if (i >= 0) queue.splice(i, 1); });
  queue.unshift(...first);
  const all = Promise.all(missing.map((key) => new Promise((done) => { waiting.set(key, [...(waiting.get(key) || []), done]); })));
  feed();
  return all;
}

function feed() {
  if (broken) { if (!alone && queue.length) { alone = true; setTimeout(byHand, 30); } return; }
  while (queue.length) {
    let w = workers.find((x) => !x.key);
    if (!w) { if (workers.length >= COUNT) return; w = hire(); if (!w) return; }
    w.key = queue.shift(); busy.add(w.key);
    w.postMessage(w.key);
  }
  // (nothing left: a worker keeps its own copy of the code in memory, so the idle ones go)
  workers.filter((x) => !x.key).forEach((x) => x.terminate());
  workers = workers.filter((x) => x.key);
}
function hire() {
  let w;
  try { w = new Worker(new URL('./mesh-worker.js', import.meta.url), { type: 'module' }); } catch { giveUp(); return null; }
  w.key = null;
  w.onmessage = ({ data: { key, attrs, index } }) => {
    const geo = new THREE.BufferGeometry();
    attrs.forEach(([name, array, size]) => geo.setAttribute(name, new THREE.BufferAttribute(array, size)));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    busy.delete(key); w.key = null;
    keep(key, geo);
    feed();
  };
  w.onerror = giveUp;
  workers.push(w);
  return w;
}
/** The workers don't work here: the page makes what they had, and the rest. */
function giveUp() {
  if (broken) return;
  broken = true;
  workers.forEach((w) => w.terminate());
  workers = [];
  queue.unshift(...busy); busy.clear();
  feed();
}
function byHand() {
  alone = false;
  if (queue.length) meshFor(queue.shift());
  feed();
}
