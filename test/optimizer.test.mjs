import { Optimizer } from '../src/optimizer.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('Optimizer', () => {
    describe('Constant Folding', () => {
        it('should fold addition of constants', () => {
            const ast = ['program', ['+', ['number', 2], ['number', 3]]];
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.constantFolding(ast);
            assert.deepStrictEqual(optimized, ['program', ['number', 5]]);
        });

        it('should fold subtraction of constants', () => {
            const expr = ['-', ['number', 10], ['number', 3]];
            const optimizer = new Optimizer(expr);
            const optimized = optimizer.constantFolding(expr);
            assert.deepStrictEqual(optimized, ['number', 7]);
        });

        it('should fold multiplication of constants', () => {
            const expr = ['*', ['number', 4], ['number', 5]];
            const optimizer = new Optimizer(expr);
            const optimized = optimizer.constantFolding(expr);
            assert.deepStrictEqual(optimized, ['number', 20]);
        });

        it('should fold division of constants', () => {
            const expr = ['/', ['number', 20], ['number', 4]];
            const optimizer = new Optimizer(expr);
            const optimized = optimizer.constantFolding(expr);
            assert.deepStrictEqual(optimized, ['number', 5]);
        });

        it('should not divide by zero', () => {
            const expr = ['/', ['number', 10], ['number', 0]];
            const optimizer = new Optimizer(expr);
            const optimized = optimizer.constantFolding(expr);
            // Should remain unchanged
            assert.deepStrictEqual(optimized, expr);
        });

        it('should fold comparison operations', () => {
            const expr1 = ['==', ['number', 5], ['number', 5]];
            const optimizer1 = new Optimizer(expr1);
            assert.deepStrictEqual(optimizer1.constantFolding(expr1), ['number', 1]);

            const expr2 = ['<', ['number', 3], ['number', 7]];
            const optimizer2 = new Optimizer(expr2);
            assert.deepStrictEqual(optimizer2.constantFolding(expr2), ['number', 1]);

            const expr3 = ['>', ['number', 3], ['number', 7]];
            const optimizer3 = new Optimizer(expr3);
            assert.deepStrictEqual(optimizer3.constantFolding(expr3), ['number', 0]);
        });

        it('should apply algebraic simplifications', () => {
            // x + 0 = x
            const expr1 = ['+', ['ident', 'x'], ['number', 0]];
            const optimizer1 = new Optimizer(expr1);
            assert.deepStrictEqual(optimizer1.constantFolding(expr1), ['ident', 'x']);

            // x * 1 = x
            const expr2 = ['*', ['ident', 'y'], ['number', 1]];
            const optimizer2 = new Optimizer(expr2);
            assert.deepStrictEqual(optimizer2.constantFolding(expr2), ['ident', 'y']);

            // x * 0 = 0
            const expr3 = ['*', ['ident', 'z'], ['number', 0]];
            const optimizer3 = new Optimizer(expr3);
            assert.deepStrictEqual(optimizer3.constantFolding(expr3), ['number', 0]);
        });

        it('should fold prefix operations', () => {
            // -5 = -5
            const expr1 = ['prefix', '-', ['number', 5]];
            const optimizer1 = new Optimizer(expr1);
            assert.deepStrictEqual(optimizer1.constantFolding(expr1), ['number', -5]);

            // !0 = 1
            const expr2 = ['prefix', '!', ['number', 0]];
            const optimizer2 = new Optimizer(expr2);
            assert.deepStrictEqual(optimizer2.constantFolding(expr2), ['number', 1]);

            // !5 = 0
            const expr3 = ['prefix', '!', ['number', 5]];
            const optimizer3 = new Optimizer(expr3);
            assert.deepStrictEqual(optimizer3.constantFolding(expr3), ['number', 0]);
        });
    });

    describe('Dead Code Elimination', () => {
        it('should eliminate unreachable code after return', () => {
            const ast = [
                'function',
                ['ident', 'test'],
                [],
                ['block', [
                    ['stmt', ['return', ['number', 5]]],
                    ['stmt', ['return', ['number', 10]]]  // unreachable
                ]]
            ];
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.deadCodeElimination(ast);
            
            const expectedBody = ['block', [
                ['stmt', ['return', ['number', 5]]]
            ]];
            assert.deepStrictEqual(optimized[3], expectedBody);
        });

        it('should eliminate constant false if branches', () => {
            const ast = [
                'if',
                ['number', 0],  // constant false
                ['block', [['stmt', ['return', ['number', 1]]]]],
                ['block', [['stmt', ['return', ['number', 2]]]]]
            ];
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.deadCodeElimination(ast);
            
            // Should keep only the else branch
            const expected = ['block', [['stmt', ['return', ['number', 2]]]]];
            assert.deepStrictEqual(optimized, expected);
        });

        it('should eliminate constant true if branches', () => {
            const ast = [
                'if',
                ['number', 1],  // constant true
                ['block', [['stmt', ['return', ['number', 1]]]]],
                ['block', [['stmt', ['return', ['number', 2]]]]]
            ];
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.deadCodeElimination(ast);
            
            // Should keep only the then branch
            const expected = ['block', [['stmt', ['return', ['number', 1]]]]];
            assert.deepStrictEqual(optimized, expected);
        });

        it('should eliminate while loops with constant false condition', () => {
            const ast = [
                'while',
                ['number', 0],  // constant false
                ['block', [['stmt', ['return', ['number', 1]]]]]
            ];
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.deadCodeElimination(ast);
            
            // Should become empty block
            assert.deepStrictEqual(optimized, ['block', []]);
        });

        it('should remove unused variables', () => {
            const ast = [
                'function',
                ['ident', 'test'],
                [['ident', 'x']],
                ['block', [
                    ['stmt', ['let', ['ident', 'unused'], ['number', 42]]],
                    ['stmt', ['let', ['ident', 'used'], ['number', 5]]],
                    ['stmt', ['return', ['ident', 'used']]]
                ]]
            ];
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.deadCodeElimination(ast);
            
            // Should only have 'used' variable
            const statements = optimized[3][1];
            const letStatements = statements.filter(s => 
                s[0] === 'stmt' && s[1][0] === 'let'
            );
            assert.strictEqual(letStatements.length, 1);
            assert.strictEqual(letStatements[0][1][1][1], 'used');
        });
    });

    describe('Integration - Full Optimization', () => {
        it('should apply both constant folding and dead code elimination', () => {
            const ast = [
                'program',
                [
                    'function',
                    ['ident', 'test'],
                    [],
                    ['block', [
                        ['stmt', ['let', ['ident', 'a'], ['+', ['number', 2], ['number', 3]]]],
                        ['if',
                            ['==', ['number', 1], ['number', 1]],
                            ['block', [['stmt', ['return', ['ident', 'a']]]]],
                            ['block', [['stmt', ['return', ['number', 0]]]]]
                        ],
                        ['stmt', ['return', ['number', 999]]]  // unreachable
                    ]]
                ]
            ];
            
            const optimizer = new Optimizer(ast);
            const optimized = optimizer.optimize();
            
            // Should fold 2+3 to 5, eliminate if (keeping then branch), remove unreachable code
            const functionBody = optimized[1][3][1];
            
            // First statement should have constant 5
            assert.deepStrictEqual(functionBody[0][1][2], ['number', 5]);
            
            // Should only have 2 statements (let and return), no if
            assert.strictEqual(functionBody.length, 2);
            
            // Last statement should be the return from then branch
            assert.deepStrictEqual(functionBody[1][1][0], 'return');
        });
    });
});
