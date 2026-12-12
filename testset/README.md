# testset/

The 60-utterance benchmark described in [../docs/02-test-set.md](../docs/02-test-set.md).
Nothing here is uploaded; recordings stay in `recordings/` and are git-ignored.

```
prompts.json         20 prompts × 3 languages + expected parse   (source of truth)
manifest.csv         60 planned recordings + annotation columns  (generated, then hand-filled)
build-manifest.mjs   regenerates manifest.csv (--force drops annotations)
validate.mjs         coverage / speaker / file checks  → npm run testset:validate
recordings/          <lang>-<prompt>-<noise>-<speaker>.wav         (git-ignored)
```

## Workflow

1. `npm run testset:build` — only if `manifest.csv` is missing (or you changed prompts).
2. Record into `recordings/<id>.wav` using the ID printed in the manifest.
3. Fill the row: `status=recorded`, `asr_engine`, `asr_text`, then `correct_*` and `status=annotated`.
4. `npm run testset:validate` — all 60 rows must pass before scoring.
5. Score per language × noise; report the grid, never just the average.

## ID format

`<lang>-<prompt>-<noise>-<speaker>` → `kn-P07-fan-S2.wav`

If an ID in the manifest does not match the file name, validation warns. Do not rename files to
match the manifest; fix the manifest (or re-record) so audio and row are the same recording.

## Adding speakers

Add `S4` to `speakers` in `prompts.json`, regenerate with `--force`, merge annotations by ID
in a spreadsheet. Keep ≥3 speakers and ≥2 per language.

## Do not

- Do not commit audio. `recordings/*` is git-ignored ([.gitignore](../.gitignore)).
- Do not edit `expected_*` to match a model's output. Prompts define truth.
- Do not delete rows to improve coverage — validation will fail, on purpose.
