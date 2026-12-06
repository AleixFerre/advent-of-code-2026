export async function day6_alt() {
    // Credits to Arnau @zooky12

    /**
     * Asumptions (that are correct):
     * The connections create a perfect square
     * Input doesnt have connection duplicates like 1-2 2-1
     */

    const path = "day-6/input.txt";
    const file = String(await Bun.file(path).text()).trim();
    const input = file.split("\n");
    const connections = new Map<number,number[]>();

    input.forEach(instruction=>{ // build map of connections (bouth ways)
        const lightConnections = instruction.match(/\d+/g)?.map(Number) ?? [];
        const mainLight = lightConnections[0];
        for (let i = 1; i < lightConnections.length; i++){
            const connectedLight = lightConnections[i];
            if (!connections.has(mainLight)) connections.set(mainLight, [connectedLight]); // add to main light
            else connections.get(mainLight)!.push(connectedLight);
            if (!connections.has(connectedLight)) connections.set(connectedLight, [mainLight]); // add to connected light
            else connections.get(connectedLight)!.push(mainLight);
        }
    });

    //step gets the next inner corner of the cube beggining from a corner, farsides mark the sides of the corner that are in the oposite directions of the center
    const step = (corner:number,farSides:number[]): [number,number[]] => {
        const nearSides = connections.get(corner)?.filter(a=>!farSides?.includes(a));
        if (nearSides?.length !== 2) return [-1,[]]; // all items inside a square have 2 farsides and 2 nearsides by definition
        const connectionsSide1 = connections.get(nearSides[0]);
        const connectionsSide2 = connections.get(nearSides[1]);
        const nextCorner = connectionsSide1?.find(a=>a!=corner && connectionsSide2?.includes(a))??-1;
        return [nextCorner,nearSides];
    }

    const squareSide = Math.sqrt(connections.size);
    const steps = (squareSide-1)/2
    const firstCorner = [...connections].find(a=>a[1].length===2)?.[0] ?? -1;
    let nextCorner:[number,number[]] = [firstCorner,[]];

    for(let i = 0; i < steps; i++) nextCorner = step(nextCorner[0],nextCorner[1]);

    console.log(nextCorner[0]);
}
