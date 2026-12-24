/** Names of Vue 3, Vue Router and Pinia. Meanings follow the official API reference (vuejs.org/api, router.vuejs.org, pinia.vuejs.org). */
const table = (s: string) => new Map(s.trim().split('\n').map(l => { const [k, ...v] = l.split('|'); return [k, v.join('|')]; }));

export const FROM_VUE = /^(vue|vue-router|pinia|vuex|vue-demi|@vue\/(reactivity|composition-api|test-utils))$/;
export const mentionsVue = (src: string) => /\bfrom\s*['"](vue|vue-router|pinia|vuex)['"]/.test(src) || /\brequire\(['"]vue['"]\)/.test(src);
/** Functions whose result has its content in \`.value\`. */
export const MAKES_REF = /^(ref|shallowRef|customRef|computed|toRef|useTemplateRef|useModel|defineModel)$/;

export const API = table(`
ref|Vue: makes a reactive value. Read and change it with \`.value\` in the script, and without it in the template.
computed|Vue: value that is calculated from others. It is kept until one of them changes.
reactive|Vue: makes an object reactive. It needs no \`.value\`, but do not replace the whole object.
readonly|Vue: gives a copy that follows the original but cannot be changed.
watch|Vue: runs a function when the given value changes. The function gets the new and the old value.
watchEffect|Vue: runs a function at once, and again when a value that it used changes.
watchPostEffect|Vue: like \`watchEffect\`, but runs after the page is updated.
watchSyncEffect|Vue: like \`watchEffect\`, but runs at once with every change.
onWatcherCleanup|Vue: runs this function before the watcher runs again or stops (Vue 3.5).
isRef|Vue: checks whether the value is a ref.
unref|Vue: gives the content of a ref, or the value itself.
toRef|Vue: makes a ref from a property or a function.
toRefs|Vue: makes a ref from every property of a reactive object, so that you can take them apart.
toValue|Vue: gives the content of a ref or the result of a function (Vue 3.3).
isProxy|Vue: checks whether the object was made by \`reactive\`, \`readonly\` or their shallow forms.
isReactive|Vue: checks whether the object is reactive.
isReadonly|Vue: checks whether the object is read-only.
shallowRef|Vue: like \`ref\`, but only replacing \`.value\` counts as a change.
triggerRef|Vue: says that the content of a \`shallowRef\` has changed.
customRef|Vue: makes a ref with your own rules for reading and changing.
shallowReactive|Vue: like \`reactive\`, but only for the first level.
shallowReadonly|Vue: like \`readonly\`, but only for the first level.
toRaw|Vue: gives the original object without reactivity.
markRaw|Vue: marks an object so that it never becomes reactive.
effectScope|Vue: collects watchers and computed values, so that you can stop them together.
getCurrentScope|Vue: gives the active effect scope.
onScopeDispose|Vue: runs this function when the effect scope stops.
onMounted|Vue: runs this function when the component is on the page.
onUpdated|Vue: runs this function after a change is shown on the page.
onUnmounted|Vue: runs this function after the component is removed. Stop timers and connections here.
onBeforeMount|Vue: runs this function just before the component comes onto the page.
onBeforeUpdate|Vue: runs this function just before a change is shown.
onBeforeUnmount|Vue: runs this function just before the component is removed.
onErrorCaptured|Vue: runs this function when a component inside this one fails.
onRenderTracked|Vue: for finding mistakes: tells which value the component uses.
onRenderTriggered|Vue: for finding mistakes: tells which change caused an update.
onActivated|Vue: runs this function when \`KeepAlive\` shows the component again.
onDeactivated|Vue: runs this function when \`KeepAlive\` puts the component away.
onServerPrefetch|Vue: loads data before the server creates the page.
provide|Vue: offers a value to all components below this one.
inject|Vue: takes a value that a component above provides. The second argument is used if there is none.
hasInjectionContext|Vue: checks whether \`inject\` can be used here.
useAttrs|Vue: gives the attributes that are not declared as props.
useSlots|Vue: gives the slots that the parent filled.
useModel|Vue: the function behind \`defineModel\`.
useTemplateRef|Vue: gives the element or component with this \`ref\` in the template (Vue 3.5).
useId|Vue: makes an \`id\` that is the same on server and browser (Vue 3.5).
useCssModule|Vue: gives the class names of \`<style module>\`.
nextTick|Vue: waits until the last changes are shown on the page.
defineComponent|Vue: declares a component, with types for TypeScript.
defineAsyncComponent|Vue: loads a component only when it is needed.
defineCustomElement|Vue: makes a custom element for any web page.
createApp|Vue: creates the app. The argument is its main component.
createSSRApp|Vue: creates an app that takes over a page made by the server.
h|Vue: creates an element or component without a template.
mergeProps|Vue: joins several objects of props.
cloneVNode|Vue: copies an element, with more props.
isVNode|Vue: checks whether the value is an element made by Vue.
resolveComponent|Vue: finds a registered component by its name.
resolveDirective|Vue: finds a registered directive by its name.
withDirectives|Vue: adds directives to an element without a template.
withModifiers|Vue: adds modifiers such as \`prevent\` to an event function.
defineProps|Vue: declares the props that the component takes. It is built into \`<script setup>\` and needs no import.
withDefaults|Vue: gives start values for props that are declared with types.
defineEmits|Vue: declares the events that the component sends. It gives the function that sends them.
defineModel|Vue: declares a value that the parent connects with \`v-model\` (Vue 3.4).
defineExpose|Vue: decides what the parent can use through a \`ref\` to this component.
defineOptions|Vue: sets options such as \`name\` or \`inheritAttrs\` in \`<script setup>\` (Vue 3.3).
defineSlots|Vue: gives the types of the slots. It is only for TypeScript (Vue 3.3).
Transition|Vue: animates one element when it appears or disappears.
TransitionGroup|Vue: animates the items of a list.
KeepAlive|Vue: keeps the state of components that are not shown.
Teleport|Vue: shows the content in another place of the page.
Suspense|Vue: shows other content while components inside are still loading.
createRouter|Vue Router: creates the router with all pages.
createWebHistory|Vue Router: uses normal addresses. The server must give the same page for all of them.
createWebHashHistory|Vue Router: keeps the page after a \`#\` in the address. The server needs no settings.
createMemoryHistory|Vue Router: keeps the page only in memory, for tests and servers.
useRouter|Vue Router: gives the router, to change the page with \`push\` or \`replace\`.
useRoute|Vue Router: gives the current page with its \`params\` and \`query\`.
useLink|Vue Router: gives the inner functions of \`RouterLink\`.
onBeforeRouteLeave|Vue Router: runs before the user leaves this page. It can stop that.
onBeforeRouteUpdate|Vue Router: runs before the address changes and the same component stays.
RouterLink|Vue Router: link to another page of the app.
RouterView|Vue Router: place where the current page is shown.
createPinia|Pinia: creates the place for all stores.
defineStore|Pinia: declares a store: state that many components share. The first argument is its unique name.
storeToRefs|Pinia: takes state out of a store as refs, so that it stays reactive.
mapState|Takes state of a store into the \`computed\` option.
mapActions|Takes functions of a store into the \`methods\` option.
`);

/** Names that are common outside Vue too. Without an import, they count only if they are called. */
export const COMMON = new Set(['h', 'watch', 'provide', 'inject', 'ref', 'computed', 'reactive', 'readonly']);

/** Options of a component that is written as an object. */
export const OPTIONS = table(`
data|State of the component. The function gives back an object; its properties are reactive.
props|Values that the component takes from its parent.
computed|Values that are calculated from others and kept until one of them changes.
methods|Functions of the component. Inside, \`this\` is the component.
watch|Functions that run when a value changes.
emits|Events that the component sends.
expose|Names that a parent can use through a \`ref\`.
setup|Start of the component with the Composition API. It gives back what the template can use.
template|Template as text. It needs the version of Vue with the compiler.
render|Function that creates the elements instead of a template.
components|Components that the template can use.
directives|Own directives for the template.
name|Name of the component, for the developer tools and for components that contain themselves.
inheritAttrs|Whether undeclared attributes go to the outer element.
mixins|Objects whose options are added to this component.
extends|Component that this one is based on.
provide|Values for all components below this one.
inject|Values that a component above provides.
beforeCreate|Runs first, before the state exists.
created|Runs when the state is ready, but before the component is on the page.
beforeMount|Runs just before the component comes onto the page.
mounted|Runs when the component is on the page.
beforeUpdate|Runs just before a change is shown.
updated|Runs after a change is shown.
beforeUnmount|Runs just before the component is removed.
unmounted|Runs after the component is removed.
errorCaptured|Runs when a component inside this one fails.
activated|Runs when \`KeepAlive\` shows the component again.
deactivated|Runs when \`KeepAlive\` puts the component away.
serverPrefetch|Loads data before the server creates the page.
`);
/** Options of Vue 2 with a new name in Vue 3. */
export const RENAMED: Record<string, string> = { beforeDestroy: 'beforeUnmount', destroyed: 'unmounted' };

export const DIRECTIVES = table(`
if|Shows the element only when the condition is true. Otherwise it is not on the page at all.
else-if|Shows the element when the conditions before it are false and this one is true.
else|Shows the element when the conditions before it are false.
show|Hides the element with CSS when the condition is false. It stays on the page.
for|Repeats the element for every item.
on|Runs code when an event happens.
bind|Sets an attribute or prop to the value of an expression.
model|Connects a form field or component with a value in both directions.
slot|Content for a slot of the component.
text|Sets the text of the element.
html|Sets the content of the element as HTML.
pre|Vue leaves this element as it is, so \`{{ }}\` is shown as text.
once|Shows the element once and never updates it.
memo|Updates the element only when a value in the list changes.
cloak|Stays on the element until Vue is ready, so that CSS can hide it until then.
`);

export const COMPONENTS = table(`
Transition|Built into Vue: animates one element when it appears or disappears.
TransitionGroup|Built into Vue: animates the items of a list.
KeepAlive|Built into Vue: keeps the state of components that are not shown.
Teleport|Built into Vue: shows the content in another place of the page.
Suspense|Built into Vue: shows the slot \`fallback\` while components inside are still loading. Experimental.
RouterLink|Vue Router: link to another page of the app. It does not load the whole site again.
RouterView|Vue Router: place where the current page is shown.
NuxtLink|Nuxt: link to another page. Nuxt loads that page early.
NuxtPage|Nuxt: place where the current page is shown.
NuxtLayout|Nuxt: frame around the page.
NuxtImg|Nuxt Image: image in the right size and format.
ClientOnly|Nuxt: shows the content only in the browser, not on the server.
`);

export const PROPS: Record<string, Map<string, string>> = {
  Transition: table(`
name|Start of the CSS class names, e.g. \`fade\` for \`fade-enter-active\`.
mode|Order of the two animations. \`out-in\` waits until the old element is gone.
appear|Also animates when the page is first shown.
type|Whether to wait for \`transition\` or \`animation\`.
duration|Length of the animation in milliseconds.
css|\`false\` turns the CSS classes off, for animations with JavaScript.`),
  TransitionGroup: table(`
name|Start of the CSS class names.
tag|Element around the list. Without it there is none.
move-class|CSS class for items that change their place.`),
  KeepAlive: table(`
include|Keeps only components with these names.
exclude|Does not keep components with these names.
max|How many components to keep.`),
  Teleport: table(`
to|Place for the content, as a CSS selector such as \`body\`.
disabled|Leaves the content where it is.
defer|Looks for the place only after the rest is on the page (Vue 3.5).`),
  Suspense: table(`
timeout|Milliseconds until \`fallback\` is shown when the content changes.`),
  RouterLink: table(`
to|Page to open: an address, or an object with \`name\` and \`params\`.
replace|Replaces the current entry in the browser history.
active-class|CSS class when the link belongs to the current page.
exact-active-class|CSS class when the link is exactly the current page.`),
  RouterView: table(`
name|Name of this place, if the page fills several.`),
};

export const KEYS: Record<string, string> = { enter: 'Enter', tab: 'Tab', delete: 'Delete or Backspace', esc: 'Escape', space: 'Space', up: 'Arrow Up', down: 'Arrow Down', left: 'Arrow Left', right: 'Arrow Right' };
export const ON_MODIFIERS = table(`
stop|The event does not go on to the elements around it (\`stopPropagation\`).
prevent|The browser does not do its usual action, such as sending a form (\`preventDefault\`).
self|Only if the event happened on this element itself, not inside it.
capture|Runs before the elements inside get the event.
once|Runs only the first time.
passive|Promises not to stop the scrolling, so that it stays smooth.
middle|Only for the middle mouse button.
ctrl|Only while Ctrl is held.
alt|Only while Alt is held.
shift|Only while Shift is held.
meta|Only while the Windows or Command key is held.
exact|Only if no other key such as Ctrl or Shift is held.
`);
export const MODEL_MODIFIERS = table(`
lazy|Takes the value only when the user leaves the field.
number|Changes the text into a number.
trim|Removes spaces at the start and end.
`);
export const BIND_MODIFIERS = table(`
camel|Changes the name to camelCase.
prop|Sets it as a property of the element.
attr|Sets it as an attribute of the element.
`);

/** Attributes of the blocks in a .vue file. */
export const BLOCKS: Record<string, { text: string; attrs: Map<string, string> }> = {
  script: { text: 'Code of the component.', attrs: table(`
setup|The template can use all names of this block directly. The code runs for each component that is created.
lang|Language of the code. \`ts\` is TypeScript.
src|Takes the code from this file.
generic|Type parameters of the component, for TypeScript.`) },
  template: { text: 'What the component shows on the page.', attrs: table(`
lang|Language of the template, e.g. \`pug\`.
src|Takes the template from this file.`) },
  style: { text: 'CSS of the component.', attrs: table(`
scoped|The CSS applies only to elements of this component.
module|Makes the class names unique. The template gets them as \`$style\`.
lang|Language of the styles, e.g. \`scss\`.
src|Takes the styles from this file.`) },
};
