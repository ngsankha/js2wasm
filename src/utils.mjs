// Parse tokens into nested arrays
function parse(tokens) {
let stack = [[]];

for (let token of tokens) {
    if (token === '(') {
    let newList = [];
    stack[stack.length - 1].push(newList);
    stack.push(newList);
    } else if (token === ')') {
    stack.pop();
    } else {
    stack[stack.length - 1].push(token);
    }
}

return stack[0][0];
}

function watToSexp(watCode) {
  // Remove comments
  watCode = watCode.replace(/;;.*$/gm, '').replace(/\(;[\s\S]*?;\)/g, '');
  
  let tokens = [];
  let current = '';
  let inString = false;
  
  // Tokenize
  for (let i = 0; i < watCode.length; i++) {
    const char = watCode[i];
    
    if (char === '"') {
      inString = !inString;
      current += char;
    } else if (inString) {
      current += char;
    } else if (char === '(' || char === ')') {
      if (current.trim()) {
        tokens.push(current.trim());
        current = '';
      }
      tokens.push(char);
    } else if (/\s/.test(char)) {
      if (current.trim()) {
        tokens.push(current.trim());
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current.trim()) tokens.push(current.trim());
  
  return parse(tokens);
}

export { watToSexp };
