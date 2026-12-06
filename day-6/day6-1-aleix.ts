export async function day6() {
  const path = 'day-6/input.txt';
  const input = (await Bun.file(path).text())
    .split('\n')
    .map(l => l.split('-'));

  const lights = new Map<number, Set<number>>();

  for (const line of input) {
    const connections = line[1].split(',').map(p => Number(p));
    const current = Number(line[0]);
    addOrCreateConnection(lights, current, connections);

    // Make it bidirectional
    for (const connection of connections) {
      addOrCreateConnection(lights, connection, [current]);
    }
  }

  while (lights.size > 1) {
    const edgeLights = lights
      .entries()
      .filter(([_key, value]) => value.size < 4)
      .toArray();

    for (const [key, _value] of edgeLights) {
      removeLight(lights, key);
    }
  }

  console.log(lights.keys().toArray()[0]);
}

function addOrCreateConnection(
  map: Map<number, Set<number>>,
  key: number,
  valuesToAdd: number[]
): void {
  if (!map.has(key)) map.set(key, new Set());

  for (const value of valuesToAdd) {
    map.get(key)!.add(value);
  }
}

function removeLight(map: Map<number, Set<number>>, lightIndex: number): void {
  const backwardLinks = map.get(lightIndex)!;

  for (const link of backwardLinks) {
    map.get(link)?.delete(lightIndex);
  }

  map.delete(lightIndex);
}
