export async function day1_2_alt() {
  // Credits to Arnau @zooky12
  const path = 'day-1/input.txt';
  const file = await Bun.file(path).text();

  var arr = file.split('\n');

  const resArr = new Map<number, number>();

  arr.forEach(a => {
    var b = Number(a);
    if (resArr.has(b)) resArr.set(b, resArr.get(b)! + 1);
    else resArr.set(b, 1);
  });

  const resArrSorted = new Map(
    [...resArr.entries()].sort((a, b) => a[1] - b[1])
  );

  var res =
    [...resArrSorted.entries()].at(0)?.[0]! *
    [...resArrSorted.entries()].at(1)?.[0]! *
    [...resArrSorted.entries()].at(2)?.[0]!;

  console.log(res);
}
