import { regionSeed, type DanceMode } from "./cellMap";

type SurfaceKind = "icons" | "window";

export type DanceMix = Readonly<{ lift: number; wave: number; color: number }>;

export type DanceFrame = {
  lift: readonly [number, number, number, number];
  wavePhases: readonly [number, number, number, number];
  waveStrengths: readonly [number, number, number, number];
  body: number;
  color: number;
  time: number;
};

const WAVE_DURATION = 0.6;
const SPRING_OMEGA = 12;
const MAX_KICK_VELOCITY = SPRING_OMEGA * Math.E;

export function motionRange(mode: DanceMode) {
  return mode === "subtle"
    ? { iconLift: 8, windowLift: 4, iconBend: 3, windowBend: 4 }
    : { iconLift: 14, windowLift: 9, iconBend: 6, windowBend: 9 };
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
}

function smoothstep(start: number, end: number, value: number) {
  const progress = clamp((value - start) / (end - start));
  return progress * progress * (3 - 2 * progress);
}

type Spring = { position: number; velocity: number };
type TimedEvent = { at: number; amount: number };

function settleSpring(spring: Spring, elapsed: number) {
  if (elapsed <= 0) {
    return;
  }
  const omega = SPRING_OMEGA;
  const decay = Math.exp(-omega * elapsed);
  const position = spring.position;
  const velocity = spring.velocity;
  spring.position = (position + (velocity + omega * position) * elapsed) * decay;
  spring.velocity = (velocity - omega * (velocity + omega * position) * elapsed) * decay;
  if (Math.abs(spring.position) < 0.0001 && Math.abs(spring.velocity) < 0.001) {
    spring.position = 0;
    spring.velocity = 0;
  }
}

export function createDepthMotion() {
  const approach = { position: 0, velocity: 0 };
  const retreat = { position: 0, velocity: 0 };
  let lastTime: number | undefined;

  function advance(spring: Spring, elapsed: number, attack: number) {
    if (elapsed < 0 || elapsed > 1) {
      spring.position = 0;
      spring.velocity = 0;
    } else {
      settleSpring(spring, elapsed);
    }
    if (attack > 0) {
      const impulse = (0.55 + clamp(attack) * 0.45) * MAX_KICK_VELOCITY;
      spring.velocity = Math.min(MAX_KICK_VELOCITY, spring.velocity + impulse);
    }
    return clamp(spring.position);
  }

  return (nowMs: number, { kick, wave }: { kick: number; wave: number }) => {
    const now = nowMs / 1000;
    const elapsed = now - (lastTime ?? now);
    lastTime = now;
    return {
      approach: advance(approach, elapsed, kick),
      retreat: advance(retreat, elapsed, wave),
    };
  };
}

/** Stateful, deterministic audio-to-motion mapping. `nowMs` is a monotonic clock. */
export function createDanceMotion() {
  const springs: [Spring, Spring, Spring, Spring] = [
    { position: 0, velocity: 0 },
    { position: 0, velocity: 0 },
    { position: 0, velocity: 0 },
    { position: 0, velocity: 0 },
  ];
  const pendingLift: TimedEvent[][] = [[], [], [], []];
  const waveEvents: TimedEvent[] = [];
  let lastTime: number | undefined;
  let body = 0;
  let color = 0;
  let colorHit: TimedEvent | undefined;

  function reset() {
    for (const spring of springs) {
      spring.position = 0;
      spring.velocity = 0;
    }
    for (const events of pendingLift) {
      events.length = 0;
    }
    waveEvents.length = 0;
    lastTime = undefined;
    body = 0;
    color = 0;
    colorHit = undefined;
  }

  function sample(
    nowMs: number,
    inputs: { kick: number; wave: number; color: number; body: number },
    gains: DanceMix,
  ): DanceFrame {
    const now = Number.isFinite(nowMs) ? nowMs / 1000 : (lastTime ?? 0);
    if (lastTime === undefined || now < lastTime || now - lastTime > 1) {
      reset();
      lastTime = now;
    }
    const elapsed = now - lastTime;
    const kick = clamp(inputs.kick);
    const wave = clamp(inputs.wave);
    const colorInput = clamp(inputs.color);
    const bodyInput = clamp(inputs.body);
    const liftGain = clamp(gains.lift);
    const waveGain = clamp(gains.wave);
    const colorGain = clamp(gains.color);

    // Impulses carry through existing motion, with a slight delay between surface groups.
    if (kick > 0 && liftGain > 0) {
      for (let index = 0; index < 4; index += 1) {
        const weight = 0.78 + index * 0.055;
        const amount = (0.5 + kick * 0.5) * weight * MAX_KICK_VELOCITY;
        pendingLift[index].push({ at: now + index * 0.027, amount });
      }
    }

    if (wave > 0 && waveGain > 0) {
      waveEvents.push({ at: now, amount: 0.42 + wave * 0.58 });
    }

    for (let index = 0; index < 4; index += 1) {
      const spring = springs[index];
      const events = pendingLift[index];
      let advancedTo = lastTime;
      while (events[0]?.at <= now) {
        const event = events[0];
        events.shift();
        settleSpring(spring, event.at - advancedTo);
        advancedTo = event.at;
        spring.velocity = Math.min(MAX_KICK_VELOCITY, spring.velocity + event.amount);
      }
      settleSpring(spring, now - advancedTo);
      if (spring.position > 1) {
        spring.position = 1;
        spring.velocity = Math.min(0, spring.velocity);
      }
    }

    const bodyTarget = bodyInput > 0.075 ? bodyInput : 0;
    const bodyRate = bodyTarget > body ? 8 : 2.8;
    body += (bodyTarget - body) * (1 - Math.exp(-bodyRate * elapsed));
    if (colorInput > 0 && colorGain > 0) {
      colorHit = { at: now, amount: 0.5 + colorInput * 0.5 };
    }
    const colorTarget = colorHit && now - colorHit.at < 0.065 ? colorHit.amount : 0;
    const colorRate = colorTarget > color ? 20 : 5;
    color += (colorTarget - color) * (1 - Math.exp(-colorRate * elapsed));

    while (waveEvents[0] && now - waveEvents[0].at >= WAVE_DURATION) {
      waveEvents.shift();
    }
    const phases: [number, number, number, number] = [0, 0, 0, 0];
    const strengths: [number, number, number, number] = [0, 0, 0, 0];
    for (let index = 0; index < Math.min(4, waveEvents.length); index += 1) {
      const event = waveEvents[index];
      const age = Math.max(0, now - event.at);
      const phase = clamp(age / WAVE_DURATION);
      phases[index] = phase;
      strengths[index] =
        waveGain *
        event.amount *
        smoothstep(0, 0.07, age) *
        (1 - smoothstep(0.39, WAVE_DURATION, age));
    }

    lastTime = now;
    return {
      lift: [
        springs[0].position * liftGain,
        springs[1].position * liftGain,
        springs[2].position * liftGain,
        springs[3].position * liftGain,
      ],
      wavePhases: phases,
      waveStrengths: strengths,
      body: body < 0.002 ? 0 : body * waveGain,
      color: color < 0.002 ? 0 : color * colorGain,
      time: now,
    };
  }

  return { sample };
}

export type LiveSurface = { element: HTMLElement; id: string; kind: SurfaceKind };

export function animateLiveSurfaces(surfaces: readonly LiveSurface[], mode: DanceMode) {
  const range = motionRange(mode);
  const animations = surfaces
    .filter(({ kind }) => mode !== "windows" || kind === "window")
    .map(({ element, id, kind }) => {
      const seed = regionSeed(id);
      const effect = new KeyframeEffect(element, [], { duration: 1, fill: "both" });
      const animation = new Animation(effect, document.timeline);
      return { animation, effect, kind, seed, group: Math.min(3, Math.floor(seed * 4)) };
    });

  return {
    draw(frame: DanceFrame) {
      for (const { animation, effect, kind, seed, group } of animations) {
        const lift = frame.lift[group];
        let wave = 0;
        for (let index = 0; index < frame.waveStrengths.length; index += 1) {
          const crest = frame.wavePhases[index] * 1.8 - 0.4;
          const distance = 0.25 + 0.5 * seed - crest;
          wave += frame.waveStrengths[index] * Math.exp(-20 * distance * distance);
        }
        const sway = Math.min(1, wave + frame.body * 0.18);
        if (lift + sway < 0.003) {
          if (animation.currentTime !== null) {
            animation.cancel();
          }
          continue;
        }
        const rise = kind === "window" ? range.windowLift : range.iconLift;
        const flex = kind === "window" ? range.windowBend : range.iconBend;
        const x = (seed - 0.5) * (lift + sway * flex);
        const y = -rise * lift - flex * sway * 0.3;
        const stretch = Math.min(0.018, (flex * sway) / (kind === "window" ? 270 : 140));
        effect.setKeyframes([
          { translate: `${x}px ${y}px`, scale: `${1 + stretch} ${1 - stretch * 0.4}`, offset: 0 },
        ]);
        animation.currentTime = 0;
      }
    },
    dispose() {
      for (const { animation } of animations) {
        animation.cancel();
      }
    },
  };
}
