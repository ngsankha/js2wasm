import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
const vm = await import('node:vm');
import { execSync } from 'child_process';

import { Lexer } from '../src/lexer.mjs';
import { Parser } from '../src/parser.mjs';
import { Codegen } from '../src/codegen.mjs';
import { Optimizer } from '../src/optimizer.mjs';

describe('WASM Compiler', () => {
    it('compiles all examples with correct semantics without optimizations', () => {
        const exampleFiles = fs.readdirSync('examples').filter(file => file.endsWith('.js'));

        for (const file of exampleFiles) {
            const input = fs.readFileSync(`examples/${file}`, 'utf-8');
            const script = new vm.Script(input);
            const expectedValue = script.runInThisContext();

            const lexer = new Lexer(input);
            const parser = new Parser(lexer);
            const ast = parser.parseProgram();

            const codegen = new Codegen(ast);
            const output = codegen.generate();

            fs.writeFileSync('temp.wat', output);

            // Run the file with `wasmtime temp.wat --invoke _start` to get the return value
            const stdout = execSync(`wasmtime temp.wat --invoke _start`);
            const lines = stdout.toString().trim().split('\n');
            console.log(lines);
            const receivedValue = parseInt(lines[lines.length - 1], 10);

            assert.equal(receivedValue, expectedValue, `Failed on example: ${file}`);
        }
    });

    it('compiles all examples with correct semantics with optimizations', () => {
        const exampleFiles = fs.readdirSync('examples').filter(file => file.endsWith('.js'));

        for (const file of exampleFiles) {
            const input = fs.readFileSync(`examples/${file}`, 'utf-8');
            const script = new vm.Script(input);
            const expectedValue = script.runInThisContext();

            const lexer = new Lexer(input);
            const parser = new Parser(lexer);
            const ast = parser.parseProgram();
            const optimizer = new Optimizer(ast);
            const optimizedAst = optimizer.optimize();

            const codegen = new Codegen(optimizedAst);
            const output = codegen.generate();

            fs.writeFileSync('temp.wat', output);

            // Run the file with `wasmtime temp.wat --invoke _start` to get the return value
            const stdout = execSync(`wasmtime temp.wat --invoke _start`);
            const lines = stdout.toString().trim().split('\n');
            console.log(lines);
            const receivedValue = parseInt(lines[lines.length - 1], 10);

            assert.equal(receivedValue, expectedValue, `Failed on example: ${file}`);
        }
    });
});
