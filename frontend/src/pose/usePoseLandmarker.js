// =============================================================================
// usePoseLandmarker.js — a React hook that loads Google's MediaPipe pose model
// in the browser. The model is what looks at a camera frame and finds the 33
// body points (shoulders, knees, ankles...).
//
// Usage: const { landmarkerRef, ready, error } = usePoseLandmarker(kind);
//   kind                  -> "pose" (whole body, default) or "hand" (21 points
//                            on one hand, for finger exercises; its model is
//                            only downloaded when such an exercise is opened)
//   landmarkerRef.current -> the loaded model (null until ready)
//   ready                 -> true once it can be used
//   error                 -> set if loading failed;  retry() -> load it again
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";

// These files are served from frontend/public/, so the app works without
// relying on Google's servers (useful during power/internet cuts):
//   public/wasm/    -> MediaPipe's engine (copied from node_modules)
//   public/models/  -> the trained models (pose_landmarker_full.task, hand_landmarker.task)
const WASM_PATH = "/wasm";
const MODELS = {
  pose: { Task: PoseLandmarker, path: "/models/pose_landmarker_full.task", options: { numPoses: 1, minPoseDetectionConfidence: 0.5 } },
  // one hand: the patient shows only the exercising hand
  hand: { Task: HandLandmarker, path: "/models/hand_landmarker.task", options: { numHands: 1, minHandDetectionConfidence: 0.5 } },
};

export function usePoseLandmarker(kind = "pose") {
  // useRef (not state) for the model: changing it shouldn't re-render the page
  const landmarkerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  // Runs once when the component appears on screen ([] = no dependencies)
  useEffect(() => {
    // If the component disappears while the model is still loading, don't keep it
    let cancelled = false;

    (async () => {
      try {
        // Load MediaPipe's engine
        const vision = await FilesetResolver.forVisionTasks(WASM_PATH);

        // Build the pose detector. `delegate` = run on "GPU" or "CPU".
        const { Task, path, options } = MODELS[kind];
        const create = (delegate) =>
          Task.createFromOptions(vision, {
            baseOptions: { modelAssetPath: path, delegate },
            runningMode: "VIDEO",          // optimised for a continuous camera feed
            ...options,                    // one person / one hand, how sure to find it
            minTrackingConfidence: 0.5,    // how sure to keep tracking between frames
          });

        // GPU is faster; fall back to CPU on old phones.
        let lm;
        try { lm = await create("GPU"); } catch { lm = await create("CPU"); }

        if (cancelled) { lm.close(); return; }
        landmarkerRef.current = lm;
        setReady(true);
      } catch (e) {
        if (!cancelled) setError(e);
      }
    })();

    // Cleanup when the component disappears: free the model's memory
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, [kind, attempt]);

  const retry = () => { setError(null); setReady(false); setAttempt((n) => n + 1); };
  return { landmarkerRef, ready, error, retry };
}
