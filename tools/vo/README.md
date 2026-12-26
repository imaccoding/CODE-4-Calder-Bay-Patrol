# Adding or changing a spoken line

The finished clips are in `public/assets/vo`. The models that made them are not kept (about 7 GB), so a new line stays
silent, with its Thai subtitle still shown, until it is spoken.

## On GitHub

1. Add the line to `extra.txt`: `Thai text exactly as in the game|speaker|style|English`. A line with a changing name or
   number goes into `patterns.txt`, a radio phrase into `radio.txt`.
2. Push the change on a branch named `voices-...`, or start the workflow "voices" by hand. Ten machines speak what has no
   clip yet, listen to it with Whisper and try again where the words are wrong; the last job puts the clips together.
3. Download the artifact `voices` and copy its `public/assets/vo` over the one in the project. `log.jsonl` has the score of
   every clip: listen to the low ones.

## On a computer with a graphics card

1. Add the line to `extra.txt`: `Thai text exactly as in the game|speaker|style|English`.
2. Set up Python 3.12 with PyTorch (CUDA), `voxcpm`, `transformers`, `librosa`, `soundfile`, `resemblyzer`, and download
   `openbmb/VoxCPM2` and `openai/whisper-large-v3-turbo` into one Hugging Face folder (`VO_MODELS`).
3. Convert `refs/*.flac` to wav in `<out>/refs`, so everybody keeps the voice they have now.
4. `python jobs.py lines.json <project folder> jobs.json base.json <project folder>/public/assets/vo/vo.json` lists only
   what has no clip yet. Leave out the last argument to list everything. Use the `lines.json` in this folder: `lines.txt`
   refers to its numbering.
5. `python gen.py jobs.json <out> all`. On Windows set `PYTHONUTF8=1`.
6. `python build.py <out> base.json ../../public/assets/vo add` puts the new clips in and keeps the rest. New radio
   phrases go into a further file (`rad_<voice>_1.ogg`). Without `add` the whole folder is rebuilt from `<out>`, and every
   clip that is not in `<out>` is deleted.

Never insert words into the middle of the word lists in `jobs.py`: the numbered groups would shift.
