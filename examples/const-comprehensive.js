// Comprehensive const example demonstrating immutability and optimization

function circleArea(radius) {
    const PI = 3;
    const TWO = 2;
    const DIAMETER = TWO * radius;
    return PI * radius * radius;
}

function fibonacci(n) {
    const ZERO = 0;
    const ONE = 1;
    const TWO = 2;
    
    if (n <= ZERO) {
        return ZERO;
    }
    if (n == ONE) {
        return ONE;
    }
    
    let prev = ZERO;
    let curr = ONE;
    let count = TWO;
    
    while (count <= n) {
        let next = prev + curr;
        prev = curr;
        curr = next;
        count = count + ONE;
    }
    
    return curr;
}

function clamp(value) {
    const MIN = 0;
    const MAX = 100;
    const DEFAULT = 50;
    
    if (value < MIN) {
        return MIN;
    }
    if (value > MAX) {
        return MAX;
    }
    return value;
}

circleArea(5);
