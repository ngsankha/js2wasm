// More optimization examples

function constantArithmetic() {
    // All of these will be folded to constants
    let a = 10 + 20;
    let b = 100 - 50;
    let c = 5 * 6;
    let d = 100 / 4;
    let e = 17 % 3;
    return a + b + c + d + e;
}

function algebraicSimplification(x, y) {
    // These will be simplified
    let a = x + 0;      // -> x
    let b = y * 1;      // -> y
    let c = x - 0;      // -> x
    let d = y / 1;      // -> y
    let e = x * 0;      // -> 0
    return a + b + c + d + e;
}

function deadBranches(x) {
    // The false branch is eliminated
    if (5 > 3) {
        return x + 1;
    } else {
        return x - 1;   // Dead code
    }
}

function unreachableAfterReturn(n) {
    if (n < 0) {
        return 0;
    }
    
    let result = n * 2;
    return result;
    
    // All of this is unreachable and will be eliminated
    let unused1 = 100;
    let unused2 = 200;
    return unused1 + unused2;
}

function multipleOptimizations(x) {
    // Combines constant folding, dead code, and unused variable elimination
    let a = 5 + 5;              // -> 10
    let b = a * 1;              // -> a
    let unused = 999;           // Eliminated
    
    if (2 == 2) {               // Condition -> 1 (true)
        return b + x;
    }
    
    return 0;                   // Unreachable
}

// Call all functions
constantArithmetic();
