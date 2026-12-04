export async function day2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const path = 'day-2/input.txt';

  try {
    const waypointPatternColors = ['r', 'o', 'y', 'g', 'b', 'v'];

    const instructions = (await Bun.file(path).text()).trim();

    let totalDistanceRobot = 0;
    let currentPosIdx = 0;
    const sizePattern = waypointPatternColors.length;

    for (let i = 0; i < instructions.length; i++) {
      const nextChar = instructions.charAt(i);

      const nextIdx = waypointPatternColors.indexOf(nextChar);

      if (nextIdx !== -1) {
        let distanceMoved = (nextIdx - currentPosIdx + sizePattern) % sizePattern;

        if (distanceMoved === 0) { distanceMoved = sizePattern; }

        totalDistanceRobot += distanceMoved;
        currentPosIdx = nextIdx;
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

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
