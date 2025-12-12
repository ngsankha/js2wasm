export class Codegen {
    constructor(ast) {
        this.ast = ast;
        this.functions = [];
        this.startStatements = [];
        this.output = [];
        this.constValues = new Map(); // Track const variable values per function
    }

    // ===== Public API =====
    // Generates WebAssembly Text (WAT) format from AST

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

        // Reset const values for this function
        this.constValues = new Map();

        // Apply tail call elimination
        const optimizedBody = this.eliminateTailCalls(body, name, params);

        let wat = `\n  (func $${name}`;
        params.forEach(p => {
            wat += ` (param $${p} i32)`;
        });
        wat += ` (result i32)`;

        // Collect const values before collecting locals
        this.collectConstValues(optimizedBody);

        const locals = this.collectLocals(optimizedBody, params);
        locals.forEach(l => {
            wat += `\n    (local $${l} i32)`;
        });

        // Body statements
        // body is ['block', [stmts...]]
        const stmts = optimizedBody[1];

        // Check if TCE was applied (body contains tce_loop or tce_tail_call nodes)
        const hasTCE = this.containsTCENodes(optimizedBody);

        // Transform to if-else chain if:
        // 1. TCE is applied (for tail recursive functions), OR
        // 2. All statements are if/return (expression-style functions)
        const allStmtsAreIfOrReturn = stmts.every(s =>
            s[0] === 'if' ||
            (s[0] === 'stmt' && s[1] && s[1][0] === 'return') ||
            s[0] === 'return'
        );

        const hasMultipleIfs = stmts.filter(s => s[0] === 'if').length > 1;
        const firstIsIf = stmts.length > 0 && stmts[0][0] === 'if';

        if ((hasTCE || allStmtsAreIfOrReturn) && (hasMultipleIfs || (firstIsIf && stmts.length > 1))) {
            // Transform statements to handle if-else chains
            const transformedStmt = this.transformStatementsToIfElseChain(stmts);
            wat += '\n' + this.emit(transformedStmt, true); // Mark as last statement
        } else {
            // Regular emission
            for (let i = 0; i < stmts.length; i++) {
                const stmt = stmts[i];
                const isLast = i === stmts.length - 1;
                wat += '\n' + this.emit(stmt, isLast);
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

    eliminateTailCalls(body, funcName, params) {
        // Check if function has ONLY tail recursive calls (no non-tail recursive calls)
        if (!this.hasOnlyTailRecursion(body, funcName)) {
            return body;
        }

        // Transform tail recursive function into iterative version
        // Create shadow parameters for tail call elimination
        const shadowParams = params.map(p => `_${p}_next`);

        // Transform the body to replace tail calls with parameter updates
        const transformedStmts = this.transformTailCallsToLoop(body[1], funcName, params, shadowParams);

        return ['block', transformedStmts];
    }

    hasOnlyTailRecursion(body, funcName) {
        // Check that the function has tail recursive calls AND no non-tail recursive calls
        const hasTail = this.hasTailRecursiveCalls(body[1], funcName);
        const hasNonTail = this.hasNonTailRecursiveCalls(body[1], funcName);
        return hasTail && !hasNonTail;
    }

    hasNonTailRecursiveCalls(stmts, funcName) {
        if (!Array.isArray(stmts)) return false;

        for (const stmt of stmts) {
            if (this.containsNonTailRecursiveCall(stmt, funcName)) {
                return true;
            }
        }
        return false;
    }

    containsNonTailRecursiveCall(node, funcName) {
        if (!Array.isArray(node)) return false;

        // Check return statements
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') {
            const returnExpr = node[1][1];
            // If it's not a tail call but contains a recursive call, it's a non-tail call
            if (!this.isTailCall(returnExpr, funcName) && this.containsRecursiveCall(returnExpr, funcName)) {
                return true;
            }
        }

        // Check if statements
        if (node[0] === 'if') {
            const consequence = node[2];
            const alternative = node.length > 3 ? node[3] : null;
            return this.containsNonTailRecursiveCall(consequence, funcName) ||
                   (alternative && this.containsNonTailRecursiveCall(alternative, funcName));
        }

        // Check blocks
        if (node[0] === 'block' && Array.isArray(node[1])) {
            return node[1].some(child => this.containsNonTailRecursiveCall(child, funcName));
        }

        return false;
    }

    hasTailRecursiveCalls(stmts, funcName) {
        if (!Array.isArray(stmts)) return false;

        for (const stmt of stmts) {
            if (this.containsTailCall(stmt, funcName)) {
                return true;
            }
        }
        return false;
    }

    containsTailCall(node, funcName) {
        if (!Array.isArray(node)) return false;

        // Check return statements - only direct calls are tail calls
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') {
            const returnExpr = node[1][1];
            // Only a direct call in tail position is a tail call
            // Calls within expressions (like arguments to other calls) are NOT tail calls
            return this.isTailCall(returnExpr, funcName);
        }

        // Check if statements (need to check both branches)
        if (node[0] === 'if') {
            const consequence = node[2];
            const alternative = node.length > 3 ? node[3] : null;
            return this.containsTailCall(consequence, funcName) ||
                   (alternative && this.containsTailCall(alternative, funcName));
        }

        // Check blocks
        if (node[0] === 'block' && Array.isArray(node[1])) {
            return node[1].some(child => this.containsTailCall(child, funcName));
        }

        return false;
    }

    isTailCall(expr, funcName) {
        if (!Array.isArray(expr)) return false;
        // Only a direct call to the function is a tail call
        // Nested calls (e.g., as arguments) are not tail calls
        if (expr[0] === 'call' && expr[1][1] === funcName) {
            // Check if any of the arguments contain recursive calls
            // If so, this is NOT a tail call
            const args = expr[2] || [];
            for (const arg of args) {
                if (this.containsRecursiveCall(arg, funcName)) {
                    return false;
                }
            }
            return true;
        }
        return false;
    }

    containsRecursiveCall(expr, funcName) {
        if (!Array.isArray(expr)) return false;
        if (expr[0] === 'call' && expr[1][1] === funcName) {
            return true;
        }
        // Recursively check all sub-expressions
        return expr.some(child =>
            Array.isArray(child) && this.containsRecursiveCall(child, funcName)
        );
    }

    transformTailCallsToLoop(stmts, funcName, params, shadowParams) {
        // Check if we need to transform to if-else chain first
        const hasMultipleIfs = stmts.filter(s => s[0] === 'if').length > 1;
        const firstIsIf = stmts.length > 0 && stmts[0][0] === 'if';

        let bodyStmt;
        if (hasMultipleIfs || (firstIsIf && stmts.length > 1)) {
            bodyStmt = this.transformStatementsToIfElseChain(stmts);
        } else if (stmts.length === 1) {
            bodyStmt = stmts[0];
        } else {
            bodyStmt = ['block', stmts];
        }

        // Transform the body to replace tail calls
        const transformedBody = this.replaceTailCallWithUpdate(bodyStmt, funcName, params, shadowParams);

        // Create the loop wrapper with shadow parameters
        const result = [];

        // Add shadow parameter initialization
        for (let i = 0; i < params.length; i++) {
            result.push(['stmt', ['let', ['ident', shadowParams[i]], ['ident', params[i]]]]);
        }

        // Add the loop
        result.push(['stmt', ['tce_loop', transformedBody]]);

        return result;
    }

    replaceTailCallWithUpdate(node, funcName, params, shadowParams) {
        if (!Array.isArray(node)) return node;

        // Handle return statement with tail call
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') {
            const returnExpr = node[1][1];
            if (this.isTailCall(returnExpr, funcName)) {
                // Replace with parameter updates and continue
                const callArgs = returnExpr[2];
                const updates = [];
                for (let i = 0; i < params.length; i++) {
                    updates.push(['assign', ['ident', shadowParams[i]], callArgs[i]]);
                }
                for (let i = 0; i < params.length; i++) {
                    updates.push(['assign', ['ident', params[i]], ['ident', shadowParams[i]]]);
                }
                return ['stmt', ['tce_tail_call', updates]];
            }
            // Non-tail call return - keep as is
            return node;
        }

        // Handle if statement
        if (node[0] === 'if') {
            const condition = node[1];
            const consequence = this.replaceTailCallWithUpdate(node[2], funcName, params, shadowParams);
            const alternative = node.length > 3 ?
                this.replaceTailCallWithUpdate(node[3], funcName, params, shadowParams) : null;

            if (alternative) {
                return ['if', condition, consequence, alternative];
            }
            return ['if', condition, consequence];
        }

        // Handle block
        if (node[0] === 'block' && Array.isArray(node[1])) {
            const transformedStmts = node[1].map(stmt =>
                this.replaceTailCallWithUpdate(stmt, funcName, params, shadowParams)
            );
            return ['block', transformedStmts];
        }

        // Recursively transform arrays
        if (Array.isArray(node)) {
            return node.map(child =>
                Array.isArray(child) ? this.replaceTailCallWithUpdate(child, funcName, params, shadowParams) : child
            );
        }

        return node;
    }

    containsTCENodes(node) {
        if (!Array.isArray(node)) return false;
        if (node[0] === 'tce_loop' || node[0] === 'tce_tail_call' || node[0] === 'tce_block' || node[0] === 'tce_continue') {
            return true;
        }
        return node.some(child => Array.isArray(child) && this.containsTCENodes(child));
    }

    // ===== Const Value Analysis & Inlining =====
    // Tracks compile-time constant values for inlining

    collectConstValues(node) {
        const traverse = (n) => {
            if (!Array.isArray(n)) return;
            if (n[0] === 'stmt' && n[1] && n[1][0] === 'const') {
                const varName = n[1][1][1];
                const value = n[1][2];
                // Try to evaluate the expression with known const values
                const evaluatedValue = this.tryEvaluateWithConsts(value);
                if (this.isConstantExpression(evaluatedValue)) {
                    this.constValues.set(varName, evaluatedValue);
                }
            }
            n.forEach(child => {
                if (Array.isArray(child)) traverse(child);
            });
        };
        traverse(node);
    }

    tryEvaluateWithConsts(node) {
        if (!Array.isArray(node)) return node;

        // If it's an identifier, try to substitute with const value
        if (node[0] === 'ident') {
            const varName = node[1];
            if (this.constValues.has(varName)) {
                return this.constValues.get(varName);
            }
            return node;
        }

        // Recursively evaluate sub-expressions
        if (['+', '-', '*', '/', '%'].includes(node[0])) {
            const left = this.tryEvaluateWithConsts(node[1]);
            const right = this.tryEvaluateWithConsts(node[2]);

            // If both are numbers, compute the result
            if (left[0] === 'number' && right[0] === 'number') {
                const leftVal = left[1];
                const rightVal = right[1];
                let result;

                switch (node[0]) {
                    case '+': result = leftVal + rightVal; break;
                    case '-': result = leftVal - rightVal; break;
                    case '*': result = leftVal * rightVal; break;
                    case '/':
                        if (rightVal === 0) return node;
                        result = Math.floor(leftVal / rightVal);
                        break;
                    case '%':
                        if (rightVal === 0) return node;
                        result = leftVal % rightVal;
                        break;
                }

                return ['number', result];
            }

            return [node[0], left, right];
        }

        if (node[0] === 'prefix') {
            const operand = this.tryEvaluateWithConsts(node[2]);
            if (operand[0] === 'number') {
                if (node[1] === '-') {
                    return ['number', -operand[1]];
                } else if (node[1] === '!') {
                    return ['number', operand[1] === 0 ? 1 : 0];
                }
            }
            return [node[0], node[1], operand];
        }

        return node;
    }

    isConstantExpression(node) {
        if (!Array.isArray(node)) return false;
        if (node[0] === 'number') return true;
        // Could be extended to handle constant arithmetic expressions
        if (['+', '-', '*', '/', '%'].includes(node[0])) {
            return this.isConstantExpression(node[1]) && this.isConstantExpression(node[2]);
        }
        if (node[0] === 'prefix') {
            return this.isConstantExpression(node[2]);
        }
        return false;
    }

    // ===== Local Variable Collection =====

    collectLocals(node, existingParams) {
        const locals = new Set();

        const traverse = (n) => {
            if (!Array.isArray(n)) return;
            if (n[0] === 'stmt' && n[1] && n[1][0] === 'let') {
                const varName = n[1][1][1];
                if (!existingParams.includes(varName)) {
                    locals.add(varName);
                }
            }
            // Const variables that aren't inlined need locals too
            if (n[0] === 'stmt' && n[1] && n[1][0] === 'const') {
                const varName = n[1][1][1];
                if (!existingParams.includes(varName) && !this.constValues.has(varName)) {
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

    // ===== WASM Code Emission =====
    // emit() handles statements (side effects, control flow)
    // emitExpression() handles expressions (produces values on stack)

    emit(node, isLastStatement = false, options = {}) {
        if (!Array.isArray(node)) return '';
        const type = node[0];

        switch (type) {
            case 'block':
                // Blocks inside expressions (like if/while bodies)
                return node[1].map(s => this.emit(s, false, options)).join('\n');

            case 'stmt':
                return this.emit(node[1], isLastStatement, options);

            case 'let':
                return `(local.set $${node[1][1]} ${this.emitExpression(node[2])})`;

            case 'const':
                // For const with constant values, we inline them, so no need to set
                // For const with non-constant values, treat like let but track for immutability checking
                const constVar = node[1][1];
                if (this.constValues.has(constVar)) {
                    // Constant value - no need to emit, will be inlined
                    return '';
                }
                // Non-constant const - emit like let (but we won't allow reassignment)
                return `(local.set $${constVar} ${this.emitExpression(node[2])})`;

            case 'assign':
                return `(local.set $${node[1][1]} ${this.emitExpression(node[2])})`;

            case 'return':
                return this.emitReturn(node[1], isLastStatement, options);

            case 'while':
                return this.emitWhileLoop(node);

            case 'if':
                return this.emitIfStatement(node, isLastStatement, options);

            case 'br':
                // Branch instruction for tail call elimination
                return `(br ${node[1]})`;

            case 'tce_loop':
                return this.emitTCELoop(node, options);

            case 'tce_tail_call':
                return this.emitTCETailCall(node);

            case 'tce_block':
                // Block for tail call updates
                const tceStmts = node[1];
                return tceStmts.map(s => this.emit(s)).join('\n');

            case 'tce_continue':
                // Continue in tail call loop
                return `(br $tail_continue)`;

            case 'loop':
                // ['loop', [label], body]
                const loopLabel = node[1];
                const loopBody = node[2];
                let loopWat = `(loop ${loopLabel}\n`;
                if (loopBody[0] === 'block') {
                    loopWat += loopBody[1].map(s => this.emit(s)).join('\n') + '\n';
                } else {
                    loopWat += this.emit(loopBody) + '\n';
                }
                loopWat += `)`;
                return loopWat;

            case 'block':
                // ['block', [label], body] or ['block', stmts]
                if (typeof node[1] === 'string') {
                    // Labeled block
                    const blockLabel = node[1];
                    const blockBody = node[2];
                    let blockWat = `(block ${blockLabel}\n`;
                    if (Array.isArray(blockBody)) {
                        if (blockBody[0] === 'loop') {
                            blockWat += this.emit(blockBody) + '\n';
                        } else if (Array.isArray(blockBody[0])) {
                            blockWat += blockBody.map(s => this.emit(s)).join('\n') + '\n';
                        } else {
                            blockWat += this.emit(blockBody) + '\n';
                        }
                    }
                    blockWat += `)`;
                    return blockWat;
                }
                // Fall through to default for unlabeled blocks
                break;

            case 'call':
                 // Call as a statement
                 return `${this.emitExpression(node)}`;

            default:
                // Fallback for expressions used as statements (e.g. return value)
                return `${this.emitExpression(node)}`;
        }
    }

    // ===== Statement Emission Helpers =====
    // These methods handle specific statement types with stack semantics in mind

    emitReturn(expr, isLastStatement, options) {
        // WASM stack semantics:
        // - Last statement in function: value left on stack is implicit return
        // - Inside TCE loop: branch out of loop with value
        // - Otherwise: explicit return instruction
        if (options.insideTCELoop) {
            return `(br $tail_loop ${this.emitExpression(expr)})`;
        } else if (isLastStatement) {
            return `${this.emitExpression(expr)}`;
        } else {
            return `(return ${this.emitExpression(expr)})`;
        }
    }

    emitWhileLoop(node) {
        // ['while', condition, body]
        // WASM pattern: (block (loop (br_if exit inverted-cond) body (br loop)))
        const cond = node[1];
        const inverted = this.invertCondition(cond);
        const body = node[2];

        let loop = `(block $break\n`;
        loop += `(loop $continue\n`;
        loop += `(br_if $break ${this.emitExpression(inverted)})\n`;

        if (body[0] === 'block') {
            loop += body[1].map(s => this.emit(s)).join('\n') + '\n';
        } else {
            loop += this.emit(body) + '\n';
        }

        loop += `(br $continue)\n`;
        loop += `)\n`;
        loop += `)`;
        return loop;
    }

    emitTCELoop(node, options) {
        // Wraps tail-recursive body in a loop structure
        const tceBody = node[1];
        let tceWat = `(block $tail_loop (result i32)\n`;
        tceWat += `(loop $tail_continue\n`;
        tceWat += this.emit(tceBody, true, { insideTCELoop: true }) + '\n';
        tceWat += `)\n`;
        tceWat += `(unreachable)\n`;
        tceWat += `)`;
        return tceWat;
    }

    emitTCETailCall(node) {
        // Emits parameter updates and continues the loop (instead of recursive call)
        const updates = node[1];
        let updateWat = '';
        for (const update of updates) {
            updateWat += `(local.set $${update[1][1]} ${this.emitExpression(update[2])})\n`;
        }
        updateWat += `(br $tail_continue)`;
        return updateWat;
    }

    emitIfStatement(node, isLastStatement = false, options = {}) {
        const condition = node[1];
        const consequence = node[2];
        const alternative = node.length > 3 ? node[3] : null;

        // Determine if we need a result-producing if (stack-oriented)
        const hasTailCall = this.hasTailCall(consequence) ||
                           (alternative && this.hasTailCall(alternative));
        const hasReturn = this.hasReturn(consequence);
        const hasAlternative = alternative !== null && alternative !== undefined;

        // Use result-producing if only when:
        // 1. No tail calls (tail calls use br, not stack values)
        // 2. Has returns in both branches
        // 3. Is the last statement (implicit return via stack)
        const useResultIf = !hasTailCall && hasReturn && hasAlternative && isLastStatement;

        if (useResultIf) {
            return this.emitResultProducingIf(node);
        } else {
            return this.emitControlFlowIf(node, isLastStatement, options);
        }
    }

    emitResultProducingIf(node) {
        // Emits if as an expression that leaves a value on the stack
        const condition = node[1];
        const consequence = node[2];
        const alternative = node[3];

        let result = `(if (result i32)\n`;
        result += `${this.emitExpression(condition)}\n`;
        result += `(then\n`;
        const returnValue = this.extractReturnValue(consequence);
        result += this.emitExpression(returnValue) + '\n';
        result += `)\n`;
        result += `(else\n`;

        if (Array.isArray(alternative) && alternative[0] === 'if') {
            result += this.emitIfStatement(alternative, true) + '\n';
        } else {
            const altReturnValue = this.extractReturnValue(alternative);
            result += this.emitExpression(altReturnValue) + '\n';
        }

        result += `)\n`;
        result += `)`;
        return result;
    }

    emitControlFlowIf(node, isLastStatement, options) {
        // Emits if as control flow (no stack value produced)
        const condition = node[1];
        const consequence = node[2];
        const alternative = node.length > 3 ? node[3] : null;
        const hasReturn = this.hasReturn(consequence);
        const hasTailCall = this.hasTailCall(consequence) ||
                           (alternative && this.hasTailCall(alternative));

        let result = `(if\n`;
        result += `${this.emitExpression(condition)}\n`;
        result += `(then\n`;

        // Special handling for explicit returns when not last statement
        if (hasReturn && !alternative && !hasTailCall) {
            const returnValue = this.extractReturnValue(consequence);
            result += `(return ${this.emitExpression(returnValue)})\n`;
        } else if (hasReturn && alternative && !isLastStatement && !hasTailCall) {
            const returnValue = this.extractReturnValue(consequence);
            result += `(return ${this.emitExpression(returnValue)})\n`;
        } else if (consequence[0] === 'block') {
            result += consequence[1].map(s => this.emit(s, false, options)).join('\n') + '\n';
        } else {
            result += this.emit(consequence, false, options) + '\n';
        }

        result += `)\n`;

        if (alternative) {
            result += `(else\n`;
            if (Array.isArray(alternative) && alternative[0] === 'if') {
                result += this.emitIfStatement(alternative, isLastStatement, options) + '\n';
            } else if (hasReturn && !isLastStatement && !hasTailCall) {
                const altReturnValue = this.extractReturnValue(alternative);
                result += `(return ${this.emitExpression(altReturnValue)})\n`;
            } else if (alternative[0] === 'block') {
                result += alternative[1].map(s => this.emit(s, false, options)).join('\n') + '\n';
            } else {
                result += this.emit(alternative, false, options) + '\n';
            }
            result += `)\n`;
        }

        result += `)`;
        return result;
    }

    // ===== AST Analysis Helpers =====

    transformStatementsToIfElseChain(stmts) {
        if (stmts.length === 0) return null;
        if (stmts.length === 1) return stmts[0];

        const firstStmt = stmts[0];
        if (firstStmt[0] === 'if' && firstStmt.length === 3) {
            const rest = this.transformStatementsToIfElseChain(stmts.slice(1));
            return ['if', firstStmt[1], firstStmt[2], rest];
        }

        return firstStmt;
    }

    hasReturn(node) {
        if (!Array.isArray(node)) return false;
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'return') return true;
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'tce_tail_call') return false;
        if (node[0] === 'return') return true;
        if (node[0] === 'block' && Array.isArray(node[1])) {
            return node[1].some(stmt => this.hasReturn(stmt));
        }
        return false;
    }

    hasTailCall(node) {
        if (!Array.isArray(node)) return false;
        if (node[0] === 'stmt' && node[1] && node[1][0] === 'tce_tail_call') return true;
        if (node[0] === 'block' && Array.isArray(node[1])) {
            return node[1].some(stmt => this.hasTailCall(stmt));
        }
        if (node[0] === 'if') {
            return this.hasTailCall(node[2]) || (node.length > 3 && this.hasTailCall(node[3]));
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
        if (node[0] === 'block' && Array.isArray(node[1])) {
            for (const stmt of node[1]) {
                if (this.hasReturn(stmt)) {
                    return this.extractReturnValue(stmt);
                }
            }
        }
        return node;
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

    // ===== Expression Emission =====
    // Expressions always produce a value on the WASM stack

    emitExpression(node) {
        if (!Array.isArray(node)) return '';
        const type = node[0];

        switch (type) {
            // Load value onto stack
            case 'ident':
                const varName = node[1];
                if (this.constValues.has(varName)) {
                    return this.emitExpression(this.constValues.get(varName));
                }
                return `(local.get $${varName})`;

            case 'number':
                return `(i32.const ${node[1]})`;

            // Function call - pushes return value onto stack
            case 'call':
                const args = node[2].map(a => this.emitExpression(a)).join(' ');
                return `(call $${node[1][1]} ${args})`;

            // Binary arithmetic - pops 2, pushes 1
            case '+':
                return `(i32.add ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '-':
                return `(i32.sub ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '*':
                return `(i32.mul ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '/':
                return `(i32.div_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '%':
                return `(i32.rem_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;

            // Comparisons - pops 2, pushes 1 (boolean as i32)
            case '==':
                return `(i32.eq ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '!=':
                return `(i32.ne ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '<':
                return `(i32.lt_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '>':
                return `(i32.gt_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '<=':
                return `(i32.le_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;
            case '>=':
                return `(i32.ge_s ${this.emitExpression(node[1])} ${this.emitExpression(node[2])})`;

            // Unary operations - pops 1, pushes 1
            case 'prefix':
                if (node[1] === '!') {
                    return `(i32.eqz ${this.emitExpression(node[2])})`;
                }
                if (node[1] === '-') {
                    return `(i32.sub (i32.const 0) ${this.emitExpression(node[2])})`;
                }
                return '';

            case 'if':
                // If used as expression - must produce value on stack
                return this.emitIfExpression(node);

            default:
                throw new Error(`Unknown expression type: ${type}`);
        }
    }

    emitIfExpression(node) {
        // If as expression - pops condition, pushes result value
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
    }

    // ===== Formatting Helpers =====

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
}
