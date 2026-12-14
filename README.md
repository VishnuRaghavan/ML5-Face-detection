# Face Signal Lab

A local-first browser experiment by Vishnu Raghavan. Collect facial expressions, train a small neural network, and inspect results on separate held-out takes. This evolves the original ML5 face-classification experiment into an inspectable end-to-end learning workflow.

It classifies **Neutral**, **Smile**, and **Mouth open**. It does not recognize a person's identity, infer their emotional state, or provide authentication.

## Run on your Mac or Windows PC

Install Node.js 22 or 24. In this project folder:

```sh
npm ci
npm start
```

Open http://localhost:3020. There is no frontend build step and no Yarn requirement. `npm run dev` enables Node's file watcher. Set `PORT` to choose a different port. The server binds to loopback by default, so another device's `localhost` does not reach this PC. A hosted camera demo must use HTTPS.

The npm lockfile pins dependencies. `.npmrc` disables dependency lifecycle scripts because this application serves ml5's already-built browser bundle; it does not build ml5 or run its Node tools. Upstream ml5 carries build-tool engine/peer warnings; this application uses its static browser distribution, and clean npm installation is checked separately. Never run `npm audit fix --force` to silence unrelated upstream warnings without testing the browser APIs.

## Without a webcam

1. Choose **Try sample lab**. It loads generated landmark coordinates, not photographs or recorded people.
2. Choose **Train neural network**. The actual ml5 network is trained on 108 synthetic frames from nine training takes.
3. Choose **Evaluate held-out takes**. It evaluates 36 synthetic frames from three separate test takes.
4. Select an expression card and choose **Predict current expression**.
5. Download the report. Synthetic origin and limitations are included in the report and UI.

Synthetic results verify the software workflow. They are deliberately easy fixtures and **must not be advertised as real-camera accuracy**. Neural-network initialization is random, so scores/loss may differ between runs even though the fixtures are deterministic.

## With your Mac webcam

1. Open the local URL in Chrome or Safari. Choose **Use my camera**, then allow camera access in the browser. The first run downloads face-model weights, so an internet connection is required.
2. Keep exactly one face in view. Choose an expression card.
3. Record at least **two training takes** for that expression. Each take collects 12 fresh valid frames. Step out and return between takes, vary angle/distance slightly, and vary expression intensity.
4. Record at least **one separate test take**. Do not use the same take for both roles.
5. Repeat for all three expressions, then train and evaluate. A larger and more varied dataset is preferable to rapid repeated frames.
6. Inspect the confusion matrix, baseline, and macro F1. Download the report with real conditions recorded separately. Repeated evaluation can bias model choices; collect a final new test session before claiming a result.

The camera stops when the tab is hidden, on explicit stop, reset, failure, or page exit. Missing/busy/denied cameras produce a message; stale or multiple-face frames are rejected. A take that cannot gather valid frames is discarded rather than partially saved. Changing input source resets the dataset/model. Reloading clears all experiment data.

## Architecture

```
camera video -> ml5 FaceMesh -> 24 selected facial landmarks
                                  |
                   translation / scale / roll normalization
                                  |
                   48 x/y inputs per valid frame
                                  |
               labeled whole takes -> training | held-out test
                                  |
                 ml5 neural network: 48 -> 32 ReLU -> 3 softmax
                                  |
                 confidence UI / confusion matrix / JSON report
```

The old classifier reduced all landmarks to two aggregate coordinates. The new feature representation retains mouth, eye, brow, nose, and jaw geometry relative to the eye axis. Position, scale and roll invariance are unit-tested. It does not remove every head-pose or lighting effect.

Only training takes are passed to ml5, so its feature normalization sees training rows only. Internal `validationSplit` is zero: held-out evaluation is performed explicitly at the **whole-take** boundary. Frames within a take are correlated. This is still a within-session test, not independent-person validation.

The network uses 32 hidden units, 60 epochs, batch size 16, and learning rate 0.15. Training loss is shown live; it is not test accuracy. Low-confidence predictions are labeled uncertain. The 65% display threshold is an interface heuristic, not a calibrated rejector or safety guarantee.

## Privacy and resources

Camera pixels and derived coordinates are processed in browser memory. There is no upload endpoint, analytics, automatic data storage, or external inference service. The Node server serves only `web/`, a health endpoint, and the exact local ml5 bundle. Historical source/data folders are not exposed by the server. The library is loaded lazily; FaceMesh weights are fetched by the browser when starting camera processing.

Reports contain counts, labels, take IDs, architecture, timings, confusion matrix, metrics and browser environment—not pictures, model weights, or raw face features. Camera use is deliberate and audio is never requested. A model reload can still involve external asset requests even after a prior run.

## Tests and verification limits

```sh
npm test
```

Tests cover normalized geometry, invalid/stale input, whole-take separation, data sufficiency, confusion-matrix/F1 calculations, majority baseline, training/prediction adapters and HTTP serving boundaries. The browser sample workflow has also been exercised using the real ml5 network. Browser tests complement the mocked adapter tests.

**Live-camera capture, real landmark-model inference, camera training, and Safari/Mac behaviour still require a physical-camera test.** This PC has no camera, so no real-face accuracy or cross-person generalization result is claimed.

## Before using this as a measured portfolio case study

- Complete the Mac camera flow with a new held-out session.
- Record device/browser, number of takes, participants, lighting and evaluation conditions.
- Inspect per-class errors and keep an untouched final test set.
- Export an actual report and publish the conditions and limitations beside any metric.
- Capture an approved screenshot after checking it contains no unwanted personal information.

## Upstream references

- https://docs.ml5js.org/#/reference/facemesh
- https://docs.ml5js.org/#/reference/neural-network
- https://github.com/ml5js/ml5-next-gen

The original experiments remain in `public/` and `views/` for historical reference and are not served. `BASELINE-RUN.md` records the original failures observed before this upgrade.

## Dense landmark visualization

The preview projects the 468-point MediaPipe canonical **3D** face into a frontal view. It no longer treats UV texture coordinates as frontal anatomy or warps the surface around the original hand-placed anchors. Explicit closed eye/lip contours prevent cross-face connector lines. Neutral, smile, and mouth-open fixtures use bounded geometric deformations of that reference; they are illustrations, not captured expressions.

Camera mode draws actual detector coordinates. The classifier still uses 24 selected anchors / 48 normalized inputs, but synthetic fixtures are now versioned `canonical-expression-v2`, so old synthetic reports are not evidence for the revised fixture set. New evaluation reports include the fixture version.

Visual geometry checks cover symmetry, facial proportions, eye/nose/mouth ordering, distinct landmarks, visible mouth opening, and plot bounds for every expression. Browser inspection compares all three expressions on desktop and phone layouts. These checks do not verify real-camera inference.

Canonical geometry/connectivity data is adapted from Google MediaPipe/FaceMesh under Apache-2.0. Attribution and the full license are in `web/THIRD-PARTY-LICENSES.txt`.

## Live demo and continuous deployment

Try it at https://vishnuraghavan.com/labs/face-signal/ . Camera use requires your permission; sample mode works without a camera. Real-camera evaluation on a Mac is still pending.

Every push to `master` runs the application checks, deployment security tests, and static build. Only successful master builds deploy to the production environment. Pull requests test without deployment access. The GitHub Actions run verifies the public `revision.json` matches its commit.

The existing DigitalOcean portfolio server serves a separate static release directory. No model runs on the server, and the demo does not upload camera frames. The app downloads model weights from external hosts when camera mode starts. A dedicated restricted SSH key can only activate validated face-lab artifacts; it cannot run shell commands. GitHub secrets are `FACE_SIGNAL_SSH_KEY` and `FACE_SIGNAL_KNOWN_HOSTS`; variable `DEPLOY_HOST` identifies the Droplet. Never commit private keys.

Releases switch atomically at `/home/portfolio-deploy/face-signal/current`; `previous` retains the last release for manual rollback by the server administrator. If the public verification fails, the workflow fails visibly; inspect Actions before retrying. Deploying a face-lab change does not rebuild or restart the portfolio. Build locally with `npm run build`; only `web/`, the ml5 browser bundle, and the commit revision enter `dist/`. Historical datasets are excluded.

### Collect → Train → Try live

Select Neutral, Smile, or Mouth open and choose **Collect examples** twice for each expression. Choose **Train model**; automatic predictions start when training finishes. The result and class confidence scores update beside the camera, with a label over the preview on smaller screens. **Pause live** / **Try live** pauses or resumes classification. Adding training examples clears the old model so it must be retrained. Invalid or stale frames never enter a collection.

**Advanced evaluation** is optional and collapsed by default. Record separate test takes there to measure held-out performance; these never train the model. Confidence displayed during live use is not measured accuracy. Synthetic sample mode exercises the flow without a camera and is not real-face validation.

The live preview displays only a mirrored facial landmark mesh and its outline. Camera pixels are never drawn to the preview canvas; the hidden video element is used only as detector input.

Collection shows 0/2, 1/2, and 2/2 ✓ for each expression. Each attempt has a 3-second preparation countdown and a 5-second collection countdown; it saves only if 12 fresh, distinct landmark samples were captured. Failed or cancelled attempts do not advance progress.
