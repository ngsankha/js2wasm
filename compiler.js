#!/usr/bin/env node

// get cmd arg
import fs from 'node:fs';
import path from 'node:path';
import { Lexer } from './src/lexer.mjs';
import { Parser } from './src/parser.mjs';
import { Optimizer } from './src/optimizer.mjs';
import { Codegen } from './src/codegen.mjs';

const args = process.argv.slice(2);

if (args.length !== 1) {
    console.error('Usage: node compiler.js <source-file>');
    process.exit(1);
}

const sourceFile = args[0];
const sourceCode = fs.readFileSync(path.resolve(sourceFile), 'utf-8');

const lexer = new Lexer(sourceCode);
const parser = new Parser(lexer);
const ast = parser.parseProgram();

// Optimize AST
const optimizer = new Optimizer(ast);
const optimizedAst = optimizer.optimize();

const codegen = new Codegen(optimizedAst);
const output = codegen.generate();

console.log(output);
