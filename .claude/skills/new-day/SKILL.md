---
name: new-day
description: Scaffold the next Advent of Code day so Aleix can start solving — create `day-N/` with his two empty part files, an empty input.txt, wire both functions into index.ts and set DAY=N in .env. Use when the user says "create a new day", "start day N", "set up today's day" or similar. Only Aleix's two parts; teammates, reference, reviews and visualization are the add-day skill's job, later.
---

# Start a new day

Sets up the bare minimum for Aleix to solve a new puzzle and run it with `bun run start`. Touch nothing else: no teammates' files, no reference, no `docs/` site code. Those come later through the `add-day` skill.

## 1. Pick N

- If the user gave a day number, use it.
- Otherwise N = highest existing `day-N/` folder + 1.
- If `day-N/` already exists, stop and tell the user; never overwrite their code.

## 2. Create Aleix's two parts

`day-N/dayN-1-aleix.ts` (N without padding):

```ts
export async function dayN() {
  const path = 'day-N/input.txt';
  const lines = (await Bun.file(path).text()).split('\n');

  let total = 0;

  console.log(total);
}
```

`day-N/dayN-2-aleix.ts`: the same, with the function named `dayN_2`.

No credits line (Aleix's files never have one).

## 3. Empty input

Create an empty `day-N/input.txt` **only if it doesn't exist**, so the runner doesn't crash before the user pastes their input. It's gitignored (`input*.txt`); never commit it or fill it in yourself.

## 4. Wire into index.ts

- Add the imports after the last existing import:
  ```ts
  import { dayN } from './day-N/dayN-1-aleix';
  import { dayN_2 } from './day-N/dayN-2-aleix';
  ```
- Append a new entry at the end of `daysFunctions`: `[dayN, dayN_2],`. Its position must be index N-1 (the runner maps `DAY` to `daysFunctions[DAY - 1]`). If earlier days are missing from the array, stop and tell the user instead of padding.

## 5. Switch .env

Set `.env` to `DAY=N` (it holds only that line). `.env` is gitignored; `.env.template` stays as it is.

## 6. Check

Run `bun run start`. It should print `--- Results of Day N ---` and `0` for both parts. Report the files created and that the run worked. Don't commit unless the user asks.
