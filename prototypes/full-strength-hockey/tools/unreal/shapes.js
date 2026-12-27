// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The game's own drawings (crests, numerals, mask shapes, jersey cuts) as a C++ table:  node shapes.js > ../../unreal/Source/FullStrengthHockey/Show/FshShapes.cpp
const fs = require('fs'), path = require('path'), read = n => fs.readFileSync(path.join(__dirname, '../../js', n), 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); return s.slice(a + from.length, b + to.length - 1); };
const look = read('look.js'), CREST = eval('(' + cut(look, 'const CREST = ', '\n  };') + ')'), Q = eval('(' + cut(look, 'const Q = ', '\n  };').replace(/^\{ \/\/[^\n]*/, '{') + ')'), CUT = eval('(' + cut(look, 'const CUT = ', '\n  };') + ')'), SHAPES = eval('(' + cut(read('custom.js'), 'F.SHAPES = ', '\n  };') + ')');
const s = v => JSON.stringify(v), lines = o => Object.entries(o), band = l => `{ ${l.map(([y, h, c]) => `{ ${y}, ${h}, ${c === 'trim' ? 0 : 1} }`).join(', ')} }`;
process.stdout.write(`// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Made by tools/unreal/shapes.js from the browser game's drawings: change them there.
#include "FshArt.h"

namespace fsh {

const std::vector<CrestShape>& crestShapes() {
  static const std::vector<CrestShape> list = {
${lines(CREST).map(([k, c]) => `    { ${s(k)}, ${s(c.edge)}, {\n${c.parts.map(([d, col, m]) => `      { ${s(d)}, '${col}', ${m ? 'true' : 'false'} },`).join('\n')}\n    } },`).join('\n')}
  };
  return list;
}
const char* const kDigits[10] = {
${Object.keys(Q).sort().map(k => `  ${s(Q[k].join(''))},`).join('\n')}
};
const std::vector<MaskShape>& maskShapes() {
  static const std::vector<MaskShape> list = {
${lines(SHAPES).map(([k, [n, d]]) => `    { ${s(k)}, ${s(n)}, ${s(d)} },`).join('\n')}
  };
  return list;
}
const std::vector<JerseyCut>& jerseyCuts() {
  static const std::vector<JerseyCut> list = {
${lines(CUT).map(([k, c]) => `    { ${s(k)}, ${band(c.hem)}, ${band(c.arm)}, ${{ none: 0, point: 1, round: 2, thin: 3 }[c.yoke]}, ${c.slash || 0} },`).join('\n')}
  };
  return list;
}

} // namespace fsh
`);
