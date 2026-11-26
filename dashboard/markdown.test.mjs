import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMarkdown,safeMarkdownLink} from './dist/markdown-view.mjs';
class Node {constructor(tag,text=''){this.tag=tag;this.text=text;this.children=[];this.attrs={};}set textContent(t){this.text=t;}append(...nodes){this.children.push(...nodes);}setAttribute(k,v){this.attrs[k]=v;}}
const doc={createElement:t=>new Node(t),createTextNode:t=>new Node('#text',t)};
const all=n=>[n,...n.children.flatMap(all)];
test('Oracle Markdown renders paragraphs, emphasis, lists, code, headings and tables',()=>{
  const nodes=all(renderMarkdown('# Recommendation\n\n**Vin Ursa** and *Valentine*.\n\n- Compare gear\n- Test first\n\n1. Plan\n2. Review\n\n> Historical\n\n`L7`\n\n```text\nexample\n```\n\n| Champion | Status |\n| --- | --- |\n| Kas | DPS |',doc));
  for(const tag of ['h2','strong','em','ul','ol','li','blockquote','code','pre','table','th','td'])assert.ok(nodes.some(n=>n.tag===tag),tag);
});
test('Raw HTML, script URLs and image loads cannot become executable DOM',()=>{
  const nodes=all(renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[unsafe](javascript:alert) ![portrait](https://example.com/image.png) [safe](https://example.com/)',doc));
  assert.ok(!nodes.some(n=>['script','img','iframe','style'].includes(n.tag)));
  assert.ok(nodes.every(n=>!Object.keys(n.attrs).some(k=>k.startsWith('on'))));
  assert.deepEqual(nodes.filter(n=>n.tag==='a').map(n=>n.attrs.href),['https://example.com/']);
  assert.equal(safeMarkdownLink('data:text/html,hello'),null);
});
