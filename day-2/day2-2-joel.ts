const waypointPatternColors = ['r', 'o', 'y', 'g', 'b', 'v'];
const sizePattern = waypointPatternColors.length;

export async function day2_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  try {

    const path = 'day-2/input.txt';

    let instructions = (await Bun.file(path).text()).trim();
    // `new StringBuilder(instructions)`: the same text, kept apart as editable chars.
    const sb = instructions.split('');

    let totalDistanceRobot = 0;
    let currentPosIdx = 0;

    while (instructions.length > 0) {

      for (let ranking = 1; ranking <= sizePattern; ranking++) {

        const posBestInRanking = instructions.indexOf(charAtMaxDistanceAtRanking(waypointPatternColors[currentPosIdx], ranking));

        if (posBestInRanking !== -1) {

          const nextPos = waypointPatternColors.indexOf(instructions.charAt(posBestInRanking));

          let distanceMoved = (nextPos - currentPosIdx + sizePattern) % sizePattern;
          if (distanceMoved === 0) { distanceMoved = sizePattern; }

          totalDistanceRobot += distanceMoved;
          currentPosIdx = nextPos;

          sb.splice(posBestInRanking, 1); // sb.deleteCharAt(posBestInRanking)
          instructions = sb.join(''); // sb.toString()

          break;
        }
      }
    }

    console.log('Total distance traveled: ' + totalDistanceRobot);

  } catch (e) {
    // `catch (IOException e)`, then `catch (Exception e)`.
    const message = e instanceof Error ? e.message : String(e);
    if (isIOException(e)) console.error('Error al leer el archivo: ' + message);
    else console.error('Ocurrió un error inesperado: ' + message);
  }
}

function charAtMaxDistanceAtRanking(c: string, nextBestPos: number): string {

  const currentPosIdx = waypointPatternColors.indexOf(c);

  return waypointPatternColors[(currentPosIdx - nextBestPos + sizePattern + 1) % sizePattern];
}

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
