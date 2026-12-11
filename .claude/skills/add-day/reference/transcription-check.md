# Brief: the transcription cross-check

A wrong character in a transcription spoils everything after it: the answers, the times, the review and the replay (day 8's extra `0` cost a full re-review). So every screenshot is transcribed **twice, independently**, and the two copies are diffed.

Spawn a **fresh** agent (`general-purpose`, `model: "sonnet"`: it only copies, and it runs in parallel with your own transcription) per screenshot set, with this brief and:

- the screenshot files' paths;
- the language (`ts` or `java`);
- where to write: `<scratchpad>/check/dayN-P-author.<ext>`.

Never give it your transcription, and never say what you think the code does.

After both are done, diff them with `git diff --no-index --word-diff=color <its copy> day-N/dayN-P-author.<ext>`.

- **Expected differences:** only what the add-day skill allows, which is the wrapper, the input path, the `console.log` and the credits line.
- **Any other difference:** open the screenshot region again and settle it from the image. If the image doesn't settle it, ask the user. Never pick the version that "makes more sense": a bug in the screenshot stays a bug.

---

You are copying source code from screenshots into a text file, **character for character**. Someone else is copying the same screenshots separately, and the two copies will be compared, so any guess shows up as a difference.

- **Copy exactly what is in the image:** indentation (spaces vs tabs as far as you can tell, and the same depth), blank lines, comments in any language, typos, unused variables, odd spacing, and code that looks wrong. Never fix, finish, tidy or reformat anything.
- **Number literals and operators need the closest look:** count the digits (`1000` vs `10000`), and check `<` vs `<=`, `-1` vs `- 1`, `==` vs `===`, `i++` vs `++i`, and `,` vs `.`.
- **When the code spans several images,** join them where they overlap, and copy the overlapping lines once.
- **When a character is unreadable** (cropped, blurry or cut mid-line), write your best reading and list it in your report with its line number. Don't silently pick one.
- **Write only the code that is visible.** Add no wrapper, imports, credits or `console.log` that isn't in the image.

Write the file to the path you were given, then report in a few lines:

- the line count;
- every spot you were unsure of, with its line number and the alternatives you considered.
