# JavaScript to WebAssembly Compiler

A lightweight, optimizing compiler that transforms a subset of JavaScript into WebAssembly (WASM). This is built for the Humera interview.

## Features

### Core Compiler Pipeline

- **Lexer** - Tokenizes JavaScript source code
- **Parser** - Builds an Abstract Syntax Tree (AST) from tokens
- **Optimizer** - Applies optimization passes to improve generated code
- **Code Generator** - Emits WebAssembly Text (WAT) format

### Language Support

The compiler supports a practical subset of JavaScript:

- **Variables**: `let` and `const` declarations
- **Functions**: Function declarations with parameters and return values
- **Control Flow**: `if`/`else` statements and `while` loops
- **Operators**: Arithmetic (`+`, `-`, `*`, `/`, `%`), comparisons (`==`, `!=`, `<`, `>`, `<=`, `>=`), unary (`!`, `-`)
- **Function Calls**: Direct function invocation
- **Data Types**: 32-bit integers (i32)

### Optimizations

#### 1. Constant Folding
Evaluates constant expressions at compile time:
```javascript
let x = 2 + 3;        // Compiled as: let x = 5;
let y = 10 * (4 - 2); // Compiled as: let y = 20;
```

#### 2. Constant Inlining
`const` variables are inlined at usage sites, eliminating storage overhead:
```javascript
const PI = 3;
const radius = 5;
return PI * radius;   // Compiled as: return 3 * 5;
```

#### 3. Dead Code Elimination
Removes unreachable code after returns and constant-false branches:
```javascript
if (1 == 0) {
    // This entire branch is eliminated
}
return 42;
// Any code here is eliminated
```

#### 4. Tail Call Elimination (TCE)
Transforms tail-recursive functions into loops to avoid stack growth:
```javascript
function factorial(n, acc) {
    if (n <= 1) return acc;
    return factorial(n - 1, n * acc);  // Tail call → loop
}
```

#### 5. Algebraic Simplifications
Applies mathematical identities:
- `x + 0` → `x`
- `x * 1` → `x`
- `x * 0` → `0`
- `x / 1` → `x`

## Usage

### Compile a JavaScript file to WebAssembly

```bash
node compiler.js [source-file.js] > output.wat
```

This generates a `output.wat` file (WebAssembly Text format) that can be converted to binary WASM and executed.

### Example

```bash
# Compile factorial example
node compiler.js examples/factorial.js
```

## Examples

The `examples/` directory contains various test programs:

- **factorial.js** - Iterative factorial with while loop
- **gcd.js** - Greatest common divisor (Euclidean algorithm)
- **ackermann.js** - Ackermann function (recursive)
- **const-test.js** - Demonstrates const inlining
- **optimization-demo.js** - Shows various optimizations
- **comprehensive-optimizations.js** - Complex optimization scenarios

### Example: Factorial

**Input** (`examples/factorial.js`):
```javascript
function fact(n) {
    let result = 1;
    while (n > 0) {
        result = result * n;
        n = n - 1;
    }
    return result;
}

fact(5); // returns 120
```

**Output** (Generated WAT):
```wat
(module
  (func $fact (param $n i32) (result i32)
    (local $result i32)
    (local.set $result (i32.const 1))
    (block $break
      (loop $continue
        (br_if $break (i32.le_s (local.get $n) (i32.const 0)))
        (local.set $result (i32.mul (local.get $result) (local.get $n)))
        (local.set $n (i32.sub (local.get $n) (i32.const 1)))
        (br $continue)
      )
    )
    (local.get $result)
  )
  (export "fact" (func $fact))
  
  (func $_start (export "_start") (result i32)
    (call $fact (i32.const 5))
  )
)
```

## Architecture

### Compiler Phases

```
JavaScript Source
       ↓
   [Lexer] - Tokenization
       ↓
   [Parser] - AST Construction
       ↓
  [Optimizer] - Optimization Passes
       ↓
  [Codegen] - WASM Emission
       ↓
  WebAssembly Text (.wat)
```

### AST Structure

The compiler uses S-expression style ASTs:
```javascript
['program',
  ['function', ['ident', 'add'], 
    [['param', ['ident', 'a']], ['param', ['ident', 'b']]],
    ['block', [
      ['stmt', ['return', ['+', ['ident', 'a'], ['ident', 'b']]]]
    ]]
  ]
]
```

### Code Generator Design

The code generator follows WebAssembly stack machine semantics:

- **`emit()`** - Handles statements (side effects, control flow)
- **`emitExpression()`** - Handles expressions (produces values on stack)
- Clear separation between result-producing and control-flow constructs
- Proper handling of implicit returns (last statement value on stack)

## Testing

The project includes comprehensive test coverage:

```bash
npm test
```

Test suites cover:
- **Lexer** - Token generation
- **Parser** - AST construction
- **Optimizer** - Constant folding, dead code elimination
- **Codegen** - WAT generation for various constructs
- **Integration** - End-to-end compilation and execution (requires `wasmtime` installed)
- **Const Support** - Const inlining and immutability

## Project Structure

```
├── compiler.js          # Main compiler entry point
├── src/
│   ├── lexer.mjs       # Tokenization
│   ├── parser.mjs      # AST construction
│   ├── optimizer.mjs   # Optimization passes
│   ├── codegen.mjs     # WebAssembly code generation
│   └── utils.mjs       # Utility functions
├── test/               # Test suites
│   ├── lexer.test.mjs
│   ├── parser.test.mjs
│   ├── optimizer.test.mjs
│   ├── codegen.test.mjs
│   ├── const.test.mjs
│   └── integration.test.mjs
└── examples/           # Example programs
```

## Limitations

- Only 32-bit integers (i32) are supported
- No string or array types
- No closures or higher-order functions
- No object-oriented features
- Limited to single module output

## License

ISC

## Author

Sankha Narayan Guria <sankha93@gmail.com>
