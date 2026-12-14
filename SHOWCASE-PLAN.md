# Current status

The Face Signal Lab upgrade is implemented locally. See README.md for the current architecture, setup, and evaluation protocol. The synthetic browser workflow and unit/server checks pass. Live-camera/Mac verification is pending. No other project was changed, and no portfolio result or real-face accuracy claim has been published.

---

## Historical plan before implementation

# Browser ML showcase readiness plan

Status: cloned and source-audited on 14 December 2026. This is not yet a verified working showcase. Baseline: 82f308d (13 August 2022). No application code has been changed and no dependencies installed during this audit.

## What the existing application actually does

The served EJS page loads public/js/faceApi.js. It uses ml5.faceApi for camera landmarks and ml5.neuralNetwork for classification. Other source files contain separate pixel-classification and MobileNet feature-extraction experiments; they are not all loaded by the application. The current landmark classifier reduces all positions to two aggregated coordinates, so it must not be marketed as validated identity recognition.

## Verified blockers

- Startup invokes Yarn plus nodemon; there is no portable production start command or Node engine contract.
- The page loads p5.js 0.9.0 and ml5.js 0.4.3 from external CDNs. Model loading and dependency compatibility have not been runtime-tested.
- Collection, training, and prediction rely on keyboard commands and console output rather than a visible workflow.
- Detector errors do not return before accessing results.length; missing results can break the loop.
- Landmark state can remain stale after a face disappears. Prediction has no explicit missing-input or trained-model guard.
- Training has no visible checks for enough labeled samples/classes or a held-out evaluation.
- The test script intentionally exits with failure; there is no automated project test suite.

## Implementation order

1. Reproduce the existing version locally on a dedicated port. Record runtime, dependency versions, model-loading behaviour and actual failures before changing the ML path.
2. Establish reproducible npm startup and a lockfile. Use a plain Node production start command, a separate development command, configurable port, and clear setup documentation.
3. Fix detector/error/stale-frame handling. Disable collection without current valid landmarks, training without adequate labeled classes, and prediction before training finishes. Add explicit loading, ready, training, failed, and retry states.
4. Replace console/keyboard-only operation with accessible Collect / Train / Evaluate controls, sample counts, current labels and on-page results. Keep all camera activation deliberate; handle denied permission and stop tracks when leaving/resetting.
5. Compare the landmark representation with the existing feature-extractor experiment using a defined dataset and held-out test split. Select a representation from actual results; do not replace library APIs blindly or promise identity accuracy.
6. Add deterministic tests with mocked camera/model interfaces: absent face, detector error, empty labels, insufficient classes, training failure, stale frames, reset, and prediction readiness. Add browser checks for keyboard and phone layouts.
7. Run a documented manual camera check, collect a real evaluation result with test conditions, and produce an approved screenshot plus a short limitations note. Only then update the portfolio Result field.

## Done means

A fresh clone has documented install/start commands; a visitor can complete the collection/training/prediction flow; camera/model failures are recoverable; automated checks pass; the held-out result and limitations are recorded. A screenshot or training confidence alone is not evidence of model accuracy.

No customer data, production credentials, or private product implementation is needed. No push or deployment is included in this planning step.
