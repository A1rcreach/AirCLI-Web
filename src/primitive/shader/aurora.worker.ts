import type { AuroraQualityParams } from "../render/types";
import { AuroraWebGLRenderer, STATIC_HERO_FRAME_SEC } from "./auroraRenderer";

export type AuroraWorkerInbound =
  | {
      readonly type: "init";
      readonly canvas: OffscreenCanvas;
      readonly width: number;
      readonly height: number;
      readonly dpr: number;
      readonly theme: string;
      readonly reduced: boolean;
      readonly hidden: boolean;
      readonly quality: AuroraQualityParams;
    }
  | { readonly type: "quality"; readonly quality: AuroraQualityParams }
  | { readonly type: "resize"; readonly width: number; readonly height: number; readonly dpr: number }
  | { readonly type: "theme"; readonly theme: string; readonly ackId?: number }
  | { readonly type: "visibility"; readonly hidden: boolean }
  | { readonly type: "motion"; readonly reduced: boolean }
  | { readonly type: "dispose" };

export type AuroraWorkerOutbound =
  | { readonly type: "ready" }
  | { readonly type: "fallback" }
  | { readonly type: "theme-ack"; readonly ackId: number };

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<AuroraWorkerInbound>) => void) | null;
  postMessage(message: AuroraWorkerOutbound): void;
}

function isWorkerScope(scope: object): scope is WorkerScopeLike {
  return "postMessage" in scope && typeof scope.postMessage === "function" && "onmessage" in scope;
}

function getWorkerScope(): WorkerScopeLike {
  if (!isWorkerScope(globalThis)) {
    throw new Error("aurora.worker 必须在 Web Worker 上下文中运行");
  }
  return globalThis;
}

const workerScope = getWorkerScope();

let renderer: AuroraWebGLRenderer | null = null;
let isHidden = false;
let isReduced = false;

function syncLoop(): void {
  if (!renderer) return;
  if (isHidden) {
    renderer.pause();
    return;
  }
  if (isReduced) {
    renderer.pause();
    renderer.renderFrame(STATIC_HERO_FRAME_SEC);
    return;
  }
  renderer.start();
}

workerScope.onmessage = (event: MessageEvent<AuroraWorkerInbound>) => {
  const msg = event.data;
  switch (msg.type) {
    case "init": {
      renderer?.dispose();
      renderer = AuroraWebGLRenderer.create(msg.canvas, msg.theme);
      if (!renderer) {
        workerScope.postMessage({ type: "fallback" });
        return;
      }
      isHidden = msg.hidden;
      isReduced = msg.reduced;
      renderer.setQuality(msg.quality);
      renderer.resize(msg.width, msg.height, msg.dpr);
      renderer.renderFrame(STATIC_HERO_FRAME_SEC);
      syncLoop();
      workerScope.postMessage({ type: "ready" });
      break;
    }
    case "resize": {
      if (!renderer) return;
      renderer.resize(msg.width, msg.height, msg.dpr);
      if (!renderer.isRunning()) {
        renderer.renderFrame();
      }
      break;
    }
    case "quality": {
      if (!renderer) return;
      renderer.setQuality(msg.quality);
      if (!renderer.isRunning()) {
        renderer.renderFrame();
      }
      break;
    }
    case "theme": {
      renderer?.setTheme(msg.theme);
      if (msg.ackId !== undefined) {
        workerScope.postMessage({ type: "theme-ack", ackId: msg.ackId });
      }
      break;
    }
    case "visibility": {
      isHidden = msg.hidden;
      syncLoop();
      break;
    }
    case "motion": {
      isReduced = msg.reduced;
      syncLoop();
      break;
    }
    case "dispose": {
      renderer?.dispose();
      renderer = null;
      break;
    }
  }
};
