# Sound and video

**play(sound)** plays a sound once, start to finish. Several sounds can play at the same time, so a
jump sound and a point sound don't cut each other off. Put sound files in `assets/`:

```vi
jump():
  speed = -3
  play(\assets\jump.mp3)
```

**audio_content** shows a small player: a round play / pause button, a progress bar and the time.
`text_color` sets the button's colour.

```vi
podcast:
  width: 90
  audio_content: \assets\episode_1.mp3
  text_color: indigo
```

**video_content** shows a video with play controls. Without a `height` it is 16:9; with one, the
video fits inside that height.

```vi
trailer:
  width: max
  video_content: "https://example.com/trailer.mp4"
```

- Files: `\assets\name.mp3` (or .wav, .m4a, .mp4) from your project, or a web address in quotes.
- Sound and video work in the preview and in built apps. A program without a screen (`main`
  function) can't play sound.
