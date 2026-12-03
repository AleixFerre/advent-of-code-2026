export async function day2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const path = 'day-2/input.txt';
  const instructions = (await Bun.file(path).text()).trim();

  const waypointPatternColors = ['r', 'o', 'y', 'g', 'b', 'v'];
  const sizePattern = waypointPatternColors.length;

  let totalDistanceRobot = 0;
  let currentPosIdx = 0;

  for (const nextChar of instructions) {
    const nextIdx = waypointPatternColors.indexOf(nextChar);

    if (nextIdx !== -1) {
      let distanceMoved = (nextIdx - currentPosIdx + sizePattern) % sizePattern;
      if (distanceMoved === 0) distanceMoved = sizePattern;

      totalDistanceRobot += distanceMoved;
      currentPosIdx = nextIdx;
    }
  }

  console.log(totalDistanceRobot);
}
