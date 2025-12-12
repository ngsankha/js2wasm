// Optimization demo: constant folding and dead code elimination

function demo(x) {
    // Constant folding examples
    let a = 2 + 3;           // -> 5
    let b = a * 1;           // -> a (identity)
    let c = b + 0;           // -> b (identity)
    let d = c * 2;           // Should fold if c is constant
    
    // Dead code elimination examples
    let unused = 42;         // Never used - should be eliminated
    
    if (1 == 1) {            // Always true - else eliminated
        return d;
    } else {
        return 999;          // Dead code
    }
    
    return 0;                // Unreachable - eliminated
}

demo(10);
