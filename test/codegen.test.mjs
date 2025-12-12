import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';

import { Lexer } from '../src/lexer.mjs';
import { Parser } from '../src/parser.mjs';
import { Codegen } from '../src/codegen.mjs';
import { watToSexp } from '../src/utils.mjs';

describe('Codegen', () => {
  it('generates code for factorial', () => {
    const input = fs.readFileSync('./examples/factorial.js', 'utf-8');

    const output = `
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

  (func $_start (export "_start") (result i32)
    (call $fact (i32.const 5))
  )

  (export "fact" (func $fact))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for gcd', () => {
    const input = fs.readFileSync('./examples/gcd.js', 'utf-8');

    const output = `
(module
  (func $gcd (param $a i32) (param $b i32) (result i32)
    (local $t i32)
    (block $break
      (loop $continue
        (br_if $break (i32.eq (local.get $b) (i32.const 0)))
        (local.set $t (local.get $b))
        (local.set $b (i32.rem_s (local.get $a) (local.get $b)))
        (local.set $a (local.get $t))
        (br $continue)
      )
    )
    (local.get $a)
  )

  (func $_start (export "_start") (result i32)
    (call $gcd (i32.const 48) (i32.const 18))
  )

  (export "gcd" (func $gcd))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for ackermann', () => {
    const input = fs.readFileSync('./examples/ackermann.js', 'utf-8');

    const output = `
(module
  (func $ack (param $m i32) (param $n i32) (result i32)
    (if (result i32)
      (i32.eq (local.get $m) (i32.const 0))
      (then
        (i32.add (local.get $n) (i32.const 1))
      )
      (else
        (if (result i32)
          (i32.eq (local.get $n) (i32.const 0))
          (then
            (call $ack
              (i32.sub (local.get $m) (i32.const 1))
              (i32.const 1)
            )
          )
          (else
            (call $ack
              (i32.sub (local.get $m) (i32.const 1))
              (call $ack
                (local.get $m)
                (i32.sub (local.get $n) (i32.const 1))
              )
            )
          )
        )
      )
    )
  )
  
  (func $_start (export "_start") (result i32)
    (call $ack (i32.const 3) (i32.const 4))
  )
  
  (export "ack" (func $ack))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for simple arithmetic', () => {
    const input = `
function add(a, b) {
    return a + b;
}

add(10, 20);
`;

    const output = `
(module
  (func $add (param $a i32) (param $b i32) (result i32)
    (i32.add (local.get $a) (local.get $b))
  )

  (func $_start (export "_start") (result i32)
    (call $add (i32.const 10) (i32.const 20))
  )

  (export "add" (func $add))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for multiple arithmetic operations', () => {
    const input = `
function calc(x, y, z) {
    return (x + y) * z - x / y;
}

calc(5, 3, 2);
`;

    const output = `
(module
  (func $calc (param $x i32) (param $y i32) (param $z i32) (result i32)
    (i32.sub (i32.mul (i32.add (local.get $x) (local.get $y)) (local.get $z)) (i32.div_s (local.get $x) (local.get $y)))
  )

  (func $_start (export "_start") (result i32)
    (call $calc (i32.const 5) (i32.const 3) (i32.const 2))
  )

  (export "calc" (func $calc))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for simple if-else', () => {
    const input = `
function max(a, b) {
    if (a > b) {
        return a;
    } else {
        return b;
    }
}

max(15, 7);
`;

    const output = `
(module
  (func $max (param $a i32) (param $b i32) (result i32)
    (if (result i32)
      (i32.gt_s (local.get $a) (local.get $b))
      (then
        (local.get $a)
      )
      (else
        (local.get $b)
      )
    )
  )

  (func $_start (export "_start") (result i32)
    (call $max (i32.const 15) (i32.const 7))
  )

  (export "max" (func $max))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for function with local variable', () => {
    const input = `
function square(n) {
    let result = n * n;
    return result;
}

square(7);
`;

    const output = `
(module
  (func $square (param $n i32) (result i32)
    (local $result i32)
    (local.set $result (i32.mul (local.get $n) (local.get $n)))
    (local.get $result)
  )

  (func $_start (export "_start") (result i32)
    (call $square (i32.const 7))
  )

  (export "square" (func $square))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for comparison operations', () => {
    const input = `
function isEqual(a, b) {
    if (a == b) return 1;
    return 0;
}

isEqual(5, 5);
`;

    const output = `
(module
  (func $isEqual (param $a i32) (param $b i32) (result i32)
    (if (result i32)
      (i32.eq (local.get $a) (local.get $b))
      (then
        (i32.const 1)
      )
      (else
        (i32.const 0)
      )
    )
  )

  (func $_start (export "_start") (result i32)
    (call $isEqual (i32.const 5) (i32.const 5))
  )

  (export "isEqual" (func $isEqual))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for fibonacci', () => {
    const input = `
function fib(n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

fib(10);
`;

    const output = `
(module
  (func $fib (param $n i32) (result i32)
    (if (result i32)
      (i32.le_s (local.get $n) (i32.const 1))
      (then
        (local.get $n)
      )
      (else
        (i32.add
          (call $fib
            (i32.sub (local.get $n) (i32.const 1))
          )
          (call $fib
            (i32.sub (local.get $n) (i32.const 2))
          )
        )
      )
    )
  )

  (func $_start (export "_start") (result i32)
    (call $fib (i32.const 10))
  )

  (export "fib" (func $fib))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for modulo and division', () => {
    const input = `
function isDivisible(n, d) {
    if (n % d == 0) return 1;
    return 0;
}

isDivisible(20, 5);
`;

    const output = `
(module
  (func $isDivisible (param $n i32) (param $d i32) (result i32)
    (if (result i32)
      (i32.eq (i32.rem_s (local.get $n) (local.get $d)) (i32.const 0))
      (then
        (i32.const 1)
      )
      (else
        (i32.const 0)
      )
    )
  )

  (func $_start (export "_start") (result i32)
    (call $isDivisible (i32.const 20) (i32.const 5))
  )

  (export "isDivisible" (func $isDivisible))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for nested if-else-if chain', () => {
    const input = `
function sign(n) {
    if (n > 0) return 1;
    if (n < 0) return -1;
    return 0;
}

sign(5);
`;

    const output = `
(module
  (func $sign (param $n i32) (result i32)
    (if (result i32)
      (i32.gt_s (local.get $n) (i32.const 0))
      (then
        (i32.const 1)
      )
      (else
        (if (result i32)
          (i32.lt_s (local.get $n) (i32.const 0))
          (then
            (i32.sub (i32.const 0) (i32.const 1))
          )
          (else
            (i32.const 0)
          )
        )
      )
    )
  )

  (func $_start (export "_start") (result i32)
    (call $sign (i32.const 5))
  )

  (export "sign" (func $sign))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('generates code for power function with loop', () => {
    const input = `
function power(base, exp) {
    let result = 1;
    while (exp > 0) {
        result = result * base;
        exp = exp - 1;
    }
    return result;
}

power(2, 8);
`;

    const output = `
(module
  (func $power (param $base i32) (param $exp i32) (result i32)
    (local $result i32)
    (local.set $result (i32.const 1))
    (block $break
      (loop $continue
        (br_if $break (i32.le_s (local.get $exp) (i32.const 0)))
        (local.set $result (i32.mul (local.get $result) (local.get $base)))
        (local.set $exp (i32.sub (local.get $exp) (i32.const 1)))
        (br $continue)
      )
    )
    (local.get $result)
  )

  (func $_start (export "_start") (result i32)
    (call $power (i32.const 2) (i32.const 8))
  )

  (export "power" (func $power))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('applies tail call elimination to simple recursive function', () => {
    const input = `
function sum(n, acc) {
    if (n == 0) return acc;
    return sum(n - 1, acc + n);
}

sum(10, 0);
`;

    const output = `
(module
  (func $sum (param $n i32) (param $acc i32) (result i32)
    (local $_n_next i32)
    (local $_acc_next i32)
    (local.set $_n_next (local.get $n))
    (local.set $_acc_next (local.get $acc))
    (block $tail_loop (result i32)
      (loop $tail_continue
        (if
          (i32.eq (local.get $n) (i32.const 0))
          (then
            (br $tail_loop (local.get $acc))
          )
          (else
            (local.set $_n_next (i32.sub (local.get $n) (i32.const 1)))
            (local.set $_acc_next (i32.add (local.get $acc) (local.get $n)))
            (local.set $n (local.get $_n_next))
            (local.set $acc (local.get $_acc_next))
            (br $tail_continue)
          )
        )
      )
      (unreachable)
    )
  )

  (func $_start (export "_start") (result i32)
    (call $sum (i32.const 10) (i32.const 0))
  )

  (export "sum" (func $sum))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('applies tail call elimination to countdown function', () => {
    const input = `
function countdown(n) {
    if (n <= 0) return 0;
    return countdown(n - 1);
}

countdown(100);
`;

    const output = `
(module
  (func $countdown (param $n i32) (result i32)
    (local $_n_next i32)
    (local.set $_n_next (local.get $n))
    (block $tail_loop (result i32)
      (loop $tail_continue
        (if
          (i32.le_s (local.get $n) (i32.const 0))
          (then
            (br $tail_loop (i32.const 0))
          )
          (else
            (local.set $_n_next (i32.sub (local.get $n) (i32.const 1)))
            (local.set $n (local.get $_n_next))
            (br $tail_continue)
          )
        )
      )
      (unreachable)
    )
  )

  (func $_start (export "_start") (result i32)
    (call $countdown (i32.const 100))
  )

  (export "countdown" (func $countdown))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });

  it('does not apply tail call elimination to non-tail recursive functions', () => {
    const input = `
function fib(n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

fib(10);
`;

    // Should generate normal recursive calls, not tail-call optimized
    const output = `
(module
  (func $fib (param $n i32) (result i32)
    (if (result i32)
      (i32.le_s (local.get $n) (i32.const 1))
      (then
        (local.get $n)
      )
      (else
        (i32.add
          (call $fib
            (i32.sub (local.get $n) (i32.const 1))
          )
          (call $fib
            (i32.sub (local.get $n) (i32.const 2))
          )
        )
      )
    )
  )

  (func $_start (export "_start") (result i32)
    (call $fib (i32.const 10))
  )

  (export "fib" (func $fib))
)
`;

    const lexer = new Lexer(input);
    const parser = new Parser(lexer);
    const codegen = new Codegen(parser.parseProgram());

    assert.deepEqual(watToSexp(output), watToSexp(codegen.generate()));
  });
});

