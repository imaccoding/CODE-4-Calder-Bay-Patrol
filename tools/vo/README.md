# Adding or changing a spoken line

The finished clips are in `public/assets/vo`. The models that made them are not kept (about 7 GB), so a new line stays
silent, with its Thai subtitle still shown, until these steps are run again.

1. Add the line to `extra.txt`: `Thai text exactly as in the game|speaker|style|English`.
2. Set up Python 3.12 with PyTorch (CUDA), `voxcpm`, `transformers`, `librosa`, `soundfile`, `resemblyzer`, and download
   `openbmb/VoxCPM2` and `openai/whisper-large-v3-turbo` into one Hugging Face folder (`VO_MODELS`).
3. Convert `refs/*.flac` to wav in `<out>/refs`, so everybody keeps the voice they have now.
4. `python jobs.py lines.json <project folder> jobs.json base.json`. Use the `lines.json` in this folder: `lines.txt`
   refers to its numbering.
5. `python gen.py jobs.json <out> all`. Remove jobs from `jobs.json` that already have a clip.
6. `python build.py <out> base.json ../../public/assets/vo` rebuilds the whole folder from `<out>`. For a few new lines,
   use a separate target folder, then copy the new clips and add their entries to `vo.json`.

Never insert words into the middle of the word lists in `jobs.py`: the numbered groups would shift.
