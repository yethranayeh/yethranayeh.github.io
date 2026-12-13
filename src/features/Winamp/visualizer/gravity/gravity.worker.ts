import { snapshotInterval, type GravityCommand } from "./protocol";
import { createGravitySimulation } from "./simulation";

let simulation: ReturnType<typeof createGravitySimulation> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
let next = 0;
let pendingKick = 0;
let body = 0;
let slow = 0;

function publish() {
  const snapshot = simulation?.snapshot();
  if (snapshot) {
    self.postMessage(snapshot, {
      transfer: [snapshot.volume.buffer, snapshot.shear.buffer, snapshot.lapse.buffer],
    });
  }
}

function tick() {
  if (!running || !simulation) {
    return;
  }
  const start = performance.now();
  simulation.advance(pendingKick, body);
  pendingKick = 0;
  publish();
  const elapsed = performance.now() - start;
  slow = elapsed > snapshotInterval * 0.85 ? slow + 1 : 0;
  if (slow === 5) {
    simulation.reduceQuality();
    slow = 0;
  }
  // Keep the cadence, with no backlog of catch-up steps after a stall.
  const now = performance.now();
  next += snapshotInterval;
  if (next < now) {
    next = now + snapshotInterval;
  }
  timer = setTimeout(tick, next - now);
}

self.onmessage = ({ data }: MessageEvent<GravityCommand>) => {
  switch (data.type) {
    case "configure":
      clearTimeout(timer);
      simulation = createGravitySimulation(data.size);
      slow = 0;
      next = performance.now();
      publish();
      if (running) {
        timer = setTimeout(tick, snapshotInterval);
      }
      break;
    case "running":
      clearTimeout(timer);
      running = data.value;
      if (running) {
        next = performance.now();
        timer = setTimeout(tick, 0);
      } else {
        pendingKick = 0;
        body = 0;
      }
      break;
    case "audio":
      if (running) {
        pendingKick = Math.max(pendingKick, data.kick);
        body = data.body;
      }
      break;
  }
};
