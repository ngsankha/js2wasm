import { TOKEN_TYPES } from './lexer.mjs';

const PRECEDENCES = {
    LOWEST: 1,
    ASSIGN: 2,       // =
    EQUALITY: 3,     // ==, !=
    COMPARE: 4,      // <, >, <=, >=
    SUM: 5,          // +, -
    PRODUCT: 6,      // *, /
    PREFIX: 7,       // -X, !X
    CALL: 8,         // myFunction(X)
};

const precedences = {
    [TOKEN_TYPES.ASSIGN]: PRECEDENCES.ASSIGN,
    [TOKEN_TYPES.EQ]: PRECEDENCES.EQUALITY,
    [TOKEN_TYPES.NEQ]: PRECEDENCES.EQUALITY,
    [TOKEN_TYPES.LT]: PRECEDENCES.COMPARE,
    [TOKEN_TYPES.GT]: PRECEDENCES.COMPARE,
    [TOKEN_TYPES.LTE]: PRECEDENCES.COMPARE,
    [TOKEN_TYPES.GTE]: PRECEDENCES.COMPARE,
    [TOKEN_TYPES.PLUS]: PRECEDENCES.SUM,
    [TOKEN_TYPES.MINUS]: PRECEDENCES.SUM,
    [TOKEN_TYPES.MULT]: PRECEDENCES.PRODUCT,
    [TOKEN_TYPES.DIV]: PRECEDENCES.PRODUCT,
    [TOKEN_TYPES.MOD]: PRECEDENCES.PRODUCT,
    [TOKEN_TYPES.LPAREN]: PRECEDENCES.CALL,
};

class Parser {
    constructor(lexer) {
        this.lexer = lexer;
        this.currentToken = null;
        this.peekToken = null;

        this.nextToken();
        this.nextToken();

        // Register Parsing Functions
        this.prefixParseFns = {}; 
        this.infixParseFns = {};  

        this.registerPrefix(TOKEN_TYPES.IDENTIFIER, this.parseIdentifier);
        this.registerPrefix(TOKEN_TYPES.NUMBER, this.parseNumberLiteral);
        this.registerPrefix(TOKEN_TYPES.MINUS, this.parsePrefixExpression); // Unary Minus
        this.registerPrefix(TOKEN_TYPES.NOT, this.parsePrefixExpression);
        this.registerPrefix(TOKEN_TYPES.LPAREN, this.parseGroupedExpression); // Parenthesized expressions

        this.registerInfix(TOKEN_TYPES.PLUS, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.MINUS, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.MULT, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.DIV, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.MOD, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.EQ, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.NEQ, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.LT, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.GT, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.LTE, this.parseInfixExpression);
        this.registerInfix(TOKEN_TYPES.GTE, this.parseInfixExpression);

        this.registerInfix(TOKEN_TYPES.ASSIGN, this.parseInfixExpression); 
        this.registerInfix(TOKEN_TYPES.LPAREN, this.parseCallExpression);
    }

    nextToken() {
        this.currentToken = this.peekToken;
        this.peekToken = this.lexer.nextToken();
    }

    // --- Token Helpers (Same as before) ---
    curTokenIs(type) { return this.currentToken && this.currentToken.type === type; }
    peekTokenIs(type) { return this.peekToken && this.peekToken.type === type; }
    peekError(type) {
        const actual = this.peekToken ? this.peekToken.type : 'null';
        console.error(`ERROR: Expected next token to be ${type}, got ${actual} instead.`);
    }
    expectPeek(type) {
        if (this.peekTokenIs(type)) {
            this.nextToken();
            return true;
        } else {
            this.peekError(type);
            return false;
        }
    }
    
    // --- Precedence Helpers (Same as before) ---
    peekPrecedence() {
        if (!this.peekToken) {
            return PRECEDENCES.LOWEST;
        }
        return precedences[this.peekToken.type] || PRECEDENCES.LOWEST;
    }
    curPrecedence() {
        if (!this.currentToken) {
            return PRECEDENCES.LOWEST;
        }
        return precedences[this.currentToken.type] || PRECEDENCES.LOWEST;
    }

    // --- Function Registration (Same as before) ---
    registerPrefix(tokenType, fn) {
        this.prefixParseFns[tokenType] = fn.bind(this);
    }
    registerInfix(tokenType, fn) {
        this.infixParseFns[tokenType] = fn.bind(this);
    }

    // --- Main Parsing Loop ---
    parseProgram() {
        const statements = [];

        while (!this.curTokenIs(TOKEN_TYPES.EOF)) {
            const statement = this.parseStatement();
            if (statement) {
                statements.push(statement);
            }
            this.nextToken();
        }

        // Return the whole program as an S-expression: ['program', ...statements]
        return ['program', ...statements];
    }

    parseStatement() {
        if (this.curTokenIs(TOKEN_TYPES.LET)) {
            return this.parseLetStatement();
        }
        if (this.curTokenIs(TOKEN_TYPES.CONST)) {
            return this.parseConstStatement();
        }
        if (this.curTokenIs(TOKEN_TYPES.RETURN)) {
            return this.parseReturnStatement();
        }
        if (this.curTokenIs(TOKEN_TYPES.FUNCTION)) {
            return this.parseFunctionStatement();
        }
        if (this.curTokenIs(TOKEN_TYPES.WHILE)) {
            return this.parseWhileStatement();
        }
        if (this.curTokenIs(TOKEN_TYPES.IF)) {
            return this.parseIfStatement();
        }
        // We'll treat all expressions followed by a semicolon as expression statements
        return this.parseExpressionStatement();
    }

    parseLetStatement() {
        if (!this.expectPeek(TOKEN_TYPES.IDENTIFIER)) {
            return null;
        }

        const identifier = ['ident', this.currentToken.literal];

        if (!this.expectPeek(TOKEN_TYPES.ASSIGN)) {
            return null;
        }

        this.nextToken();

        const value = this.parseExpression(PRECEDENCES.LOWEST);

        if (this.peekTokenIs(TOKEN_TYPES.SEMICOLON)) {
            this.nextToken();
        }

        return ['stmt', ['let', identifier, value]];
    }

    parseConstStatement() {
        if (!this.expectPeek(TOKEN_TYPES.IDENTIFIER)) {
            return null;
        }

        const identifier = ['ident', this.currentToken.literal];

        if (!this.expectPeek(TOKEN_TYPES.ASSIGN)) {
            return null;
        }

        this.nextToken();

        const value = this.parseExpression(PRECEDENCES.LOWEST);

        if (this.peekTokenIs(TOKEN_TYPES.SEMICOLON)) {
            this.nextToken();
        }

        return ['stmt', ['const', identifier, value]];
    }

    parseExpressionStatement() {
        // Return ['stmt', expression]
        const expression = this.parseExpression(PRECEDENCES.LOWEST);
        
        // Consume the semicolon if present
        if (this.peekTokenIs(TOKEN_TYPES.SEMICOLON)) {
            this.nextToken();
        }

        return ['stmt', expression];
    }

    parseReturnStatement() {
        this.nextToken();

        const returnValue = this.parseExpression(PRECEDENCES.LOWEST);

        if (this.peekTokenIs(TOKEN_TYPES.SEMICOLON)) {
            this.nextToken();
        }

        return ['stmt', ['return', returnValue]];
    }

    parseFunctionStatement() {
        if (!this.expectPeek(TOKEN_TYPES.IDENTIFIER)) {
            return null;
        }

        const name = ['ident', this.currentToken.literal];

        if (!this.expectPeek(TOKEN_TYPES.LPAREN)) {
            return null;
        }

        const parameters = this.parseFunctionParameters();

        if (!this.expectPeek(TOKEN_TYPES.LBRACE)) {
            return null;
        }

        const body = this.parseBlock();

        return ['function', name, parameters, body];
    }

    parseWhileStatement() {
        if (!this.expectPeek(TOKEN_TYPES.LPAREN)) {
            return null;
        }

        this.nextToken();

        const condition = this.parseExpression(PRECEDENCES.LOWEST);

        if (!this.expectPeek(TOKEN_TYPES.RPAREN)) {
            return null;
        }

        if (!this.expectPeek(TOKEN_TYPES.LBRACE)) {
            return null;
        }

        const body = this.parseBlock();

        return ['while', condition, body];
    }

    parseBlock() {
        const statements = [];

        this.nextToken();

        while (!this.curTokenIs(TOKEN_TYPES.RBRACE) && !this.curTokenIs(TOKEN_TYPES.EOF)) {
            const stmt = this.parseStatement();
            if (stmt) {
                statements.push(stmt);
            }
            this.nextToken();
        }

        return ['block', statements];
    }

    parseFunctionParameters() {
        const identifiers = [];

        if (this.peekTokenIs(TOKEN_TYPES.RPAREN)) {
            this.nextToken();
            return identifiers;
        }

        this.nextToken();
        identifiers.push(['ident', this.currentToken.literal]);

        while (this.peekTokenIs(TOKEN_TYPES.COMMA)) {
            this.nextToken();
            this.nextToken();
            identifiers.push(['ident', this.currentToken.literal]);
        }

        if (!this.expectPeek(TOKEN_TYPES.RPAREN)) {
            return null;
        }

        return identifiers;
    }

    // --- Expression Parsing (The Core Logic - Unchanged logic, changed return value) ---
    parseExpression(precedence) {
        // 1. Prefix (Unary) Parsing
        const prefixFn = this.prefixParseFns[this.currentToken.type];
        if (!prefixFn) {
            console.error(`No prefix parsing function for ${this.currentToken.type}`);
            return null;
        }
        
        let leftExpression = prefixFn(); 

        // 2. Infix Parsing (Loop for precedence)
        while (this.peekToken && !this.peekTokenIs(TOKEN_TYPES.SEMICOLON) && precedence < this.peekPrecedence()) {
            const infixFn = this.infixParseFns[this.peekToken.type];
            if (!infixFn) {
                return leftExpression;
            }
            
            this.nextToken(); // Advance to the operator token

            leftExpression = infixFn(leftExpression); 
        }

        return leftExpression;
    }

    // --- S-Expression Parsing Functions ---
    parseIdentifier() {
        return ['ident', this.currentToken.literal];
    }

    parseNumberLiteral() {
        const value = parseFloat(this.currentToken.literal);
        if (isNaN(value)) {
             console.error(`Could not parse ${this.currentToken.literal} as number.`);
             return null;
        }
        // Returns ['number', value]
        return ['number', value];
    }

    parsePrefixExpression() {
        const operator = this.currentToken.literal;
        this.nextToken(); 
        const right = this.parseExpression(PRECEDENCES.PREFIX); 
        // Returns ['prefix', operator, right_expression]
        return ['prefix', operator, right];
    }
    
    parseGroupedExpression() {
        this.nextToken(); // Consume the '('
        const exp = this.parseExpression(PRECEDENCES.LOWEST);
        
        if (!this.expectPeek(TOKEN_TYPES.RPAREN)) {
            return null; // Handle error: missing ')'
        }
        return exp; // The grouped expression itself
    }

    parseInfixExpression(left) {
        const operator = this.currentToken.literal;
        const operatorType = this.currentToken.type;
        const precedence = this.curPrecedence();

        this.nextToken(); // Move past the operator
        
        const right = this.parseExpression(precedence); 
        
        if (operatorType === TOKEN_TYPES.ASSIGN) {
            return ['assign', left, right];
        }

        return [operator, left, right];
    }

    parseCallExpression(func) {
        const args = this.parseExpressionList(TOKEN_TYPES.RPAREN);
        return ['call', func, args];
    }

    parseExpressionList(endToken) {
        const list = [];

        if (this.peekTokenIs(endToken)) {
            this.nextToken();
            return list;
        }

        this.nextToken();
        list.push(this.parseExpression(PRECEDENCES.LOWEST));

        while (this.peekTokenIs(TOKEN_TYPES.COMMA)) {
            this.nextToken();
            this.nextToken();
            list.push(this.parseExpression(PRECEDENCES.LOWEST));
        }

        if (!this.expectPeek(endToken)) {
            return list;
        }

        return list;
    }

    parseIfStatement() {
        if (!this.expectPeek(TOKEN_TYPES.LPAREN)) {
            return null;
        }

        this.nextToken();
        const condition = this.parseExpression(PRECEDENCES.LOWEST);

        if (!this.expectPeek(TOKEN_TYPES.RPAREN)) {
            return null;
        }

        if (this.peekTokenIs(TOKEN_TYPES.LBRACE)) {
            if (!this.expectPeek(TOKEN_TYPES.LBRACE)) {
                return null;
            }
            const consequence = this.parseBlock();
            let alternative = null;

            if (this.peekTokenIs(TOKEN_TYPES.ELSE)) {
                this.nextToken(); // current token is ELSE
                if (this.peekTokenIs(TOKEN_TYPES.IF)) {
                    this.nextToken(); // advance to IF
                    alternative = this.parseIfStatement();
                } else if (this.peekTokenIs(TOKEN_TYPES.LBRACE)) {
                    this.expectPeek(TOKEN_TYPES.LBRACE);
                    alternative = this.parseBlock();
                } else {
                    this.nextToken();
                    alternative = this.parseStatement();
                }
            }

            const result = ['if', condition, consequence];
            if (alternative !== null) {
                result.push(alternative);
            }
            return result;
        }

        this.nextToken();
        const consequence = this.parseStatement();

        let alternative = null;
        if (this.peekTokenIs(TOKEN_TYPES.ELSE)) {
            this.nextToken(); // current ELSE
            if (this.peekTokenIs(TOKEN_TYPES.IF)) {
                this.nextToken(); // advance to IF
                alternative = this.parseIfStatement();
            } else {
                this.nextToken();
                alternative = this.parseStatement();
            }
        }

        const result = ['if', condition, consequence];
        if (alternative !== null) {
            result.push(alternative);
        }
        return result;
    }
}

export { Parser };
