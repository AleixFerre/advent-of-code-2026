export async function day3_2_alt() {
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
          for (let m = 0; m <= j && m < x - i && m < x - i - n; m++) {
            if (
              trees[i + n][j - m] == '#' &&
              trees[i + m][j + n] == '#' &&
              trees[i + n + m][j + n - m] == '#'
            )
              res++;
          }
        }
      }
    }
  }
  console.log(res);
}
