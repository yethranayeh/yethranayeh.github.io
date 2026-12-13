import { createProgram, createTexture } from "@/utils/webgl";

import type { WinampSignalFrame } from "../winampSignal";
import { mazeCamera, mazeSize, walls } from "./mazeRoute";
import type { GpuMode } from "./modes";
import type { VisualizerRenderer } from "./renderer";
import { feedback, maze, plasma, present, vertex } from "./shaders";

function createMaze(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const texture = createTexture(gl, gl.TEXTURE0, gl.NEAREST);
  if (!texture) {
    return null;
  }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, mazeSize, mazeSize, 0, gl.RED, gl.UNSIGNED_BYTE, walls);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  const camera = gl.getUniformLocation(program, "camera");
  const look = gl.getUniformLocation(program, "look");

  return {
    update(seconds: number) {
      const pose = mazeCamera(seconds);
      gl.uniform2f(camera, pose.x, pose.y);
      gl.uniform2f(look, pose.forwardX, pose.forwardY);
    },
    dispose() {
      gl.deleteTexture(texture);
    },
  };
}

function createFeedback(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const output = createProgram(gl, vertex, present);
  const first = createTexture(gl, gl.TEXTURE0, gl.LINEAR);
  const second = createTexture(gl, gl.TEXTURE0, gl.LINEAR);
  const target = gl.createFramebuffer();
  if (!output || !first || !second || !target) {
    gl.deleteProgram(output);
    gl.deleteTexture(first);
    gl.deleteTexture(second);
    gl.deleteFramebuffer(target);
    return null;
  }

  const reaction = gl.getUniformLocation(program, "reaction");
  const delta = gl.getUniformLocation(program, "dt");
  const reacting = gl.getUniformLocation(program, "reacting");
  let read = first;
  let write = second;
  let kick = 0;
  let wave = 0;
  let paletteTime = 0;

  return {
    resize() {
      for (const texture of [first, second]) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        );
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, write, 0);
      const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!complete) {
        throw new Error("Visualizer feedback framebuffer is incomplete");
      }
    },
    draw(elapsed: number, time: WebGLUniformLocation | null, frame?: WinampSignalFrame) {
      const input = frame?.reactions;
      const decay = Math.exp(-elapsed * 5.2);
      kick = Math.max(input?.kick ?? 0, kick * decay);
      wave = Math.max(input?.wave ?? 0, wave * decay);
      paletteTime += elapsed * (1 + (input?.color ?? 0) * 2.2);
      gl.uniform1f(time, paletteTime);
      gl.uniform1f(delta, elapsed);
      gl.uniform3f(reaction, kick, wave, input?.body ?? 0);
      gl.uniform1i(reacting, frame ? 1 : 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, write, 0);
      gl.bindTexture(gl.TEXTURE_2D, read);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(output);
      gl.bindTexture(gl.TEXTURE_2D, write);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      [read, write] = [write, read];
    },
    dispose() {
      gl.deleteFramebuffer(target);
      gl.deleteTexture(first);
      gl.deleteTexture(second);
      gl.deleteProgram(output);
    },
  };
}

const shaders = { plasma, maze, feedback };

export function createGlRenderer(
  canvas: HTMLCanvasElement,
  mode: GpuMode,
): VisualizerRenderer | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) {
    return null;
  }
  const program = createProgram(gl, vertex, shaders[mode]);
  if (!program) {
    return null;
  }
  const mazePass = mode === "maze" ? createMaze(gl, program) : null;
  const feedbackPass = mode === "feedback" ? createFeedback(gl, program) : null;
  if ((mode === "maze" && !mazePass) || (mode === "feedback" && !feedbackPass)) {
    gl.deleteProgram(program);
    return null;
  }
  const time = gl.getUniformLocation(program, "time");
  const aspect = gl.getUniformLocation(program, "aspect");

  return {
    resize() {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.useProgram(program);
      gl.uniform1f(aspect, gl.drawingBufferWidth / gl.drawingBufferHeight);
      feedbackPass?.resize();
    },
    draw(seconds, elapsed, frame) {
      gl.useProgram(program);
      if (feedbackPass) {
        feedbackPass.draw(elapsed, time, frame);
      } else {
        gl.uniform1f(time, seconds);
        mazePass?.update(seconds);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
    dispose() {
      gl.useProgram(null);
      feedbackPass?.dispose();
      mazePass?.dispose();
      gl.deleteProgram(program);
    },
  };
}
