import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { jsonToVue } from '../src/toolbox/vue';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const text = (s: string, raw: string, env?: Environment) => flat(explain(s, env).nodes).filter(n => n.raw === raw).map(n => n.explanation).join('\n');
const problems = (s: string, env: Environment = 'vue') => explain(s, env).diagnostics.map(d => d.message).join('\n');
const setup = (s: string) => `<script setup>\n${s}\n</script>`;

describe('Vue commands', () => {
  it.each([
    'npm create vue@latest', 'create-vue my-app --ts --router --pinia --vitest', 'create-vue --default --force app', 'vue create -d my-app', 'vue create my-app -m pnpm --no-git', 'vue add router', 'vue ui -p 8001 --headless', 'vue inspect --rule vue', 'vue config --set packageManager yarn',
    'vue-cli-service serve --open --port 3000', 'vue-cli-service build --target lib --name mylib src/main.js', 'vue-tsc --noEmit', 'npx vue-tsc -b --watch',
    'nuxt dev -p 4000 --open --https', 'npx nuxt build --target vercel', 'nuxi generate', 'nuxt module add ui @nuxt/image', 'nuxt add-template page about', 'nuxt upgrade -f --channel nightly', 'nuxt curl -X POST -d @a.json /api/users', 'nuxt task run db:migrate --payload "{}"', 'nuxt typecheck --no-incremental', 'nuxt cleanup', 'nuxt preview --takeover',
  ])('explains every part of %s', s => {
    const r = explain(s, 'bash');
    expect(flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw)).toEqual([]);
    for (const n of flat(r.nodes)) expect(n.raw).toBe(s.slice(n.start, n.end));
  });
  it('marks options that delete or publish something', () => {
    expect(JSON.stringify(explain('create-vue --force app', 'bash').risks)).toContain('data-loss');
    expect(text('nuxt dev --tunnel', '--tunnel', 'bash')).toContain('public on the internet');
  });
});

describe('Vue components', () => {
  it('detects them, and leaves HTML and React alone', () => {
    for (const s of ['<script setup>\nlet a\n</script>', '<template>\n  <p>Hi</p>\n</template>', '<div v-if="a">x</div>', '<a :href="u">x</a>', '<button @click="go">x</button>', '<RouterLink to="/">Home</RouterLink>', '<MyList>\n  <template #item>x</template>\n</MyList>', '<script>\nexport default { name: "a" }\n</script>', '<!-- a -->\n<style scoped>\na{}\n</style>']) expect(explain(s).env, s).toBe('vue');
    for (const s of ['<p class="a">Hi</p>', '<!DOCTYPE html>\n<p>x</p>', '<script>\nalert(1)\n</script>', '<div x-data="{}"><a @click="b">x</a></div>', '<template id="row">\n<p></p>\n</template>']) expect(explain(s).env, s).toBe('html');
    for (const s of ['<Button onClick={go}>x</Button>', '<App />']) expect(explain(s).env, s).toBe('javascript');
  });
  it('explains directives, their short forms and modifiers', () => {
    const s = '<form @submit.prevent="send"><input v-model.trim="name" @keyup.enter="go"><li v-for="(x, i) in list" :key="x.id" :class="{ on: i }">{{ x.name }}</li><p v-if="a">1</p><p v-else>2</p></form>';
    expect(text(s, '@submit.prevent="send"')).toMatch(/form is sent.*`v-on:submit`/);
    expect(text(s, '.prevent')).toContain('usual action');
    expect(text(s, '.trim')).toContain('Removes spaces');
    expect(text(s, '.enter')).toContain('Enter');
    expect(text(s, 'x')).toContain('Current item of the loop');
    expect(text(s, 'i')).toContain('Position in the loop');
    expect(text(s, '{{ x.name }}')).toContain('as text');
    expect(problems(s)).toBe('');
  });
  it('knows names of the script in the template', () => {
    const s = `${setup("import Card from './Card.vue'\nconst n = ref(1)")}\n<template>\n<Card :a="n" @done="n++" #default="{ row }">{{ row }} {{ other }}</Card>\n</template>`;
    expect(text(s, 'n')).toContain('from the script');
    expect(text(s, 'row')).toContain('gives to this slot');
    expect(text(s, 'other')).toContain('a prop or a name from the script');
    expect(text(s, '@done="n++"')).toContain('sends the event `done`');
  });
  it('explains the API, macros, options and special CSS', () => {
    expect(text("import { ref as r } from 'vue'\nconst a = r(0)", 'r')).toContain('reactive value');
    expect(text(setup('const p = defineProps(["a"])'), 'defineProps')).toContain('props');
    expect(text(setup('const { x } = useMouse()'), 'useMouse')).toContain('Composable');
    expect(text('<script>\nexport default { mounted() {}, computed: {} }\n</script>', 'mounted')).toContain('on the page');
    expect(text('<style scoped>\n.a :deep(.b) { color: v-bind(c); }\n</style>', ':deep(.b)')).toContain('child components');
    expect(text("import { useRoute } from 'vue-router'\nconst a = useRoute()", 'useRoute')).toContain('Vue Router');
  });
  it('does not mix up Vue and React', () => {
    expect(problems("import { ref } from 'vue'\nfunction a() { if (b) { useMouse() } }", 'javascript')).toBe('');
    expect(text('const [a, setA] = useState(0)', 'useState')).toContain('React hook');
    expect(text('const a = ref(0)', 'ref', 'javascript')).not.toContain('Vue');
  });
  it.each([
    ['const a = ref(0)\na++', 'Change `a.value`'], ['const a = ref(0)\nif (a) go()', 'Its content is `a.value`'], ['const a = ref(0)\nconst b = a + 1', 'Its content is `a.value`'], ["const p = defineProps(['x'])\np.x = 1", 'Props cannot be changed'], ['const a = computed(() => 1)\na.value = 2', 'cannot be set'],
    ['const s = reactive({ a: 1 })\nconst { a } = s', '`toRefs(s)`'], ["const p = defineProps(['x'])\nwatch(p.x, go)", '`() => p.x`'], ['const a = reactive(0)', 'only with objects'], ['const a = computed(async () => 1)', 'cannot wait'], ['const a = computed(() => { b })', 'Add `return`'],
  ])('finds the mistake in %s', (s, message) => { expect(problems(setup(s))).toContain(message); });
  it.each([
    ['<li v-for="a in b">x</li>', ':key'], ['<li v-for="(a, i) in b" :key="i">x</li>', 'poor key'], ['<li v-for="a in b" v-if="a" :key="a">x</li>', '`v-if` runs first'], ['<li v-for="a" :key="a">x</li>', 'item in items'], ['<p v-else>x</p>', 'directly after'], ['<p v-if="a">1</p>x<p v-else>2</p>', 'directly after'],
    ['<p id="{{ a }}">x</p>', 'does not read `{{ }}` in attributes'], ['<p v-html="a"></p>', 'XSS'], ['<div v-model="a"></div>', 'works only on'], ['<input type="file" v-model="a">', '@change'], ['<input v-model="a" value="1">', 'ignores `value`'], ['<p v-if>x</p>', 'needs a condition'], ['<p>{{ a', 'no `}}`'],
    ['<p>{{ a | upper }}</p>', 'filters'], ['<A @click.native="b" />', '.native'], ['<A :x.sync="b" />', 'v-model:x'], ['<div><p>x</div>', 'not closed'], ['<A size="3" />', ':size="3"'], ['<p>{{ a + }}</p>', 'Unexpected'], ['<p :a="1" :a="2">x</p>', 'given twice'],
    [`${setup('const n = ref(1)')}\n<template>\n<p>{{ n.value }}</p>\n</template>`, 'adds `.value` by itself'], ['<template>\n<p>a</p>\n</template>\n<template>\n<p>b</p>\n</template>', 'only one'], ['<script>\nexport default { data: { a: 1 } }\n</script>', 'must be a function'], ['<script>\nexport default { destroyed() {} }\n</script>', '`unmounted`'],
  ])('finds the mistake in %s', (s, message) => { expect(problems(s)).toContain(message); });
  it('accepts correct code', () => {
    for (const s of ['<template v-if="a">x</template><p v-else>y</p>', '<input :value="a" @input="b = $event.target.value">', '<p v-pre>{{ raw | x }}</p>', '<p>{{ a < b ? 1 : 2 }}</p>', '<p>{{ a || b }}</p>', '<component :is="x" />', '<A v-bind="$attrs" v-on="{ a: b }" />', '<p @click="() => go()" @blur="function () { go() }">x</p>', '<li v-for="n in 10" :key="n">x</li>', '<svg viewBox="0 0 1 1"><path :d="p" stroke="red" /></svg>', '<script setup lang="ts" generic="T">\ndefineProps<{ a: T; b?: number }>()\n</script>\n<template>\n<p>{{ (a as string).length }}</p>\n</template>']) expect(problems(s), s).toBe('');
  });
  it('keeps the ranges, and stays fast with hostile input', () => {
    const bad = ['<p '.repeat(6000), '{{'.repeat(9000), '<a :x="'.repeat(2500), '<p v-for="'.repeat(1900), '<!--'.repeat(4500), `<script>${'const {'.repeat(2500)}`, '<b>'.repeat(6000), `<p :a="${'('.repeat(9000)}">`, `<p v-for="${'['.repeat(9000)} in a">`, '<template>\n'.repeat(1600)];
    for (const s of bad) {
      const t = performance.now(), r = explain(s, 'vue');
      explain(s);
      expect(performance.now() - t, s.slice(0, 20)).toBeLessThan(3000);
      for (const n of flat(r.nodes)) expect(n.raw === s.slice(n.start, n.end)).toBe(true);
    }
  });
});

describe('JSON to Vue', () => {
  it('writes a component that the explainer accepts', () => {
    const r = jsonToVue('{"id":7,"first_name":"Ann","ok":true,"address":{"city":"Oslo"},"posts":[{"id":1,"tags":["x"]}],"class":{"new":1}}', 'User');
    for (const x of ['defineProps<{ user: User }>()', '{{ user.first_name }}', "{{ user.ok ? 'Yes' : 'No' }}", '<li v-for="post in user.posts" :key="post.id">', '<li v-for="(entry, index) in post.tags" :key="index">', '{{ user.class.new }}']) expect(r).toContain(x);
    const e = explain(r);
    expect(e.env).toBe('vue');
    expect(e.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
  });
  it('handles missing objects and names that JavaScript keeps', () => {
    expect(jsonToVue('[{"a":{"b":1}},{"a":null}]', 'Item')).toContain('<dl v-if="item.a">');
    expect(jsonToVue('{"a":1}', 'Class')).toContain('classItem.a');
  });
  it('keeps hostile keys inside the text of the expression', () => {
    const r = jsonToVue('{"}}</p><script>alert(1)</script>\\"\'":1}', 'Item');
    expect(r.slice(r.indexOf('<template>'))).not.toMatch(/<\/?script|<p>|alert\(/);
    expect(explain(r.slice(r.indexOf('<template>')), 'vue').diagnostics).toEqual([]);
  });
});
