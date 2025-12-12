import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Lexer, Token, TOKEN_TYPES } from '../src/lexer.mjs';

describe('Lexer', () => {
    it('should tokenize a simple expression', () => {
        const input = 'let x = 10 + 5;';
        const lexer = new Lexer(input);

        const expectedTokens = [
            new Token(TOKEN_TYPES.LET, 'let'),
            new Token(TOKEN_TYPES.IDENTIFIER, 'x'),
            new Token(TOKEN_TYPES.ASSIGN, '='),
            new Token(TOKEN_TYPES.NUMBER, '10'),
            new Token(TOKEN_TYPES.PLUS, '+'),
            new Token(TOKEN_TYPES.NUMBER, '5'),
            new Token(TOKEN_TYPES.SEMICOLON, ';'),
            new Token(TOKEN_TYPES.EOF, ''),
        ];

        for (const expectedToken of expectedTokens) {
            const token = lexer.nextToken();
            assert.deepEqual(token, expectedToken);
        }
    });
});
