export async function day2_2_alt() {
  // Credits to Arnau @zooky12
  const path = "day-2/input.txt";
  const file = await Bun.file(path).text();
  const input = (file).split("");

  const repeatingString = "roygbv";
  const leterCount = new Map(repeatingString.split("").map((a) => [a, 0]));
  input.forEach(a => leterCount.set(a, leterCount.get(a)! + 1));
  const arrCount = leterCount.entries().toArray();
  var edgecase = 0;
  for (let i = 1; i < arrCount.length; i++) {
    if (arrCount[i][1] == 0) edgecase = i;
    else break;
  }
  console.log((input.length - 1) * 6 + 1 + edgecase);
}
