# RFG Cut

Edit a Chinese interview by rearranging the actual lines people spoke. Import one clip and an SRT or VTT transcript, paste a target script with one line per cut, then audition the matches. Ambiguous lines stay open for review. Export an MP4 and a retimed SRT.

[Mac download](https://github.com/richardsh3n/rfg-cut/releases/tag/v0.3.0) · [中文](../README.md)

Install Node.js 22.12+ and FFmpeg with ffprobe. Unzip the release and run `node scripts/local.mjs` in the extracted directory. Open http://127.0.0.1:8791. For development run `npm ci` and `npm start` in a source checkout.

The optional frame planner supports eligible 29.97 fps constant-frame-rate footage with 48 kHz audio. Review the revised boundaries before committing an export. Whisper models require an initial download. Optional Codex editing shares text and instructions with the configured host. Keep the local working directory private.
