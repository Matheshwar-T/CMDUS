/** What the JavaScript explainer knows about React and JSX. */
const table = (s: string) => new Map(s.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));

/** Attribute names that React writes in another way than HTML and SVG, from the React sources (MIT). */
const CAMEL = `
accentHeight acceptCharset accessKey alignmentBaseline allowFullScreen allowReorder arabicForm attributeName attributeType autoCapitalize autoComplete autoCorrect
autoFocus autoPlay autoReverse baseFrequency baseProfile baselineShift calcMode capHeight cellPadding cellSpacing charSet clipPath clipPathUnits clipRule colSpan
colorInterpolation colorInterpolationFilters colorProfile colorRendering contentEditable contentScriptType contentStyleType contextMenu controlsList crossOrigin dateTime
diffuseConstant disablePictureInPicture disableRemotePlayback dominantBaseline edgeMode enableBackground encType enterKeyHint externalResourcesRequired fetchPriority
fillOpacity fillRule filterRes filterUnits floodColor floodOpacity fontFamily fontSize fontSizeAdjust fontStretch fontStyle fontVariant fontWeight formAction formEncType
formMethod formNoValidate formTarget frameBorder glyphName glyphOrientationHorizontal glyphOrientationVertical glyphRef gradientTransform gradientUnits horizAdvX
horizOriginX hrefLang httpEquiv imageRendering imageSizes imageSrcSet inputMode itemID itemProp itemRef itemScope itemType kernelMatrix kernelUnitLength keyPoints
keySplines keyTimes lengthAdjust letterSpacing lightingColor limitingConeAngle marginHeight marginWidth markerEnd markerHeight markerMid markerStart markerUnits
markerWidth maskContentUnits maskType maskUnits maxLength mediaGroup minLength noModule noValidate numOctaves overlinePosition overlineThickness paintOrder panose1
pathLength patternContentUnits patternTransform patternUnits playsInline pointerEvents pointsAtX pointsAtY pointsAtZ popoverTarget popoverTargetAction preserveAlpha
preserveAspectRatio primitiveUnits radioGroup readOnly refX refY referrerPolicy renderingIntent repeatCount repeatDur requiredExtensions requiredFeatures rowSpan
shapeRendering specularConstant specularExponent spellCheck spreadMethod srcDoc srcLang srcSet startOffset stdDeviation stitchTiles stopColor stopOpacity
strikethroughPosition strikethroughThickness strokeDasharray strokeDashoffset strokeLinecap strokeLinejoin strokeMiterlimit strokeOpacity strokeWidth surfaceScale
systemLanguage tabIndex tableValues targetX targetY textAnchor textDecoration textLength textRendering transformOrigin underlinePosition underlineThickness unicodeBidi
unicodeRange unitsPerEm useMap vAlphabetic vHanging vIdeographic vMathematical vectorEffect vertAdvY vertOriginX vertOriginY viewBox viewTarget wordSpacing writingMode
xChannelSelector xHeight xlinkActuate xlinkArcrole xlinkHref xlinkRole xlinkShow xlinkTitle xlinkType xmlBase xmlLang xmlSpace xmlnsXlink yChannelSelector zoomAndPan
`.trim().split(/\s+/);
/** HTML or SVG name → name in JSX. */
const PROPS = new Map<string, string>([['class', 'className'], ['for', 'htmlFor'], ['classname', 'className'], ['htmlfor', 'htmlFor']]);
for (const c of CAMEL) { PROPS.set(c.toLowerCase(), c); PROPS.set(c.replace(/[A-Z]/g, x => `-${x.toLowerCase()}`), c); }

/** Name of the attribute in JSX, or undefined when it is already right or not known. */
export function jsxName(name: string): string | undefined {
  if (/^(aria|data)-/i.test(name)) return undefined;
  if (/^(xlink|xml|xmlns):[a-z]+$/i.test(name)) return name.replace(/:(.)/, (_, c: string) => c.toUpperCase());
  const event = /^on[a-z]+$/i.test(name) ? EVENT_NAMES.get(name.toLowerCase()) : undefined;
  const right = event ?? PROPS.get(name) ?? PROPS.get(name.toLowerCase());
  return right === name ? undefined : right;
}

export const EVENTS = table(`
onClick|Runs when the element is clicked, or activated with the keyboard.
onDoubleClick|Runs on a double click.
onChange|Runs at every change of the field. In HTML, the event for that is \`input\`.
onInput|Runs at every change of the field.
onSubmit|Runs when the form is sent. Without \`event.preventDefault()\` the browser loads the page again.
onReset|Runs when the form is reset.
onInvalid|Runs when a field has a value that is not allowed.
onFocus|Runs when the element or something inside it gets the focus.
onBlur|Runs when the element or something inside it loses the focus.
onKeyDown|Runs when a key is pressed.
onKeyUp|Runs when a key is released.
onKeyPress|Old event for keys. Use \`onKeyDown\`.
onMouseDown|Runs when a mouse button is pressed.
onMouseUp|Runs when a mouse button is released.
onMouseMove|Runs when the mouse moves over the element.
onMouseEnter|Runs when the mouse comes over the element.
onMouseLeave|Runs when the mouse leaves the element.
onMouseOver|Runs when the mouse comes over the element or something inside it.
onMouseOut|Runs when the mouse leaves the element or something inside it.
onContextMenu|Runs when the context menu is about to open.
onPointerDown|Runs when a finger, pen or mouse button is pressed.
onPointerMove|Runs when a finger, pen or the mouse moves.
onPointerUp|Runs when a finger, pen or mouse button is released.
onTouchStart|Runs when a finger touches the element.
onTouchMove|Runs when the finger moves.
onTouchEnd|Runs when the finger leaves the screen.
onWheel|Runs when the mouse wheel turns.
onScroll|Runs when the element is scrolled.
onDragStart|Runs when dragging starts.
onDragOver|Runs while something is dragged over the element.
onDragEnd|Runs when dragging ends.
onDrop|Runs when something is dropped here.
onCopy|Runs when something is copied.
onCut|Runs when something is cut.
onPaste|Runs when something is pasted.
onLoad|Runs when the element has loaded.
onError|Runs when loading fails.
onPlay|Runs when playing starts.
onPause|Runs when playing stops for now.
onEnded|Runs when playing is over.
onTimeUpdate|Runs while the time of the audio or video changes.
onToggle|Runs when the element opens or closes.
onSelect|Runs when text in the field is selected.
onAnimationEnd|Runs when a CSS animation is over.
onTransitionEnd|Runs when a CSS transition is over.
`);
const EVENT_NAMES = new Map([...EVENTS.keys()].map(k => [k.toLowerCase(), k]));
EVENT_NAMES.set('ondblclick', 'onDoubleClick');

/** Attributes with a special meaning in React. */
export const SPECIAL = table(`
key|Tells React which item of a list this is. It must be unique among its neighbors and stay the same. The component does not get it.
ref|Gives access to the element on the page, usually with \`useRef\`.
className|CSS classes. JSX uses this name because \`class\` is a word of JavaScript.
htmlFor|The \`id\` of the field that this label belongs to. In HTML it is called \`for\`.
style|CSS as an object, with names such as \`backgroundColor\`. The outer braces hold JavaScript, the inner ones are the object.
children|The content between the opening and closing tag.
dangerouslySetInnerHTML|Writes HTML text into the page without checking it.
defaultValue|Start value of the field. After that the browser keeps the value, not React.
defaultChecked|Whether the field is checked at the start. After that the browser keeps the state, not React.
suppressHydrationWarning|Hides the warning when server and browser show different content.
suppressContentEditableWarning|Hides the warning about \`contentEditable\` with children.
`);

export const HOOKS = table(`
useState|React hook: keeps a value between renders. It gives the value and a function that changes it. The argument is the start value.
useReducer|React hook: keeps state that a reducer function changes. It gives the state and a function that sends actions.
useEffect|React hook: runs code after rendering, to work with things outside React, such as a timer or connection. A returned function cleans up.
useLayoutEffect|React hook: like \`useEffect\`, but runs before the browser draws. It can make the page slow.
useInsertionEffect|React hook for CSS libraries: runs before other effects.
useEffectEvent|React hook: a function for effects that always sees the newest values, but does not start the effect again (React 19.2).
useContext|React hook: reads a value from the nearest provider above this component.
useRef|React hook: keeps a value in \`.current\`. Changing it does not render again. Often used for an element on the page.
useImperativeHandle|React hook: decides what a parent gets through \`ref\`.
useMemo|React hook: keeps a result and calculates it again only when something in the list changes.
useCallback|React hook: keeps the same function until something in the list changes.
useTransition|React hook: marks changes as less urgent, so that the page stays quick. It gives a flag and a function.
useDeferredValue|React hook: gives an older value for a moment while the newer one is prepared.
useId|React hook: makes an \`id\` that is the same on server and browser. Not for keys in lists.
useDebugValue|React hook: shows a value in the developer tools.
useSyncExternalStore|React hook: reads data that is kept outside React and follows its changes.
useActionState|React hook: keeps the result of a form action, and shows whether it is still running (React 19).
useOptimistic|React hook: shows an expected result until the real one arrives (React 19).
useFormStatus|React hook: tells whether the form around it is being sent (React 19).
use|Reads a promise or context while rendering. Unlike hooks, it may stand in a condition (React 19).
`);

/** Other names that react and react-dom export. */
export const API = table(`
memo|Skips rendering when the props are the same as before.
lazy|Loads a component only when it is shown. Needs \`Suspense\` around it.
createContext|Makes a context: a value for all components below, without passing it along.
forwardRef|Passes \`ref\` to the component. Not needed since React 19, where \`ref\` is a normal prop.
createElement|Creates an element. JSX is the short form of this.
cloneElement|Copies an element with other props.
createRef|Makes a ref in a class component.
isValidElement|Checks whether the value is a React element.
startTransition|Marks changes as less urgent.
cache|Keeps the result of a function for the current request. Only for Server Components.
act|For tests: waits until all changes are on the page.
createRoot|Makes the place on the page that React fills.
hydrateRoot|Connects React with HTML that a server created.
createPortal|Shows the content in another place of the page.
flushSync|Applies the changes at once. It can make the page slow.
Fragment|Groups elements without adding one to the page.
Suspense|Shows \`fallback\` while the content is still loading.
StrictMode|Finds mistakes during development, for example by rendering twice.
Profiler|Measures how long rendering takes.
Activity|Hides content but keeps its state (React 19.2).
Children|Tools for the content that a component gets.
Component|Parent class for components in the old class style.
PureComponent|Like Component, but skips rendering when nothing changed.
React|The React library.
ReactDOM|The part of React for web pages.
`);

export const DIRECTIVES = table(`
use client|This file and what it imports also run in the browser. Needed for state, effects and events in apps with Server Components.
use server|The functions here run on the server, and the browser can call them. Check their input and who calls them.
use memo|The React Compiler optimizes this function.
use no memo|The React Compiler leaves this function as it is.
`);

export const FROM_REACT = /^react(-dom)?(\/.*)?$/;
export const isHook = (name: string) => /^use([A-Z].*)?$/.test(name);
export const isComponent = (name: string) => /^[A-Z]/.test(name);

/** JSX outside HTML: a component, a fragment, or an attribute with braces. */
export function looksLikeJsx(src: string): boolean {
  src = src.slice(0, 4000);
  if (/^\s*<(>|[A-Z][\w.]*[\s/>])/.test(src)) return !/^\s*<[A-Z]+[\s/>]/.test(src);
  return /^\s*<[a-z]/.test(src) && /<[a-z][^<>]*\s(className|htmlFor|on[A-Z]\w+|[\w-]+=\{)/.test(src)
    || /^\s*(const|let|function|export|import)\b/.test(src) && /(return|=>|\()\s*\(?\s*<([A-Za-z][\w.]*[\s/>]|>)/.test(src) && /<\/|\/>/.test(src)
    || /^\s*(ReactDOM\.\w+|createRoot|hydrateRoot)\(/.test(src)
    || /^\s*['"]use (client|server)['"]/.test(src);
}
