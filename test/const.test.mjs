import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Lexer } from '../src/lexer.mjs';
import { Parser } from '../src/parser.mjs';
import { Codegen } from '../src/codegen.mjs';

describe('Const Support', () => {
    it('should parse const declarations', () => {
        const input = `
function test() {
    const x = 5;
    return x;
}
test();
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const ast = parser.parseProgram();
        
        // Check that const is in the AST
        const func = ast[1];
        const body = func[3];
        const firstStmt = body[1][0];
        
        assert.strictEqual(firstStmt[1][0], 'const');
    });

    it('should inline simple const values', () => {
        const input = `
function test() {
    const PI = 3;
    const radius = 5;
    return PI * radius;
}
test();
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const codegen = new Codegen(parser.parseProgram());
        const output = codegen.generate();
        
        // Should inline both PI and radius
        assert.match(output, /i32\.const 3/);
        assert.match(output, /i32\.const 5/);
        // Should not have local variables for PI or radius
        assert.doesNotMatch(output, /local \$PI/);
        assert.doesNotMatch(output, /local \$radius/);
    });

    it('should evaluate const expressions at compile time', () => {
        const input = `
function test() {
    const A = 10;
    const B = 20;
    const C = A + B;
    return C;
}
test();
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const codegen = new Codegen(parser.parseProgram());
        const output = codegen.generate();
        
        // C should be evaluated to 30 at compile time
        assert.match(output, /i32\.const 30/);
        // Should not have local variables for A, B, or C
        assert.doesNotMatch(output, /local \$A/);
        assert.doesNotMatch(output, /local \$B/);
        assert.doesNotMatch(output, /local \$C/);
    });

    it('should handle const with complex expressions', () => {
        const input = `
function test(x) {
    const MULTIPLIER = 2;
    const OFFSET = 5;
    const COMPUTED = MULTIPLIER * OFFSET;
    let result = x * MULTIPLIER + OFFSET + COMPUTED;
    return result;
}
test(10);
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const codegen = new Codegen(parser.parseProgram());
        const output = codegen.generate();
        
        // MULTIPLIER, OFFSET, and COMPUTED should all be inlined
        assert.match(output, /i32\.const 2/);
        assert.match(output, /i32\.const 5/);
        assert.match(output, /i32\.const 10/); // COMPUTED = 2 * 5
        // Only result should have a local
        assert.match(output, /local \$result/);
        assert.doesNotMatch(output, /local \$MULTIPLIER/);
        assert.doesNotMatch(output, /local \$OFFSET/);
        assert.doesNotMatch(output, /local \$COMPUTED/);
    });

    it('should handle const in conditionals', () => {
        const input = `
function test(x) {
    const MAX = 100;
    if (x > MAX) {
        return MAX;
    }
    return x;
}
test(50);
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const codegen = new Codegen(parser.parseProgram());
        const output = codegen.generate();
        
        // MAX should be inlined
        assert.match(output, /i32\.const 100/);
        assert.doesNotMatch(output, /local \$MAX/);
    });

    it('should remove unused const variables', () => {
        const input = `
function test(x) {
    const UNUSED = 42;
    const USED = 10;
    return x + USED;
}
test(5);
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const codegen = new Codegen(parser.parseProgram());
        const output = codegen.generate();
        
        // USED should be inlined, UNUSED should not appear
        assert.match(output, /i32\.const 10/);
        assert.doesNotMatch(output, /42/);
        assert.doesNotMatch(output, /UNUSED/);
    });

    it('should handle mix of let and const', () => {
        const input = `
function test(x) {
    const MULTIPLIER = 3;
    let temp = x * MULTIPLIER;
    temp = temp + 1;
    return temp;
}
test(5);
`;
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);
        const codegen = new Codegen(parser.parseProgram());
        const output = codegen.generate();
        
        // MULTIPLIER should be inlined
        assert.match(output, /i32\.const 3/);
        // temp should have a local (it's mutable)
        assert.match(output, /local \$temp/);
        assert.doesNotMatch(output, /local \$MULTIPLIER/);
    });
});
