export class Codegen {
    constructor(ast) {
        this.ast = ast;
        this.functions = [];
        this.startStatements = [];
        this.output = [];
    }

    generate() {
        const program = this.ast;
        if (program[0] !== 'program') throw new Error("Invalid AST");
        
        const statements = program.slice(1);
        
        for (const stmt of statements) {
            if (stmt[0] === 'function') {
                this.functions.push(stmt);
            } else {
                this.startStatements.push(stmt);
            }
        }

        let wat = '\n(module';

        for (const func of this.functions) {
            wat += this.generateFunction(func);
        }

        wat += this.generateStart();

        // Exports
        wat += '\n';
        for (const func of this.functions) {
            const name = func[1][1];
            wat += `\n  (export "${name}" (func $${name}))`;
        }
        
        wat += '\n)\n';
        return wat;
    }

    generateFunction(node) {
        const name = node[1][1];
        const params = node[2].map(p => p[1]);
        const body = node[3]; // ['block', statements]

        let wat = `\n  (func $${name}`;
        params.forEach(p => {
            wat += ` (param $${p} i32)`;
        });
        wat += ` (result i32)`;

        const locals = this.collectLocals(body, params);
        locals.forEach(l => {
            wat += `\n    (local $${l} i32)`;
        });

        // Body statements
        // body is ['block', [stmts...]]
        const stmts = body[1];
        
        // Check if we need to transform to if-else chain
        // Only transform if we have multiple if statements or if + other statements
        const hasMultipleIfs = stmts.filter(s => s[0] === 'if').length > 1;
        const firstIsIf = stmts.length > 0 && stmts[0][0] === 'if';
        
        if (hasMultipleIfs || (firstIsIf && stmts.length > 1)) {
            // Transform statements to handle if-else chains
            const transformedStmt = this.transformStatementsToIfElseChain(stmts);
            wat += '\n' + this.emit(transformedStmt);
        } else {
            // Regular emission
            for (const stmt of stmts) {
                wat += '\n' + this.emit(stmt);
            }
        }

        wat += `\n  )`;
        return wat;
    }

    generateStart() {
        let wat = `\n\n  (func $_start (export "_start") (result i32)`;
        
        // Locals for start?
        const locals = this.collectLocals(['block', this.startStatements], []);
        locals.forEach(l => {
            wat += `\n    (local $${l} i32)`;
        });

        for (const stmt of this.startStatements) {
            wat += '\n' + this.emit(stmt);
        }

        wat += `\n  )`;
        return wat;
    }

    transformStatementsToIfElseChain(stmts) {
        if (stmts.length === 0) return null;
        if (stmts.length === 1) return stmts[0];
        
        // Check if first statement is an if without else
        const firstStmt = stmts[0];
        if (firstStmt[0] === 'if' && firstStmt.length === 3) {
            // If statement without else - make the rest of statements the else clause
            const rest = this.transformStatementsToIfElseChain(stmts.slice(1));
            return ['if', firstStmt[1], firstStmt[2], rest];
        }
        
        // Otherwise, return first statement (this shouldn't happen in well-formed code)
        return firstStmt;
    }

    collectLocals(node, existingParams) {
        const locals = new Set();
        
        const traverse = (n) => {
            if (!Array.isArray(n)) return;
            if (n[0] === 'stmt' && n[1][0] === 'let') {
                const varName = n[1][1][1];
                if (!existingParams.includes(varName)) {
                    locals.add(varName);
                }
            }
            n.forEach(child => {
                if (Array.isArray(child)) traverse(child);
            });
        };

        traverse(node);
        return Array.from(locals);
    }

    emit(node) {
        if (!Array.isArray(node)) return '';
        const type = node[0];

        switch (type) {
            case 'block':
                // Blocks inside expressions (like if/while bodies)
                return node[1].map(s => this.emit(s)).join('\n');
            
            case 'stmt':
                return this.emit(node[1]);
            
            case 'let':
                return `(local.set $${node[1][1]} ${this.emitExpression(node[2])})`;
            
            case 'assign':
                return `(local.set $${node[1][1]} ${this.emitExpression(node[2])})`;
            
            case 'return':
                return `${this.emitExpression(node[1])}`;
            
            case 'while':
                // ['while', cond, body]
                const cond = node[1];
                const inverted = this.invertCondition(cond);
                const body = node[2]; // ['block', stmts]
                
                let loop = `(block $break\n`;
                loop += `(loop $continue\n`;
                loop += `(br_if $break ${this.emitExpression(inverted)})\n`;
                
                // Body
                if (body[0] === 'block') {
                    loop += body[1].map(s => this.emit(s)).join('\n') + '\n';
                } else {
                    loop += this.emit(body) + '\n';
                }
                
                loop += `(br $continue)\n`;
                loop += `)\n`;
                loop += `)`;
                return loop;

            case 'if':
                // ['if', condition, consequence] or ['if', condition, consequence, alternative]
                return this.emitIfStatement(node);

            case 'call':
                 // Call as a statement
                 return `${this.emitExpression(node)}`;

            default:
                // Fallback for expressions used as statements (e.g. return value)
                return `${this.emitExpression(node)}`;
        }
    }

    emitIfStatement(node) {
        const condition = node[1];
        const consequence = node[2];
        const alternative = node.length > 3 ? node[3] : null;

        // Check if the if statement returns a value (has return in consequence)
        const hasReturn = this.hasReturn(consequence);

        if (hasReturn) {
            // Emit as an if expression with result
            let result = `(if (result i32)\n`;
            result += `${this.emitExpression(condition)}\n`;
            result += `(then\n`;
            
            // Extract the return value from the consequence
            const returnValue = this.extractReturnValue(consequence);
            result += this.emitExpression(returnValue) + '\n';
            result += `)\n`;
            
            if (alternative) {
                result += `(else\n`;
                // Check if alternative is another if statement
                if (Array.isArray(alternative) && alternative[0] === 'if') {
                    // Nested if - emit it indented
                    result += this.emitIfStatement(alternative) + '\n';
                } else {
                    const altReturnValue = this.extractReturnValue(alternative);
                    result += this.emitExpression(altReturnValue) + '\n';
                }
                result += `)\n`;
            }
            
            result += `)`;
            return result;
        } else {
            // Emit as a regular if statement (without result)
            let result = `(if\n`;
            result += `${this.emitExpression(condition)}\n`;
            result += `(then\n`;
            
            if (consequence[0] === 'block') {
                result += consequence[1].map(s => this.emit(s)).join('\n') + '\n';
            } else {
                result += this.emit(consequence) + '\n';
            }
            
            result += `)\n`;
            
            if (alternative) {
                result += `(else\n`;
                if (Array.isArray(alternative) && alternative[0] === 'if') {
                    result += this.emitIfStatement(alternative) + '\n';
                } else if (alternative[0] === 'block') {
                    result += alternative[1].map(s => this.emit(s)).join('\n') + '\n';
                } else {
                    result += this.emit(alternative) + '\n';
                }
                result += `)\n`;
            }
            
            result += `)`;
            return result;
        }
    }

    hasReturn(node) {
        if (!Array.isArray(node)) return false;
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') return true;
        if (node[0] === 'return') return true;
        // Check if it's a block containing a return statement
        if (node[0] === 'block' && Array.isArray(node[1])) {
            return node[1].some(stmt => this.hasReturn(stmt));
        }
        return false;
    }

    extractReturnValue(node) {
        if (!Array.isArray(node)) return node;
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') {
            return node[1][1];
        }
        if (node[0] === 'return') {
            return node[1];
        }
        // Extract from block
        if (node[0] === 'block' && Array.isArray(node[1])) {
            for (const stmt of node[1]) {
                if (this.hasReturn(stmt)) {
                    return this.extractReturnValue(stmt);
                }
            }
        }
        return node;
    }

    emitExpression(node) {
        if (!Array.isArray(node)) return '';
        const type = node[0];

        switch (type) {
            case 'ident':
                return `(local.get $${node[1]})`;
            case 'number':
                return `(i32.const ${node[1]})`;
            case 'call':
                const args = node[2].map(a => this.emitExpression(a)).join(' ');
                return `(call $${node[1][1]} ${args})`;
            
            // Binary ops
            case '+': return `(i32.add ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '-': return `(i32.sub ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '*': return `(i32.mul ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '/': return `(i32.div_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '%': return `(i32.rem_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            
            // Comparisons
            case '==': return `(i32.eq ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '!=': return `(i32.ne ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '<': return `(i32.lt_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '>': return `(i32.gt_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '<=': return `(i32.le_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '>=': return `(i32.ge_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            
            case 'prefix':
                if (node[1] === '!') {
                    return `(i32.eqz ${this.emitExpression(node[2])})`;
                }
                if (node[1] === '-') {
                    // Unary minus: 0 - expr
                    return `(i32.sub (i32.const 0) ${this.emitExpression(node[2])})`;
                }
                return '';

            case 'if':
                // Handle if as an expression (should produce a value)
                const ifCond = node[1];
                const ifCons = node[2];
                const ifAlt = node.length > 3 ? node[3] : null;
                
                let ifExpr = `(if (result i32)\n`;
                ifExpr += `      ${this.emitExpression(ifCond)}\n`;
                ifExpr += `      (then\n`;
                
                const consValue = this.extractReturnValue(ifCons);
                ifExpr += `        ${this.emitExpression(consValue)}\n`;
                ifExpr += `      )\n`;
                
                if (ifAlt) {
                    ifExpr += `      (else\n`;
                    if (Array.isArray(ifAlt) && ifAlt[0] === 'if') {
                        // Nested if expression
                        const nestedIf = this.emitExpression(ifAlt);
                        ifExpr += `        ${nestedIf}\n`;
                    } else {
                        const altValue = this.extractReturnValue(ifAlt);
                        ifExpr += `        ${this.emitExpression(altValue)}\n`;
                    }
                    ifExpr += `      )\n`;
                }
                
                ifExpr += `    )`;
                return ifExpr;

            default:
                throw new Error(`Unknown expression type: ${type}`);
        }
    }

    emitExpressionIndented(node, indentLevel) {
        if (!Array.isArray(node)) return '';
        const indent = ' '.repeat(indentLevel);
        const type = node[0];

        switch (type) {
            case 'call':
                // For calls, check if we should use multi-line format
                // Use multi-line if: any argument is a call, OR there are 2+ args and any is non-trivial
                const hasCallArgs = node[2].some(arg => 
                    Array.isArray(arg) && arg[0] === 'call'
                );
                
                const hasMultipleArgs = node[2].length >= 2;
                const hasComplexArgs = node[2].some(arg => 
                    Array.isArray(arg) && (arg[0] === 'call' || arg[0] === '+' || arg[0] === '-' || arg[0] === '*' || arg[0] === '/')
                );
                
                if (hasCallArgs || (hasMultipleArgs && hasComplexArgs)) {
                    // Multi-line format
                    let result = `${indent}(call $${node[1][1]}`;
                    for (const arg of node[2]) {
                        result += '\n' + this.emitExpressionIndented(arg, indentLevel + 2);
                    }
                    result += '\n' + indent + ')';
                    return result;
                } else {
                    // Single-line format
                    const args = node[2].map(a => this.emitExpression(a)).join(' ');
                    return `${indent}(call $${node[1][1]} ${args})`;
                }
            
            default:
                // For other expressions, use the regular emit with indent prefix
                return `${indent}${this.emitExpression(node)}`;
        }
    }

    invertCondition(node) {
        const map = {
            '>': '<=',
            '<': '>=',
            '>=': '<',
            '<=': '>',
            '==': '!=',
            '!=': '=='
        };
        if (Array.isArray(node) && map[node[0]]) {
            return [map[node[0]], node[1], node[2]];
        }
        return ['prefix', '!', node];
    }
}
