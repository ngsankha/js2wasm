import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Lexer } from '../src/lexer.mjs';
import { Parser } from '../src/parser.mjs';
import { Codegen } from '../src/codegen.mjs';
import { watToSexp } from '../src/utils.mjs';

describe('Codegen', () => {
    it('generates code for factorial', () => {
        const input = `
function fact(n) {
    let result = 1;
    while (n > 0) {
        result = result * n;
        n = n - 1;
    }
    return result;
}

fact(5); // must return 120
`;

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
        const input = `
function gcd(a, b) {
    while (b != 0) {
        let t = b;
        b = a % b;
        a = t;
    }
    return a;
}

gcd(48, 18); // must return 6
`;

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
        const input = `
function ack(m, n) {
    if (m == 0) return n + 1;
    if (n == 0) return ack(m - 1, 1);
    return ack(m - 1, ack(m, n - 1));
}

ack(3, 4); // must return 125
`;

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
});
