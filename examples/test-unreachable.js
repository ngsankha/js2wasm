function unreachableAfterReturn(n) {
    if (n < 0) {
        return 0;
    }
    
    let result = n * 2;
    return result;
    
    let unused1 = 100;
    let unused2 = 200;
    return unused1 + unused2;
}

unreachableAfterReturn(5);
