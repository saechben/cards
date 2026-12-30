# Dear Memori motion preview

This review page lives outside the Worker assets. It uses the ferry gallery fixtures and an invented message. It does not create cards, spend credits or save personal data.

Run the following commands in `app/` with the app dependencies and sample store available.

```sh
node --test motion-lab/sequence.test.js
node motion-lab/build.mjs
```

Open `motion-lab/dist/Dear-Memori-Motion.html` in a browser. The build also accepts the path to the ferry gallery directory and the output path as positional arguments. The export embeds the photos and fonts so it works offline. Keep the export and gallery outside version control.

Choose **Compare** for simultaneous playback or choose an individual motion to see it at full size. The four chapter names replay one section at a time. Drag the playhead to scrub, press Space to play or pause and use the speed control to switch between full and half speed. Reduced motion starts on the sealed envelope and supports static chapter jumps.

**While you wait** simulates the generation screen. You can apply one of sixteen stamp combinations to the sample postcard or play a four-pair memory game. Reload to reset the demo.

## Four stories

Run `node motion-lab/context-build.mjs` in `app/`. The ignored sample folder `motion-lab/private/context/` holds `ridge.jpg`, `shore.jpg`, `bake.jpg` and `records.json` keyed by `ridge`, `shore`, `bake` and `quiet`. You can pass another folder and output path as positional arguments. The last story reuses the second photograph. Each writer record has a photo front and a letter on the reverse.

The build replays the agent responses through the studio, including the interview copy checks and motion validation. It stops if any of the four responses would require a repair or lose its chosen motion. The export uses the study's stationery with the reader's actual `contextTurn` and envelope poses. It needs no credentials or network connection.

Choose a story to play its transition. The first opens on the cover. Click **Interview** to compare the fictional brief with the result, or **Replay from the start** to include the envelope. Compare the wave in Homecoming with the quiet 1.5-second paper turn in Thank you. They share the same photograph. A sender asking for no embellishment can still have a visible turn. Use a static change for an explicit no-motion request or a reduced-motion device. Check half speed, the scrubber and reduced motion. The production card keeps the sender's interview private and includes no study controls.
