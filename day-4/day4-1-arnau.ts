export async function day4_alt() {
    // Credits to Arnau @zooky12
    const path = "day-4/input.txt";
    const file:string = await Bun.file(path).text();
    const input = file.trim().split(/\r?\n/).map(a=>[...a]);
    const emptyColor = "?";

    const fits = (barcode: string[], size: number):boolean => {
        // tests if a sequence length fits in a barcode
        const refs: string[] = new Array(size).fill(emptyColor);
        return barcode.every((s,n)=>{
            const i = n % size;
            if (s === emptyColor) return true;
            if (refs[i] === emptyColor) {refs[i] = s; return true}
            if (refs[i] === s) return true;
            return false;
        })
    };

    const minPeriod = (barcode: string[]):number => {
        // finds the minimum sequence length that fits a barcode
        for (let size = 1; size <= barcode.length; size++) {
            if (fits(barcode, size)) return size;
        }
        return 0;
    };

    console.log(input.reduce((sum, b) => sum + minPeriod(b), 0));
}
