# Original application run — 14 December 2026

Only ML5-Face-detection was run. Application source is unchanged.

- Installed existing dependencies with npm install --ignore-scripts --no-audit --no-fund (105 packages). A new npm package-lock.json records the resolved dependencies. The original yarn.lock was restored after npm touched it.
- npm start fails because the script invokes Yarn, which is not installed on this PC.
- Started the unmodified server with PORT=3020 and node index.js. Local preview: http://localhost:3020/.
- Browser page loads the black 550x500 drawing canvas and the “Who is this?” label input.
- Browser reports NotFoundError: Requested device not found. Windows device inventory returned no present Camera/Image-class device. No camera capture/training dataset was collected.
- Pressing T then Enter without samples logs MODE: training and throws TypeError: Cannot read properties of undefined (reading xs) inside ml5. No visible recovery message appears.
- Reloaded the page after the failure. The server remains running for local review.

The active page loads faceApi.js, not the separate MobileNet feature-extraction experiment. The intended flow is C + Enter to collect labeled landmark samples, T + Enter to normalize/train, then P + Enter to classify the current landmark input. Facial outlines are drawn on the canvas; predictions are logged to the console. The model takes two aggregated landmark coordinates, so it is an experimental classifier rather than validated identity recognition.

Verified: server and page startup, visible UI, no-camera behaviour, empty-data training failure. Unverified: successful camera/model initialization, labeled capture, completed training and correct held-out predictions. No successful face-recognition result is claimed.

Next fixes, if proceeding: portable npm start; explicit camera availability/permission states; visible Collect/Train/Predict controls; fresh-input and training-readiness guards; informative errors; then a camera-backed evaluation with documented conditions.
