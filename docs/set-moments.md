# Sharing a moment in a DJ set

Open a DJ profile and play a recording. Once the clock passes the first second, select the elapsed time next to the link icon. If the browser blocks clipboard access, the same link appears below the waveform. Focus the field to select it.

Opening the link takes the listener to the recording. Choose **Play from** to start at the shared time. The standard play and pause controls still work. Opening a link leaves audio playback untouched.

## Link format

`/artists/<slug>#set=<uuid>&t=<seconds>`

The timestamp is a whole number of seconds from 0 through 86,399. The link contains the public artist slug and recording ID. The player reads audio only from the artist catalogue. The app omits the source page's search parameters, tracking data and audio address when copying a link.

If an older recording is outside the loaded pages, the profile requests that one ID within the artist's catalogue. Loading the next page keeps each recording visible once. An unavailable recording leaves the normal archive usable.

## Checks before release

- Open a link in a fresh tab and check that the correct card is focused while the player stays silent.
- Copy a paused position, verify the timestamp, then repeat with clipboard permission blocked.
- Use **Play from** twice on the active recording. Playback should return to the same position without pausing or reloading.
- Check a missing recording, a different artist, a malformed fragment and `#sets`. None should play audio.
- Hold **Load more sets** down while waveforms finish loading or fail. The button should stay in place through release.
- Try the link on a phone with the screen locked and unlocked after playback starts. Browser emulation cannot establish how a physical device handles media controls.

The offline tests are in `tests/set-cue.test.mjs`, `tests/artist-archive.test.mjs` and `tests/player-controls.test.mjs`.
