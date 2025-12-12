// Test const vs let

function testConst(x) {
    const PI = 3;
    const DOUBLED = PI * 2;
    let radius = x;
    let area = PI * radius * radius;
    return area + DOUBLED;
}

function testMixed(n) {
    const MAX = 100;
    let count = 0;
    
    while (count < n) {
        count = count + 1;
    }
    
    if (count > MAX) {
        return MAX;
    }
    
    return count;
}

testConst(5);
