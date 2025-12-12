const TOKEN_TYPES = {
    EOF: 'EOF',
    IDENTIFIER: 'IDENTIFIER',
    NUMBER: 'NUMBER',
    PLUS: 'PLUS',
    MINUS: 'MINUS',
    MULT: 'MULT',
    DIV: 'DIV',
    MOD: 'MOD',
    EQ: 'EQ',
    NEQ: 'NEQ',
    LT: 'LT',
    GT: 'GT',
    LTE: 'LTE',
    GTE: 'GTE',
    NOT: 'NOT',
    ASSIGN: 'ASSIGN',
    SEMICOLON: 'SEMICOLON',
    COMMA: 'COMMA',
    LPAREN: 'LPAREN',
    RPAREN: 'RPAREN',
    LBRACE: 'LBRACE',
    RBRACE: 'RBRACE',
    LET: 'LET',
    CONST: 'CONST',
    FUNCTION: 'FUNCTION',
    IF: 'IF',
    ELSE: 'ELSE',
    RETURN: 'RETURN',
    WHILE: 'WHILE',
};

// 2. Token Class/Structure
class Token {
    constructor(type, literal) {
        this.type = type;
        this.literal = literal;
    }
}

// 3. Lexer Class
class Lexer {
    constructor(input) {
        this.input = input;
        this.position = 0; // Current position in input
        this.readPosition = 0; // Next character position
        this.ch = ''; // Current character
        this.readChar(); // Initialize
    }

    readChar() {
        if (this.readPosition >= this.input.length) {
            this.ch = null; // EOF
        } else {
            this.ch = this.input[this.readPosition];
        }
        this.position = this.readPosition;
        this.readPosition += 1;
    }

    peekChar() {
        if (this.readPosition >= this.input.length) {
            return null;
        }
        return this.input[this.readPosition];
    }

    isDigit(char) {
        return /[0-9]/.test(char);
    }

    isLetter(char) {
        // Simple check for letters and _ and $ for JS identifiers
        return /[_a-zA-Z$]/.test(char); 
    }

    skipWhitespace() {
        while (this.ch === ' ' || this.ch === '\t' || this.ch === '\n' || this.ch === '\r') {
            this.readChar();
        }
    }

    skipLineComment() {
        while (this.ch !== '\n' && this.ch !== '\r' && this.ch !== null) {
            this.readChar();
        }
    }

    readNumber() {
        const startPos = this.position;
        while (this.isDigit(this.ch)) {
            this.readChar();
        }
        // Basic handling for floating point
        if (this.ch === '.' && this.isDigit(this.peekChar())) {
            this.readChar();
            while (this.isDigit(this.ch)) {
                this.readChar();
            }
        }
        return this.input.slice(startPos, this.position);
    }

    readIdentifier() {
        const startPos = this.position;
        // Identifiers start with a letter, _, or $
        while (this.isLetter(this.ch) || this.isDigit(this.ch)) {
            this.readChar();
        }
        return this.input.slice(startPos, this.position);
    }

    // Main scanning function
    nextToken() {
        let token = null;

        this.skipWhitespace();

        while (this.ch === '/' && this.peekChar() === '/') {
            this.skipLineComment();
            this.skipWhitespace();
        }

        switch (this.ch) {
            case '+':
                token = new Token(TOKEN_TYPES.PLUS, this.ch);
                break;
            case '-':
                token = new Token(TOKEN_TYPES.MINUS, this.ch);
                break;
            case '*':
                token = new Token(TOKEN_TYPES.MULT, this.ch);
                break;
            case '/':
                if (this.peekChar() === '/') {
                    this.skipLineComment();
                    return this.nextToken();
                } else {
                    token = new Token(TOKEN_TYPES.DIV, this.ch);
                    break;
                }
            case '%':
                token = new Token(TOKEN_TYPES.MOD, this.ch);
                break;
            case '!':
                if (this.peekChar() === '=') {
                    this.readChar();
                    token = new Token(TOKEN_TYPES.NEQ, '!=');
                } else {
                    token = new Token(TOKEN_TYPES.NOT, this.ch);
                }
                break;
            case '=':
                if (this.peekChar() === '=') {
                    this.readChar();
                    token = new Token(TOKEN_TYPES.EQ, '==');
                } else {
                    token = new Token(TOKEN_TYPES.ASSIGN, this.ch);
                }
                break;
            case '<':
                if (this.peekChar() === '=') {
                    this.readChar();
                    token = new Token(TOKEN_TYPES.LTE, '<=');
                } else {
                    token = new Token(TOKEN_TYPES.LT, this.ch);
                }
                break;
            case '>':
                if (this.peekChar() === '=') {
                    this.readChar();
                    token = new Token(TOKEN_TYPES.GTE, '>=');
                } else {
                    token = new Token(TOKEN_TYPES.GT, this.ch);
                }
                break;
            case ';':
                token = new Token(TOKEN_TYPES.SEMICOLON, this.ch);
                break;
            case ',':
                token = new Token(TOKEN_TYPES.COMMA, this.ch);
                break;
            case '(':
                token = new Token(TOKEN_TYPES.LPAREN, this.ch);
                break;
            case ')':
                token = new Token(TOKEN_TYPES.RPAREN, this.ch);
                break;
            case '{':
                token = new Token(TOKEN_TYPES.LBRACE, this.ch);
                break;
            case '}':
                token = new Token(TOKEN_TYPES.RBRACE, this.ch);
                break;
            case null:
                token = new Token(TOKEN_TYPES.EOF, '');
                break;
            default:
                if (this.isLetter(this.ch)) {
                    const literal = this.readIdentifier();
                    // Check for keywords like 'if', 'var', 'function', etc.
                    if (literal === 'if') {
                        return new Token(TOKEN_TYPES.IF, literal);
                    } else if (literal === 'else') {
                        return new Token(TOKEN_TYPES.ELSE, literal);
                    } else if (literal === 'const') {
                        return new Token(TOKEN_TYPES.CONST, literal);
                    } else if (literal === 'let') {
                        return new Token(TOKEN_TYPES.LET, literal);
                    } else if (literal === 'function') {
                        return new Token(TOKEN_TYPES.FUNCTION, literal);
                    } else if (literal === 'return') {
                        return new Token(TOKEN_TYPES.RETURN, literal);
                    } else if (literal === 'while') {
                        return new Token(TOKEN_TYPES.WHILE, literal);
                    } else {
                        return new Token(TOKEN_TYPES.IDENTIFIER, literal);
                    }
                } else if (this.isDigit(this.ch)) {
                    const literal = this.readNumber();
                    return new Token(TOKEN_TYPES.NUMBER, literal);
                } else {
                    // Handle illegal or unrecognized characters
                    token = new Token('ILLEGAL', this.ch);
                }
        }
        
        // Advance to the next character after tokenizing
        if (token.type !== TOKEN_TYPES.EOF && token.type !== TOKEN_TYPES.IDENTIFIER && token.type !== TOKEN_TYPES.NUMBER) {
             this.readChar();
        }
       
        return token;
    }
}

export { Lexer, TOKEN_TYPES, Token };
