const waypointPatternColors = ['r', 'o', 'y', 'g', 'b', 'v'];
const sizePattern = waypointPatternColors.length;

export async function day2_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const path = 'day-2/input.txt';
  let instructions = (await Bun.file(path).text()).trim();

  let totalDistanceRobot = 0;
  let currentPosIdx = 0;

  while (instructions.length > 0) {
    // Ranking 1 is the same colour (a full turn), then the farthest one, and so on.
    for (let ranking = 1; ranking <= sizePattern; ranking++) {
      const wanted = charAtMaxDistanceAtRanking(waypointPatternColors[currentPosIdx], ranking);
      const posBestInRanking = instructions.indexOf(wanted);

      if (posBestInRanking !== -1) {
        const nextPos = waypointPatternColors.indexOf(instructions[posBestInRanking]);

        let distanceMoved = (nextPos - currentPosIdx + sizePattern) % sizePattern;
        if (distanceMoved === 0) distanceMoved = sizePattern;

        totalDistanceRobot += distanceMoved;
        currentPosIdx = nextPos;

        instructions = instructions.slice(0, posBestInRanking) + instructions.slice(posBestInRanking + 1);
        break;
      }
    }
  }

  console.log(totalDistanceRobot);
}

function charAtMaxDistanceAtRanking(c: string, nextBestPos: number): string {
  const currentPosIdx = waypointPatternColors.indexOf(c);
  return waypointPatternColors[(currentPosIdx - nextBestPos + sizePattern + 1) % sizePattern];
}
