/**
 * AST Optimizer
 * Implements constant folding and dead code elimination
 */

export class Optimizer {
    constructor(ast) {
        this.ast = ast;
    }

    optimize() {
        // Run multiple passes until no more optimizations are possible
        let changed = true;
        let iterations = 0;
        const maxIterations = 10; // Prevent infinite loops
        
        while (changed && iterations < maxIterations) {
            const before = JSON.stringify(this.ast);
            
            // Apply optimization passes
            this.ast = this.constantFolding(this.ast);
            this.ast = this.deadCodeElimination(this.ast);
            
            const after = JSON.stringify(this.ast);
            changed = before !== after;
            iterations++;
        }
        
        return this.ast;
    }

    /**
     * Constant Folding: Evaluate constant expressions at compile time
     */
    constantFolding(node) {
        if (!Array.isArray(node)) return node;
        
        const type = node[0];
        
        // Recursively fold children first
        const folded = node.map(child => 
            Array.isArray(child) ? this.constantFolding(child) : child
        );
        
        // Binary operations
        if (['+', '-', '*', '/', '%'].includes(type)) {
            const left = folded[1];
            const right = folded[2];
            
            if (left[0] === 'number' && right[0] === 'number') {
                const leftVal = left[1];
                const rightVal = right[1];
                let result;
                
                switch (type) {
                    case '+': result = leftVal + rightVal; break;
                    case '-': result = leftVal - rightVal; break;
                    case '*': result = leftVal * rightVal; break;
                    case '/': 
                        if (rightVal === 0) return folded; // Avoid division by zero
                        result = Math.floor(leftVal / rightVal); 
                        break;
                    case '%': 
                        if (rightVal === 0) return folded;
                        result = leftVal % rightVal; 
                        break;
                }
                
                return ['number', result];
            }
            
            // Algebraic simplifications
            if (type === '+') {
                // x + 0 = x
                if (right[0] === 'number' && right[1] === 0) return left;
                // 0 + x = x
                if (left[0] === 'number' && left[1] === 0) return right;
            } else if (type === '-') {
                // x - 0 = x
                if (right[0] === 'number' && right[1] === 0) return left;
                // x - x = 0 (for identifiers)
                if (left[0] === 'ident' && right[0] === 'ident' && left[1] === right[1]) {
                    return ['number', 0];
                }
            } else if (type === '*') {
                // x * 0 = 0
                if (right[0] === 'number' && right[1] === 0) return ['number', 0];
                if (left[0] === 'number' && left[1] === 0) return ['number', 0];
                // x * 1 = x
                if (right[0] === 'number' && right[1] === 1) return left;
                // 1 * x = x
                if (left[0] === 'number' && left[1] === 1) return right;
            } else if (type === '/') {
                // x / 1 = x
                if (right[0] === 'number' && right[1] === 1) return left;
                // 0 / x = 0 (if x != 0)
                if (left[0] === 'number' && left[1] === 0 && 
                    !(right[0] === 'number' && right[1] === 0)) {
                    return ['number', 0];
                }
            }
        }
        
        // Comparison operations
        if (['==', '!=', '<', '>', '<=', '>='].includes(type)) {
            const left = folded[1];
            const right = folded[2];
            
            if (left[0] === 'number' && right[0] === 'number') {
                const leftVal = left[1];
                const rightVal = right[1];
                let result;
                
                switch (type) {
                    case '==': result = leftVal === rightVal; break;
                    case '!=': result = leftVal !== rightVal; break;
                    case '<': result = leftVal < rightVal; break;
                    case '>': result = leftVal > rightVal; break;
                    case '<=': result = leftVal <= rightVal; break;
                    case '>=': result = leftVal >= rightVal; break;
                }
                
                return ['number', result ? 1 : 0];
            }
            
            // Identity comparisons
            if (left[0] === 'ident' && right[0] === 'ident' && left[1] === right[1]) {
                switch (type) {
                    case '==': return ['number', 1];
                    case '!=': return ['number', 0];
                    case '<=': return ['number', 1];
                    case '>=': return ['number', 1];
                    case '<': return ['number', 0];
                    case '>': return ['number', 0];
                }
            }
        }
        
        // Prefix operations
        if (type === 'prefix') {
            const op = folded[1];
            const operand = folded[2];
            
            if (operand[0] === 'number') {
                if (op === '-') {
                    return ['number', -operand[1]];
                } else if (op === '!') {
                    return ['number', operand[1] === 0 ? 1 : 0];
                }
            }
            
            // Double negation elimination: !!x = x (for truthy/falsy context)
            if (op === '!' && operand[0] === 'prefix' && operand[1] === '!') {
                // Convert to boolean: !!x becomes (x != 0)
                return ['!=', operand[2], ['number', 0]];
            }
        }
        
        return folded;
    }

    /**
     * Dead Code Elimination: Remove unreachable code and unused variables
     */
    deadCodeElimination(node) {
        if (!Array.isArray(node)) return node;
        
        const type = node[0];
        
        // Handle program
        if (type === 'program') {
            const statements = node.slice(1);
            const optimizedStatements = statements.map(stmt => this.deadCodeElimination(stmt));
            return ['program', ...optimizedStatements];
        }
        
        // Handle function
        if (type === 'function') {
            const name = node[1];
            const params = node[2];
            const body = node[3];
            
            const optimizedBody = this.deadCodeElimination(body);
            const cleanedBody = this.removeUnusedVariables(optimizedBody, params.map(p => p[1]));
            
            return ['function', name, params, cleanedBody];
        }
        
        // Handle block
        if (type === 'block') {
            const statements = node[1];
            if (!Array.isArray(statements)) return node;
            
            const optimizedStatements = [];
            let reachable = true;
            
            for (const stmt of statements) {
                if (!reachable) {
                    // Skip unreachable code (after return)
                    continue;
                }
                
                const optimizedStmt = this.deadCodeElimination(stmt);
                
                // If the optimized statement is a block, inline its contents
                if (optimizedStmt[0] === 'block' && Array.isArray(optimizedStmt[1])) {
                    for (const s of optimizedStmt[1]) {
                        if (!reachable) break;
                        optimizedStatements.push(s);
                        if (this.isReturn(s)) {
                            reachable = false;
                        }
                    }
                    continue;
                }
                
                optimizedStatements.push(optimizedStmt);
                
                // Mark as unreachable after return
                if (this.isReturn(optimizedStmt)) {
                    reachable = false;
                }
            }
            
            return ['block', optimizedStatements];
        }
        
        // Handle if statement
        if (type === 'if') {
            const condition = this.constantFolding(node[1]); // Fold the condition first!
            const consequence = node[2];
            const alternative = node.length > 3 ? node[3] : null;
            
            // If condition is constant, eliminate one branch
            if (condition[0] === 'number') {
                if (condition[1] !== 0) {
                    // Condition is true, return consequence
                    return this.deadCodeElimination(consequence);
                } else {
                    // Condition is false, return alternative or empty
                    return alternative ? this.deadCodeElimination(alternative) : ['block', []];
                }
            }
            
            // Not constant - recursively optimize both branches
            const optimizedConsequence = this.deadCodeElimination(consequence);
            const optimizedAlternative = alternative ? this.deadCodeElimination(alternative) : null;
            
            if (optimizedAlternative) {
                return ['if', condition, optimizedConsequence, optimizedAlternative];
            }
            return ['if', condition, optimizedConsequence];
        }
        
        // Handle while loop
        if (type === 'while') {
            const condition = this.constantFolding(node[1]); // Fold condition first!
            const body = node[2];
            
            // If condition is constant false, eliminate loop
            if (condition[0] === 'number' && condition[1] === 0) {
                return ['block', []];
            }
            
            const optimizedBody = this.deadCodeElimination(body);
            return ['while', condition, optimizedBody];
        }
        
        // Handle statements
        if (type === 'stmt') {
            const inner = this.deadCodeElimination(node[1]);
            return ['stmt', inner];
        }
        
        // Recursively process other nodes
        return node.map(child => 
            Array.isArray(child) ? this.deadCodeElimination(child) : child
        );
    }

    /**
     * Remove unused variable declarations
     */
    removeUnusedVariables(body, params) {
        if (body[0] !== 'block' || !Array.isArray(body[1])) {
            return body;
        }
        
        const statements = body[1];
        
        // Collect variable definitions
        const definitions = new Map(); // varName -> statement index
        const usages = new Set(); // Set of used variable names
        
        // Add parameters as used
        params.forEach(p => usages.add(p));
        
        // First pass: collect definitions
        statements.forEach((stmt, idx) => {
            if (stmt[0] === 'stmt' && stmt[1]) {
                if (stmt[1][0] === 'let' || stmt[1][0] === 'const') {
                    const varName = stmt[1][1][1];
                    definitions.set(varName, idx);
                }
            }
        });
        
        // Second pass: collect usages
        const collectUsages = (node, excludeVar = null) => {
            if (!Array.isArray(node)) return;
            
            if (node[0] === 'ident') {
                const varName = node[1];
                if (varName !== excludeVar) {
                    usages.add(varName);
                }
            }
            
            // Don't count the LHS of assignment/declaration as usage
            if (node[0] === 'let' || node[0] === 'const') {
                const varName = node[1][1];
                collectUsages(node[2], varName); // Only collect from RHS
                return;
            }
            
            if (node[0] === 'assign') {
                const varName = node[1][1];
                usages.add(varName); // Assignments need the variable to exist
                collectUsages(node[2], varName); // Collect from RHS
                return;
            }
            
            node.forEach(child => {
                if (Array.isArray(child)) {
                    collectUsages(child, excludeVar);
                }
            });
        };
        
        statements.forEach(stmt => collectUsages(stmt));
        
        // Third pass: filter out unused variables
        const filteredStatements = statements.filter((stmt, idx) => {
            if (stmt[0] === 'stmt' && stmt[1]) {
                if (stmt[1][0] === 'let' || stmt[1][0] === 'const') {
                    const varName = stmt[1][1][1];
                    // Keep if used
                    return usages.has(varName);
                }
            }
            return true; // Keep all non-let/const statements
        });
        
        return ['block', filteredStatements];
    }

    /**
     * Check if a statement is a return statement
     */
    isReturn(node) {
        if (!Array.isArray(node)) return false;
        if (node[0] === 'return') return true;
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') return true;
        return false;
    }
}
