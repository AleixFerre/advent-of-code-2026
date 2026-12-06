export async function day6_2_alt() {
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

    const references = new Map<number,[number,number]>([[1,[47,30]],[2,[29,59]],[3,[56,35]]]); // reference points given by the problem
    const foundReferences = new Set<number>();

    input.forEach(instruction=>{ // build map of connections (bouth ways)
        const lightConnections = instruction.match(/\d+/g)?.map(Number) ?? [];
        const mainLight = lightConnections[0];
        for (let i = 1; i < lightConnections.length; i++){
            const connectedLight = lightConnections[i];
            if (!connections.has(mainLight))
                connections.set(mainLight, [connectedLight]); // add to main light
            else connections.get(mainLight)!.push(connectedLight);
            if (!connections.has(connectedLight))
                connections.set(connectedLight, [mainLight]); // add to connected light
            else connections.get(connectedLight)!.push(mainLight);
        }
    });

    const auxiliarCenter = 2026; // final number to find, we evaluate each conection giving it a value [number,number] that represents distance in 2 axis from this point
    const computedLights = new Map<number,[number,number]>();
    const toComputeLights = new Map<number,[number,number]>(); // to expand next iteration
    const cordenatecompresor = Math.sqrt(connections.size)+100; // the final cordenats don't have to be in the square so we add a +100 buffer
    const finalCandidates = new Set<number>();

    toComputeLights.set(auxiliarCenter,[0,0]); // initialize

    while(finalCandidates.size !== 1){ // when final candidates is 1 we exit, this is ensured by the problem description
        const computingLights = [...toComputeLights]
        toComputeLights.clear();
        computingLights.forEach(fatherLight=>{
            const fatherLightPos = fatherLight[1];
            connections.get(fatherLight[0])!.filter(neighbourLight=>!computedLights.has(neighbourLight))
            .forEach(newLight=>{
                // clever formula to give geometric distance
                // it uses the knowledge that the graph is searched in a diamond shape
                // to evaluate edges of the diamond shaped search twice and vertices once
                // the geometry of the search also makes it so that "fathers" aren't searched
                const computedLightPos = toComputeLights.get(newLight);
                if(!computedLightPos)
                    toComputeLights.set(newLight,[fatherLightPos[0]+1,fatherLightPos[1]]);
                else if (computedLightPos![0]-2 === fatherLightPos[0])
                    toComputeLights.set(newLight,[computedLightPos[0]-1,computedLightPos[1]+1])
                else if (computedLightPos![0] > fatherLightPos[0])
                    toComputeLights.set(newLight,[computedLightPos[0]-1,fatherLightPos[1]+1])
            })
            computedLights.set(fatherLight[0],fatherLight[1]);
            if(references.has(fatherLight[0])) { // if a reference has been found
                foundReferences.add(fatherLight[0]);
                const reference = references.get(fatherLight[0])!;
                const displacement = computedLights.get(fatherLight[0])!;
                let auxCandidates = [ // 8 posible rotations and flips
                    [reference[0]+displacement[0],reference[1]+displacement[1]],
                    [reference[0]-displacement[0],reference[1]+displacement[1]],
                    [reference[0]+displacement[0],reference[1]-displacement[1]],
                    [reference[0]-displacement[0],reference[1]-displacement[1]],
                    [reference[0]+displacement[1],reference[1]+displacement[0]],
                    [reference[0]-displacement[1],reference[1]+displacement[0]],
                    [reference[0]+displacement[1],reference[1]-displacement[0]],
                    [reference[0]-displacement[1],reference[1]-displacement[0]]]
                if (foundReferences.size === 1){
                    auxCandidates.forEach(a=>finalCandidates.add(a[0]*cordenatecompresor+a[1]))
                }else{ // only duplicates stay
                    auxCandidates = auxCandidates.filter(a=>finalCandidates.has(a[0]*cordenatecompresor+a[1]))
                    finalCandidates.clear();
                    auxCandidates.forEach(a=>finalCandidates.add(a[0]*cordenatecompresor+a[1]))
                }
            }
        });
    }
    // decode and show output
    const x = Math.trunc([...finalCandidates][0]/cordenatecompresor);
    const y = [...finalCandidates][0] - x*cordenatecompresor;
    console.log(x,y);
}
