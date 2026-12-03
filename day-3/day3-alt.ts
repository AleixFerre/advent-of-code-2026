export async function day3_alt() {
  // Credits to Arnau @zooky12
  const path = 'day-3/input.txt';
  const file: String = await Bun.file(path).text();
  const trees = file.split('\n').map(a => a.split(''));

  var res = 0;
  const x = trees.length;
  const y = trees[0].length;
  for (let i = 0; i < x - 1; i++) {
    for (let j = 0; j < y - 1; j++) {
      //count trees
      if (trees[i][j] == '#') {
        for (let n = 1; n < x - i && n < y - j; n++) {
          if (
            trees[i + n][j] == '#' &&
            trees[i][j + n] == '#' &&
            trees[i + n][j + n] == '#'
          )
            res++;
        }
      }
    }
  }
  console.log(res);
}
