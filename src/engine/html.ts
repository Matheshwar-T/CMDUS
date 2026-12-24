/** Explains HTML: tags, attributes, character references and embedded CSS. Element and attribute names follow the WHATWG HTML standard. */
import { Builder, code, type Out } from './builder';
import { decodeEntity } from './entities';
import type { SyntaxNode } from './types';

const table = (s: string) => new Map(s.trim().split('\n').map(l => { const [k, ...v] = l.split('|'); return [k, v.join('|')]; }));

export const ELEMENTS = table(`
a|Link to another page, file or place on this page.
abbr|Abbreviation. The title attribute can give the full form.
address|Contact information for the page or article.
area|Clickable area of an image map.
article|Content that makes sense on its own, such as a post.
aside|Side content, such as a sidebar.
audio|Sound player.
b|Text that stands out, without extra importance.
base|Base address for all relative links on the page.
bdi|Text whose direction is kept separate from the text around it.
bdo|Text with a forced direction.
blockquote|Longer quote from another source.
body|Visible content of the page.
br|Line break.
button|Button.
canvas|Area that scripts can draw on.
caption|Title of a table.
cite|Title of a work, such as a book.
code|Computer code.
col|Column of a table.
colgroup|Group of table columns.
data|Content with a value for machines.
datalist|Suggestions for an input field.
dd|Description of a term in a description list.
del|Text that was removed.
details|Section that the user can open and close.
dfn|Term that is defined here.
dialog|Dialog box.
div|General block without a meaning of its own.
dl|List of terms and descriptions.
dt|Term in a description list.
em|Text with stress.
embed|External content in the page.
fieldset|Group of form fields.
figcaption|Caption of a figure.
figure|Image, code or similar, with an optional caption.
footer|Footer of the page or section.
form|Form that sends data.
h1|Main heading.
h2|Heading, level 2.
h3|Heading, level 3.
h4|Heading, level 4.
h5|Heading, level 5.
h6|Heading, level 6.
head|Information about the page that is not part of its content.
header|Introduction of the page or section.
hgroup|Heading together with its subtitle.
hr|Change of topic, usually shown as a line.
html|Root of the page.
i|Text in another voice, such as a foreign word.
iframe|Another page shown inside this one.
img|Image.
input|Form field. The type attribute decides which kind.
ins|Text that was added.
kbd|Key or other user input.
label|Label of a form field.
legend|Title of a fieldset.
li|List item.
link|Connects the page to another file, such as a style sheet.
main|Main content of the page.
map|Image map with clickable areas.
mark|Highlighted text.
menu|List of commands.
meta|Information about the page.
meter|Gauge for a value in a known range.
nav|Navigation links.
noscript|Content for browsers without scripts.
object|External content in the page.
ol|Numbered list.
optgroup|Group of options.
option|Choice in a list.
output|Result of a calculation.
p|Paragraph.
picture|Image with several versions to choose from.
pre|Text that keeps its spaces and line breaks.
progress|Progress bar.
q|Short quote.
rp|Parenthesis for browsers without ruby support.
rt|Pronunciation above a character.
ruby|Characters with their pronunciation.
s|Text that is no longer correct.
samp|Output of a program.
script|Script, usually JavaScript.
search|Search or filter controls.
section|Section with a topic, usually with a heading.
select|List to choose from.
selectedcontent|Shows the chosen option in a select button.
slot|Place in a web component that is filled from outside.
small|Side note or small print.
source|One version of an image, video or sound.
span|General piece of text without a meaning of its own.
strong|Important text.
style|CSS for this page.
sub|Subscript.
summary|Title of a details section. A click opens the section.
sup|Superscript.
table|Table.
tbody|Body rows of a table.
td|Table cell.
template|HTML that is not shown until a script uses it.
textarea|Text field with several lines.
tfoot|Footer rows of a table.
th|Header cell of a table.
thead|Header rows of a table.
time|Date or time.
title|Title of the page, shown in the browser tab.
tr|Table row.
track|Subtitles for a video or sound.
u|Text with a mark, such as a misspelled word.
ul|List without numbers.
var|Variable.
video|Video player.
wbr|Place where a long word may break.
svg|Drawing in SVG.
math|Formula in MathML.
`);

/** Obsolete elements and what the standard suggests. */
export const OBSOLETE = table(`
acronym|\`<abbr>\`
applet|\`<embed>\` or \`<object>\`
basefont|CSS
bgsound|\`<audio>\`
big|CSS
blink|CSS
center|CSS
dir|\`<ul>\`
font|CSS
frame|\`<iframe>\` and CSS
frameset|\`<iframe>\` and CSS
isindex|a form with a text field
keygen|the Web Cryptography API
listing|\`<pre>\` and \`<code>\`
marquee|CSS
menuitem|a script for the contextmenu event
multicol|CSS
nextid|GUIDs
nobr|CSS
noembed|\`<object>\`
noframes|\`<iframe>\` and CSS
param|the data attribute of \`<object>\`
plaintext|\`<pre>\`
rb|\`<ruby>\`
rtc|\`<ruby>\`
spacer|CSS
strike|\`<del>\` or \`<s>\`
tt|\`<code>\`, \`<kbd>\` or \`<samp>\`
xmp|\`<pre>\` and \`<code>\`
`);

export const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
/** The end tag of these may be left out. */
const OPTIONAL_END = new Set('html head body li dt dd p rt rp optgroup option colgroup caption thead tbody tfoot tr td th'.split(' '));
export const CLOSES_P = new Set('address article aside blockquote details dialog div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr main menu nav ol p pre search section table ul'.split(' '));
/** A start tag ends these open elements when they are innermost. */
export const ENDS: Record<string, string[]> = {
  li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], tr: ['td', 'th', 'tr', 'colgroup', 'caption'], td: ['td', 'th'], th: ['td', 'th'], option: ['option'], optgroup: ['option', 'optgroup'],
  thead: ['colgroup', 'caption'], tbody: ['td', 'th', 'tr', 'tbody', 'thead', 'colgroup', 'caption'], tfoot: ['td', 'th', 'tr', 'tbody', 'thead', 'colgroup', 'caption'], body: ['head'], rt: ['rt', 'rp'], rp: ['rt', 'rp'],
};

/** `name|elements|text`; `*` means every element. A name can have several lines. */
const ATTR_DATA = `
accesskey|*|Keyboard shortcut for this element.
autocapitalize|*|How a touch keyboard capitalizes text.
autocorrect|*|Turns automatic correction on or off.
autofocus|*|Gets the focus when the page or dialog opens.
class|*|Class names, for CSS and scripts. Spaces separate them.
contenteditable|*|Whether the user can edit the content.
customelementregistry|*|Leaves the choice of the custom element registry open.
dir|*|Text direction: \`ltr\`, \`rtl\` or \`auto\`.
draggable|*|Whether the user can drag the element.
enterkeyhint|*|Label of the Enter key on a touch keyboard.
headingoffset|*|Raises the level of the headings inside by this number.
headingreset|*|Heading levels inside ignore offsets from outside.
hidden|*|Hides the element.
id|*|Unique name of the element, for links, labels, CSS and scripts.
inert|*|The user cannot click or focus anything inside.
inputmode|*|Kind of touch keyboard to show.
is|*|Name of the custom element that extends this one.
itemid|*|Global identifier of a microdata item.
itemprop|*|Name of a microdata property.
itemref|*|Other elements with properties of this microdata item.
itemscope|*|Starts a microdata item.
itemtype|*|Type of the microdata item.
lang|*|Language of the content, e.g. \`en\`.
nonce|*|One-time code that a content security policy checks.
popover|*|Shows the element above the page when a button opens it.
role|*|ARIA role: what the element is for assistive technology.
slot|*|Name of the web component slot to fill.
spellcheck|*|Whether the browser checks the spelling.
style|*|CSS for this element only.
tabindex|*|Order with the Tab key. \`0\` makes it focusable, \`-1\` only from scripts.
title|*|Extra information, usually shown as a tooltip.
translate|*|Whether translation tools may translate the text.
writingsuggestions|*|Whether the browser may offer writing suggestions.
abbr|th|Short form of the header.
accept|input|File types that the user can choose.
accept-charset|form|Character encoding of the sent data.
action|form|Address that receives the form data.
allow|iframe|Features that the inner page may use, such as the camera.
allowfullscreen|iframe|The inner page may use the full screen.
alpha|input|The user can set the transparency of the color.
alt|area img input|Text that replaces the image, for screen readers or when it does not load.
as|link|Kind of file that is loaded early.
async|script|Loads the script in parallel and runs it as soon as it is ready.
autocomplete|form input select textarea|Whether, or with what, the browser fills in the field.
autoplay|audio video|Starts to play on its own. Many browsers require \`muted\` too.
blocking|link script style|What waits until this file is loaded.
charset|meta|Character encoding of the page. It must be \`utf-8\`.
checked|input|The box is checked at the start.
cite|blockquote del ins q|Address of the source or explanation.
closedby|dialog|Which user actions close the dialog.
color|link|Color for a mask icon.
colorspace|input|Color space of the color field.
cols|textarea|Width in characters.
colspan|td th|Number of columns that the cell covers.
command|button|Action to run on the element in \`commandfor\`.
commandfor|button|The id of the element that the button controls.
content|meta|Value that belongs to the name.
controls|audio video img|Shows the playback controls.
coords|area|Coordinates of the area.
crossorigin|audio img link script video|How to load the file from another site.
data|object|Address of the content.
datetime|del ins time|Date or time in a form that machines can read.
decoding|img|Whether other content waits until the image is decoded.
default|track|Use this track unless the user chooses another.
defer|script|Loads the script in parallel and runs it after the page is read.
dirname|input textarea|Also sends the text direction, under this name.
disabled|button input optgroup option select textarea fieldset link|Turns the element off. A disabled field is not sent.
download|a area|Downloads the file instead of opening it. The value is the file name.
enctype|form|How the data is packed. Files need \`multipart/form-data\`.
fetchpriority|img link script|How important it is to load this early.
for|label|The id of the field that the label belongs to.
for|output|The ids of the fields used in the calculation.
for|template|Name of the place that the template fills.
form|button fieldset input object output select textarea|The id of the form that the field belongs to.
formaction|button input|Sends the form to this address instead.
formenctype|button input|Packs the form data in this way instead.
formmethod|button input|Sends the form with this method instead.
formnovalidate|button input|Sends the form without checking the fields.
formtarget|button input|Opens the answer in this place instead.
headers|td th|The ids of the header cells for this cell.
height|canvas embed iframe img input object source video|Height in pixels.
high|meter|Values above this are high.
href|a area|Address that the link opens.
href|link|Address of the file.
href|base|Base address.
hreflang|a link|Language of the linked page.
http-equiv|meta|Instruction for the browser, like an HTTP header.
imagesizes|link|Sizes of the image that is loaded early.
imagesrcset|link|Versions of the image that is loaded early.
integrity|link script|Checksum. The browser rejects a file that does not match.
ismap|img|Sends the click position to the server.
kind|track|Kind of text track.
label|optgroup option track|Text that the user sees.
list|input|The id of a \`<datalist>\` with suggestions.
loading|iframe img audio video|\`lazy\` waits with loading until the element is near the visible area.
loop|audio video|Starts again at the end.
low|meter|Values below this are low.
max|input meter progress|Largest value.
maxlength|input textarea|Largest number of characters.
media|link meta source style|Use this only when the media query matches.
method|form|\`get\` puts the data in the address, \`post\` in the request body, \`dialog\` closes the dialog.
min|input meter|Smallest value.
minlength|input textarea|Smallest number of characters.
multiple|input select|More than one value can be chosen.
muted|audio video|Starts without sound.
name|button fieldset input output select textarea|Name under which the value is sent. Without it the field is not sent.
name|details|Only one section with the same name is open at a time.
name|form iframe object|Name for scripts and links.
name|map|Name that \`usemap\` refers to.
name|meta|Kind of information.
name|slot|Name of the slot.
nomodule|script|Runs only in old browsers without module support.
novalidate|form|Sends the form without checking the fields.
open|details|The section is open.
open|dialog|The dialog is visible.
optimum|meter|Best value.
pattern|input|Regular expression that the whole value must match.
ping|a area|Addresses that are told about a click. Used for tracking.
placeholder|input textarea|Hint in the empty field. It does not replace a label.
playsinline|video|Plays in the page instead of full screen.
popovertarget|button input|The id of the popover that the button controls.
popovertargetaction|button input|Whether the button shows, hides or toggles the popover.
poster|video|Image to show before the video starts.
preload|audio video|How much to load before the user starts to play.
readonly|input textarea|The user cannot change the value, but it is sent.
referrerpolicy|a area iframe img link script|How much of the page address is sent to the other site.
rel|a area link form|How the other page or file relates to this page.
required|input select textarea|The form cannot be sent while this is empty.
reversed|ol|Counts down.
rows|textarea|Height in lines.
rowspan|td th|Number of rows that the cell covers.
sandbox|iframe|Restricts the inner page. The value lists what is allowed again.
scope|th|Whether the header is for a row or a column.
selected|option|This option is chosen at the start.
shadowrootclonable|template|The shadow root is copied with its element.
shadowrootcustomelementregistry|template|The shadow root uses its own custom element registry.
shadowrootdelegatesfocus|template|Focus goes to the first field inside.
shadowrootmode|template|Creates a shadow root; \`open\` lets scripts reach it.
shadowrootserializable|template|Scripts can read the shadow root as HTML.
shadowrootslotassignment|template|How slots are filled.
shape|area|Shape of the area.
size|input select|Width of the field, or number of visible rows.
sizes|link|Sizes of the icon.
sizes|img source|Width of the image on the page, so the browser can choose a version.
span|col colgroup|Number of columns.
src|audio embed iframe img input script source track video|Address of the file.
srcdoc|iframe|HTML of the inner page.
srclang|track|Language of the track.
srcset|img source|Versions of the image for different sizes or screens.
start|ol|First number.
step|input|Step between allowed values.
switch|input|Shows the checkbox as a switch.
target|a area base form|Where to open the result. \`_blank\` means a new tab.
type|a link embed object source|Media type of the file.
type|button|What the button does. Without it, a button in a form sends the form.
type|input|Kind of field.
type|ol|Kind of numbers.
type|script|\`module\` for a JavaScript module. Without it, a normal script.
usemap|img|The image map to use, e.g. \`#map\`.
value|button option|Value that is sent.
value|input|Value at the start.
value|data|Value for machines.
value|li|Number of this item.
value|meter progress|Current value.
width|canvas embed iframe img input object source video|Width in pixels.
wrap|textarea|Whether line breaks from wrapping are sent.
`;
interface Attr { on: Set<string>; text: string }
export const ATTRS = new Map<string, Attr[]>();
for (const l of ATTR_DATA.trim().split('\n')) {
  const [name, on, ...text] = l.split('|');
  ATTRS.set(name, [...(ATTRS.get(name) ?? []), { on: new Set(on.split(' ')), text: text.join('|') }]);
}

/** Meanings of fixed values, by `element attribute` or `attribute`. */
const VALUES: Record<string, Record<string, string>> = {
  'input type': {
    text: 'One line of text.', password: 'Password; the text is hidden on the screen.', email: 'E-mail address.', url: 'Web address.', tel: 'Phone number.', search: 'Search text.', number: 'Number.', range: 'Slider.',
    date: 'Date.', time: 'Time.', 'datetime-local': 'Date and time without a time zone.', month: 'Month and year.', week: 'Week and year.', color: 'Color.', checkbox: 'Box to check.', radio: 'One choice from a group with the same name.',
    file: 'File from the device.', submit: 'Button that sends the form.', image: 'Image that sends the form.', reset: 'Button that resets the form.', button: 'Button without an action of its own.', hidden: 'Not shown, but sent.',
  },
  'button type': { submit: 'Sends the form.', reset: 'Resets the form.', button: 'Does nothing without a script.' },
  'script type': { module: 'JavaScript module. It runs after the page is read.', importmap: 'Map of names for module imports.', speculationrules: 'Pages to load in advance.', 'application/ld+json': 'Data for search engines. It does not run.', 'application/json': 'Data. It does not run.' },
  target: { _blank: 'New tab or window.', _self: 'Same place.', _parent: 'Page around this one.', _top: 'Whole window.' },
  method: { get: 'Puts the data in the address. For searches.', post: 'Sends the data in the request body.', dialog: 'Closes the dialog.' },
  loading: { lazy: 'Loads when it is near the visible area.', eager: 'Loads at once.' },
  rel: {
    stylesheet: 'Style sheet.', icon: 'Icon of the page.', preload: 'Loads the file early.', modulepreload: 'Loads a module early.', preconnect: 'Connects to the site early.', 'dns-prefetch': 'Looks up the site name early.', prefetch: 'Loads a file for the next page.',
    canonical: 'Preferred address of this page.', alternate: 'Other version of this page.', manifest: 'Web app manifest.', noopener: 'The new page cannot control this one.', noreferrer: 'Hides this page address from the other site.', nofollow: 'Not recommended by this site; for search engines.',
    external: 'Link to another site.', author: 'About the author.', license: 'License.', next: 'Next page in a series.', prev: 'Previous page in a series.', help: 'Help page.', search: 'Search page.', tag: 'Tag for this page.', bookmark: 'Permanent link.', me: 'Profile of the same person.',
  },
  scope: { row: 'Header of a row.', col: 'Header of a column.', rowgroup: 'Header of a group of rows.', colgroup: 'Header of a group of columns.' },
  'meta name': { viewport: 'How the page fits the screen of a phone.', description: 'Short summary for search engines.', author: 'Author.', robots: 'Rules for search engines.', 'theme-color': 'Color of the browser around the page.', 'color-scheme': 'Color schemes that the page supports.', referrer: 'How much of the page address is sent to other sites.', generator: 'Program that created the page.', 'application-name': 'Name of the web app.' },
};
const URLS = new Set(['href', 'src', 'action', 'formaction', 'poster', 'data', 'cite']);
/** Attributes that are either present or not. */
export const BOOLEAN = new Set('allowfullscreen alpha async autofocus autoplay checked controls default defer disabled formnovalidate headingreset inert ismap itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected switch'.split(' '));

const EVENTS: Record<string, string> = {
  click: 'the user clicks', dblclick: 'the user double-clicks', input: 'the value changes while typing', change: 'the value is changed', submit: 'the form is sent', load: 'loading is done', error: 'loading fails', focus: 'the element gets the focus', blur: 'the element loses the focus',
  keydown: 'a key is pressed', keyup: 'a key is released', mouseover: 'the pointer moves onto the element', mouseout: 'the pointer leaves the element', scroll: 'the user scrolls', resize: 'the window size changes', toggle: 'the element opens or closes', close: 'the dialog closes',
};

export function attrText(el: string, name: string): { text: string; known: boolean; wrong?: boolean } {
  const list = ATTRS.get(name);
  const hit = list?.find(a => a.on.has('*') || a.on.has(el));
  if (hit) return { text: hit.text, known: true };
  if (name.startsWith('data-') && name.length > 5) return { text: `Your own data for scripts. In JavaScript: ${code(`dataset.${name.slice(5).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())}`)}.`, known: true };
  if (name.startsWith('aria-') && name.length > 5) return { text: 'ARIA attribute: tells assistive technology about the state or purpose of the element.', known: true };
  if (/^on[a-z]+$/.test(name)) return { text: `Runs this JavaScript when ${EVENTS[name.slice(2)] ?? `the ${code(name.slice(2))} event happens`}.`, known: !!EVENTS[name.slice(2)] };
  if (list && ELEMENTS.has(el)) return { text: `The standard does not define ${code(name)} for ${code(`<${el}>`)}.`, known: false, wrong: true };
  return { text: `Attribute ${code(name)}. It is not part of the HTML standard; a library or framework may use it.`, known: false };
}

const SPACE = /[\t\n\f\r ]/;

/** Copies the nodes of a piece of CSS into this tree. */
function embedCss(b: Builder, from: number, text: string, css: (s: string) => Out, parent?: SyntaxNode) {
  const r = css(text);
  const move = (n: SyntaxNode, top: boolean): SyntaxNode => ({ ...n, id: `c${from}-${n.id}`, start: n.start + from, end: n.end + from, parent: top ? parent?.id : n.parent && `c${from}-${n.parent}`, children: n.children.map(c => move(c, false)) });
  for (const n of r.nodes) (parent ? parent.children : b.nodes).push(move(n, true));
  for (const d of r.diagnostics) b.diagnostics.push({ ...d, start: d.start + from, end: d.end + from });
}

export function references(b: Builder, start: number, end: number, parent: SyntaxNode) {
  for (const m of b.src.slice(start, end).matchAll(/&(?:#\d+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/g)) {
    const ch = decodeEntity(m[0]);
    const cp = ch ? `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}` : '';
    const s = start + m.index;
    const text = !ch ? `Character reference ${code(m[0])}.` : m[0] === '&nbsp;' ? 'Space where the line does not break.' : /[\p{Z}\p{C}]/u.test(ch) ? `The invisible character ${cp}.` : `The character ${ch} (${cp}).`;
    b.add('substitution', s, s + m[0].length, text, parent, ch ? 'verified' : 'structural');
  }
}

/** Reads the attributes after a tag name; returns the index after `>`, or -1. */
function attributes(b: Builder, el: string, from: number, tag: SyntaxNode, foreign: boolean, css: (s: string) => Out, ids: Set<string>): { end: number; names: Map<string, string | null>; selfClosing: boolean } {
  const { src } = b;
  const names = new Map<string, string | null>();
  let i = from;
  for (;;) {
    while (i < src.length && SPACE.test(src[i])) i++;
    if (i >= src.length) return { end: -1, names, selfClosing: false };
    if (src[i] === '>') return { end: i + 1, names, selfClosing: false };
    if (src[i] === '/') { if (src[i + 1] === '>') return { end: i + 2, names, selfClosing: true }; i++; continue; }
    const start = i++;
    while (i < src.length && !/[\t\n\f\r />=]/.test(src[i])) i++;
    const raw = src.slice(start, i);
    const name = raw.toLowerCase();
    let k = i;
    while (k < src.length && SPACE.test(src[k])) k++;
    let value: string | null = null, vs = i, ve = i, stop = i;
    if (src[k] === '=') {
      k++;
      while (k < src.length && SPACE.test(src[k])) k++;
      if (src[k] === '"' || src[k] === "'") {
        const q = src.indexOf(src[k], k + 1);
        if (q < 0) { b.error('The attribute value has no closing quote.', k, src.length); vs = k + 1; ve = stop = src.length; } else { vs = k + 1; ve = q; stop = q + 1; }
      } else { vs = k; while (k < src.length && !/[\t\n\f\r >]/.test(src[k])) k++; ve = stop = k; }
      value = src.slice(vs, ve);
    }
    i = stop;
    const { text, known, wrong } = foreign ? { text: attrText('', name).known ? attrText('', name).text : `Attribute ${code(raw)}.`, known: false, wrong: false } : attrText(el, name);
    const n = b.add('option', start, stop, text, tag, known ? 'verified' : 'structural')!;
    if (names.has(name)) b.error(`${code(name)} is given twice. Browsers use the first one.`, start, stop);
    else names.set(name, value);
    if (wrong) b.warn(text, start, stop);
    if (value === null) continue;
    if (!foreign && BOOLEAN.has(name) && /^(false|no|0|off)$/i.test(value)) b.warn(`${code(name)} is on whenever it is present, also with ${code(value)}. Remove the attribute to turn it off.`, start, stop);
    if (name === 'id' && value) { if (ids.has(value)) b.error(`The id ${code(value)} is used twice. An id must be unique.`, start, stop); ids.add(value); }
    if (!value.trim()) continue;
    if (name === 'style' && !value.includes('&')) { embedCss(b, vs, value, s => { const r = css(`${s};`); return { nodes: r.nodes, diagnostics: r.diagnostics.map(d => ({ ...d, end: Math.min(d.end, s.length) })) }; }, n); continue; }
    const meanings = VALUES[`${el} ${name}`] ?? VALUES[name];
    if (meanings && !foreign) {
      let hit = false;
      for (const m of value.matchAll(/[^\t\n\f\r ]+/g)) if (Object.hasOwn(meanings, m[0].toLowerCase())) { b.add('option-value', vs + m.index, vs + m.index + m[0].length, meanings[m[0].toLowerCase()], n); hit = true; }
      if (hit) continue;
    }
    if (URLS.has(name) && /^\s*javascript:/i.test(value)) b.warn('This address runs JavaScript. Use a button with a script instead.', vs, ve);
    const v = b.add(URLS.has(name) ? 'url' : 'option-value', vs, ve, `Value of ${code(raw)}.`, n);
    if (v) references(b, vs, ve, v);
  }
}

export function html(src: string, css: (s: string) => Out): Out {
  const b = new Builder(src);
  const open: { name: string; start: number; end: number }[] = [];
  const ids = new Set<string>();
  let foreign = 0;
  const pop = () => { const o = open.pop()!; if (o.name === 'svg' || o.name === 'math') foreign--; return o; };
  const about = (name: string) => ELEMENTS.get(name) ?? (name.includes('-') ? 'Custom element. A script defines what it does.' : undefined);
  let i = 0;
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const e = src.indexOf('-->', i + 4);
      if (e < 0) b.error('The comment has no `-->`.', i, src.length);
      const stop = e < 0 ? src.length : e + 3;
      b.add('comment', i, stop, 'Comment. The browser does not show it, but visitors can read it in the source.');
      i = stop;
      continue;
    }
    const decl = /^<!doctype[^>]*>?/i.exec(src.slice(i, i + 300));
    if (decl) {
      const modern = /^<!doctype\s+html\s*>$/i.test(decl[0]);
      b.add('clause', i, i + decl[0].length, modern ? 'Marks the file as modern HTML. Without it, browsers imitate old ones.' : 'Document type of an old HTML version. Today it is `<!DOCTYPE html>`.');
      i += decl[0].length;
      continue;
    }
    const m = /^<(\/?)([A-Za-z][^\t\n\f\r />]*)/.exec(src.slice(i, i + 200));
    if (!m) {
      let e = i + 1;
      while (e < src.length && !(src[e] === '<' && /[A-Za-z/!]/.test(src[e + 1] ?? ''))) e++;
      const text = src.slice(i, e);
      const n = b.add('string', i, e, 'Text.');
      if (n) references(b, i, e, n);
      for (const lt of text.matchAll(/</g)) b.warn('Write `&lt;` for a `<` in the text.', i + lt.index, i + lt.index + 1);
      i = e;
      continue;
    }
    const name = m[2].toLowerCase();
    if (m[1]) {
      const gt = src.indexOf('>', i);
      const stop = gt < 0 ? src.length : gt + 1;
      if (gt < 0) b.error('The tag has no `>`.', i, stop);
      b.add('keyword', i, stop, `End of ${code(`<${name}>`)}.`);
      let k = open.length - 1;
      while (k >= 0 && open[k].name !== name) k--;
      if (VOID.has(name)) b.error(`${code(`<${name}>`)} has no end tag.`, i, stop);
      else if (k < 0) b.error(`There is no open ${code(`<${name}>`)} here.${name === 'p' ? ' A block such as `<div>` or `<ul>` ends the paragraph before it.' : ''}`, i, stop);
      else {
        while (open.length > k + 1) { const o = pop(); if (!OPTIONAL_END.has(o.name)) b.error(`${code(`<${o.name}>`)} is not closed before ${code(`</${name}>`)}.`, o.start, o.end); }
        pop();
      }
      i = stop;
      continue;
    }
    const inForeign = foreign > 0;
    const old = OBSOLETE.get(name);
    const text = inForeign ? `${open.some(o => o.name === 'svg') ? 'SVG' : 'MathML'} element ${code(m[2])}.` : about(name) ?? (old ? `Obsolete element. Use ${old} instead.` : `${code(`<${name}>`)} is not an element of the HTML standard.`);
    // The end is not known yet; it is set after the attributes are read.
    const tag = b.add('keyword', i, i + m[0].length, text, undefined, inForeign || (!ELEMENTS.has(name) && !old) ? 'structural' : 'verified')!;
    if (!inForeign && old) b.warn(`${code(`<${name}>`)} is obsolete. Use ${old} instead.`, i, i + m[0].length);
    const a = attributes(b, name, i + m[0].length, tag, inForeign || name === 'svg' || name === 'math', css, ids);
    const stop = a.end < 0 ? src.length : a.end;
    if (a.end < 0) b.error('The tag has no `>`.', i, i + m[0].length);
    tag.end = stop;
    while (SPACE.test(src[tag.end - 1])) tag.end--;
    tag.raw = src.slice(tag.start, tag.end);
    if (!inForeign) {
      if (name === 'img' && !a.names.has('alt')) b.warn('The image has no `alt` text. Use `alt=""` if it is only decoration.', i, stop);
      if (name === 'iframe' && !a.names.has('title')) b.warn('The frame has no `title` for screen readers.', i, stop);
      const top = () => open[open.length - 1]?.name;
      if (top() === 'p' && CLOSES_P.has(name)) pop();
      while (ENDS[name]?.includes(top())) pop();
    }
    i = stop;
    if (a.selfClosing && (inForeign || name === 'svg' || name === 'math')) continue;
    if (VOID.has(name) && !inForeign) continue;
    if (a.selfClosing) b.warn(`${code('/')} does not close ${code(`<${name}>`)}. Write ${code(`</${name}>`)}.`, tag.start, tag.end);
    if ((name === 'script' || name === 'style' || name === 'textarea' || name === 'title') && !inForeign) {
      const re = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
      re.lastIndex = i;
      const e = re.exec(src)?.index ?? src.length;
      const body = src.slice(i, e);
      if (name === 'style') embedCss(b, i, body, css);
      else if (name === 'script') b.add('scriptblock', i, e, /json|importmap|speculationrules/i.test(a.names.get('type') ?? '') ? 'Data in JSON format.' : 'JavaScript code. CMDUS does not explain it.', undefined, 'structural');
      else { const n = b.add('string', i, e, 'Text.'); if (n) references(b, i, e, n); }
      i = e;
    }
    open.push({ name, start: tag.start, end: tag.end });
    if (name === 'svg' || name === 'math') foreign++;
  }
  for (const o of open) if (!OPTIONAL_END.has(o.name)) b.warn(`${code(`<${o.name}>`)} is not closed.`, o.start, o.end);
  return b;
}

/** True when the text looks like HTML and not like key presses (`<Enter>`) or placeholders (`<file>`). */
export function looksLikeHtml(src: string): boolean {
  const s = src.trimStart();
  if (/^<!(doctype\s+html|--)/i.test(s)) return true;
  const m = /^<([a-z][a-z0-9-]*)(?=[\s/>])([^<>]*)>/i.exec(s.slice(0, 2000));
  const name = m?.[1].toLowerCase() ?? '';
  return !!m && (ELEMENTS.has(name) || OBSOLETE.has(name) || name.includes('-')) && (VOID.has(name) || m[2].includes('=') || new RegExp(`</${name}\\s*>`, 'i').test(s));
}
