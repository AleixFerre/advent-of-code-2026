export async function day2_alt() {
  // Credits to Arnau @zooky12
  const path = 'day-2/input.txt';
  const file: String = await Bun.file(path).text();
  const input = ('r' + file).split('');

  const cheatmap = new Map<String, number>();
  const repeatingString = 'roygbv';
  const leterValue = repeatingString.split('').map((a, b) => [a, b] as const);
  leterValue.forEach(a => {
    leterValue.forEach(b => {
      cheatmap.set(
        a[0] + b[0],
        ((repeatingString.length - (a[1] - b[1]) - 1) %
          repeatingString.length) +
          1
      );
    });
  });

  var res = 0;
  for (var i = 1; i < input.length; i++) {
    res += cheatmap.get(input[i - 1] + input[i])!;
  }
  console.log(res);
}
