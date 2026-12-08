export async function day7_2() {
  const path = 'day-7/input.txt';
  const lines = (await Bun.file(path).text())
    .split('\n')
    .map(l => l.split(' is '));

  const locations: Locations = new Map<string, Action[]>();

  for (const [key, unparsedAction] of lines) {
    const current = locations.get(key);

    if (current) {
      locations.set(key, [...current, parseAction(unparsedAction, locations)]);
    } else {
      locations.set(key, [parseAction(unparsedAction, locations)]);
    }
  }

  const idToFind = 'X'; // TODO: It will not work
  console.log(idToFind, resolveRecipe(locations.get(idToFind)!));
}

type Point = [number, number];
type Action = () => Point | null;
type Locations = Map<string, Action[]>;

function parseAction(action: string, locations: Locations): Action {
  // Returns a final value
  if (action.startsWith('at')) {
    return () =>
      action
        .split(' ')[1]
        .split(',')
        .map(p => Number(p)) as Point;
  }

  // Between A and B
  if (action.startsWith('between')) {
    return () => {
      const [pointId1, pointId2] = action
        .replace('between ', '')
        .split(' and ');
      const pointRecipe1 = locations.get(pointId1);
      const pointRecipe2 = locations.get(pointId2);

      if (!pointRecipe1 || !pointRecipe2) return null;

      const point1 = resolveRecipe(pointRecipe1);
      const point2 = resolveRecipe(pointRecipe2);

      if (!point1 || !point2) return null;

      return [
        point2[0] + (point1[0] - point2[0]) / 2,
        point2[1] + (point1[1] - point2[1]) / 2,
      ];
    };
  }

  // Distance from A
  return () => {
    const [vectorUnparsed, to] = action.split(' from ');
    const distance: Point = vectorUnparsed
      .split(',')
      .map(s => Number(s)) as Point;

    const pointToRecipe = locations.get(to);

    if (!pointToRecipe) return null;

    const pointTo = resolveRecipe(pointToRecipe);

    if (!pointTo) return null;

    return [pointTo[0] + distance[0], pointTo[1] + distance[1]] as Point;
  };
}

function resolveRecipe(actions: Action[]): Point | null {
  for (const action of actions) {
    const res = action();
    if (res) return res;
  }
  return null;
}
