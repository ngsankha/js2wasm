import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';

import { Lexer } from '../src/lexer.mjs';
import { Parser } from '../src/parser.mjs';

describe('Parser', () => {
    it('should parse a simple expression', () => {
        const input = 'let x = 10 + 5;';
        const lexer = new Lexer(input);
        const parser = new Parser(lexer);

        const expected = [
            'program',
            [
                'stmt',
                [
                    'let',
                    ['ident', 'x'],
                    [
                        '+',
                        ['number', 10],
                        ['number', 5],
                    ],
                ],
            ],
        ];

        assert.deepEqual(expected, parser.parseProgram());
    });

    it('should parse the factorial program', () => {
        const input = fs.readFileSync('./examples/factorial.js', 'utf-8');

        const lexer = new Lexer(input);
        const parser = new Parser(lexer);

        const expected = [
            'program',
            [
                'function',
                ['ident', 'fact'],
                [['ident', 'n']],
                [
                    'block',
                    [
                        [
                            'stmt',
                            [
                                'let',
                                ['ident', 'result'],
                                ['number', 1],
                            ],
                        ],
                        [
                            'while',
                            [
                                '>',
                                ['ident', 'n'],
                                ['number', 0],
                            ],
                            [
                                'block',
                                [
                                    [
                                        'stmt',
                                        [
                                            'assign',
                                            ['ident', 'result'],
                                            ['*', ['ident', 'result'], ['ident', 'n']],
                                        ],
                                    ],
                                    [
                                        'stmt',
                                        [
                                            'assign',
                                            ['ident', 'n'],
                                            ['-', ['ident', 'n'], ['number', 1]],
                                        ],
                                    ],
                                ],
                            ],
                        ],
                        [
                            'stmt',
                            [
                                'return',
                                ['ident', 'result'],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'stmt',
                [
                    'call',
                    ['ident', 'fact'],
                    [['number', 5]],
                ],
            ],
        ];

        assert.deepEqual(expected, parser.parseProgram());
    });

    it('should parse the gcd program', () => {
        const input = fs.readFileSync('./examples/gcd.js', 'utf-8');

        const lexer = new Lexer(input);
        const parser = new Parser(lexer);

        const expected = [
            'program',
            [
                'function',
                ['ident', 'gcd'],
                [['ident', 'a'], ['ident', 'b']],
                [
                    'block',
                    [
                        [
                            'while',
                            [
                                '!=',
                                ['ident', 'b'],
                                ['number', 0],
                            ],
                            [
                                'block',
                                [
                                    [
                                        'stmt',
                                        [
                                            'let',
                                            ['ident', 't'],
                                            ['ident', 'b'],
                                        ],
                                    ],
                                    [
                                        'stmt',
                                        [
                                            'assign',
                                            ['ident', 'b'],
                                            ['%', ['ident', 'a'], ['ident', 'b']],
                                        ],
                                    ],
                                    [
                                        'stmt',
                                        [
                                            'assign',
                                            ['ident', 'a'],
                                            ['ident', 't'],
                                        ],
                                    ],
                                ],
                            ],
                        ],
                        [
                            'stmt',
                            [
                                'return',
                                ['ident', 'a'],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'stmt',
                [
                    'call',
                    ['ident', 'gcd'],
                    [['number', 48], ['number', 18]],
                ],
            ],
        ];

        assert.deepEqual(expected, parser.parseProgram());
    });

    it('should parse the ackermann program', () => {
        const input = fs.readFileSync('./examples/ackermann.js', 'utf-8');

        const lexer = new Lexer(input);
        const parser = new Parser(lexer);

        const expected = [
            'program',
            [
                'function',
                ['ident', 'ack'],
                [['ident', 'm'], ['ident', 'n']],
                [
                    'block',
                    [
                        [
                            'if',
                            [
                                '==',
                                ['ident', 'm'],
                                ['number', 0],
                            ],
                            [
                                'stmt',
                                [
                                    'return',
                                    [
                                        '+',
                                        ['ident', 'n'],
                                        ['number', 1],
                                    ],
                                ],
                            ],
                        ],
                        [
                            'if',
                            [
                                '==',
                                ['ident', 'n'],
                                ['number', 0],
                            ],
                            [
                                'stmt',
                                [
                                    'return',
                                    [
                                        'call',
                                        ['ident', 'ack'],
                                        [
                                            [
                                                '-',
                                                ['ident', 'm'],
                                                ['number', 1],
                                            ],
                                            ['number', 1],
                                        ],
                                    ],
                                ],
                            ],
                        ],
                        [
                            'stmt',
                            [
                                'return',
                                [
                                    'call',
                                    ['ident', 'ack'],
                                    [
                                        [
                                            '-',
                                            ['ident', 'm'],
                                            ['number', 1],
                                        ],
                                        [
                                            'call',
                                            ['ident', 'ack'],
                                            [
                                                ['ident', 'm'],
                                                [
                                                    '-',
                                                    ['ident', 'n'],
                                                    ['number', 1],
                                                ],
                                            ],
                                        ],
                                    ],
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            [
                'stmt',
                [
                    'call',
                    ['ident', 'ack'],
                    [['number', 3], ['number', 4]],
                ],
            ],
        ];

        assert.deepEqual(expected, parser.parseProgram());
    });
});
