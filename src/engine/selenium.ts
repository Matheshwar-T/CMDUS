/** What the JavaScript explainer knows about selenium-webdriver. */
const table = (s: string) => new Map(s.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));

export const FROM_SELENIUM = /^selenium-webdriver(\/.*)?$/;
export const mentionsSelenium = (src: string) => /['"]selenium-webdriver\b/.test(src) || /\bBy\.(id|css|xpath|name|className|linkText|partialLinkText|tagName|js)\(/.test(src) || /\bdriver\.(get|findElements?|quit|wait|switchTo|navigate|manage|actions|takeScreenshot|getTitle|executeScript)\(/.test(src);

/** Names that the package exports. */
export const EXPORTS = table(`
Builder|Selenium: prepares and starts a browser session.
By|Selenium: ways to find elements.
until|Selenium: conditions for \`driver.wait\`.
Key|Selenium: special keys such as \`Key.ENTER\`.
Browser|Selenium: names of browsers, e.g. \`Browser.CHROME\`.
Capabilities|Selenium: settings of a browser session.
Button|Selenium: mouse buttons.
Origin|Selenium: starting point for mouse moves.
Select|Selenium: helper for \`<select>\` lists.
logging|Selenium: settings for logs.
error|Selenium: error classes, e.g. \`error.NoSuchElementError\`.
withTagName|Selenium: finds elements by their tag, next to others.
locateWith|Selenium: finds an element next to others, e.g. \`above\` or \`toLeftOf\`.
`);

/** `kind.method|what it gives|text`. `p` is a promise of a plain value; `=` is the same object. */
const DATA = `
By.id|locator|Finds by \`id\`. Quick and stable when the id is not generated.
By.name|locator|Finds by the attribute \`name\`, often in forms.
By.css|locator|Finds by a CSS selector.
By.className|locator|Finds by one CSS class. For several classes use \`By.css\`.
By.linkText|locator|Finds a link by its whole text.
By.partialLinkText|locator|Finds a link by a part of its text.
By.tagName|locator|Finds by the name of the tag.
By.xpath|locator|Finds by an XPath expression. It can search by text and go upwards, but breaks more easily than an id or a CSS selector.
By.js|locator|Finds with JavaScript that runs in the page.
until.elementLocated|condition|Waits until the element is in the page. It may still be invisible.
until.elementsLocated|condition|Waits until at least one element is in the page.
until.elementIsVisible|condition|Waits until the element is visible. Needs an element, not a locator.
until.elementIsNotVisible|condition|Waits until the element is not visible.
until.elementIsEnabled|condition|Waits until the element can be used.
until.elementIsDisabled|condition|Waits until the element cannot be used.
until.elementIsSelected|condition|Waits until the element is selected.
until.elementIsNotSelected|condition|Waits until the element is not selected.
until.elementTextIs|condition|Waits until the element has exactly this text.
until.elementTextContains|condition|Waits until the text of the element contains this.
until.elementTextMatches|condition|Waits until the text of the element fits the regular expression.
until.stalenessOf|condition|Waits until the element is gone from the page.
until.titleIs|condition|Waits until the page has exactly this title.
until.titleContains|condition|Waits until the title contains this text.
until.titleMatches|condition|Waits until the title fits the regular expression.
until.urlIs|condition|Waits until the address is exactly this.
until.urlContains|condition|Waits until the address contains this text.
until.urlMatches|condition|Waits until the address fits the regular expression.
until.alertIsPresent|condition|Waits until a dialog is open.
until.ableToSwitchToFrame|condition|Waits until the frame is there, then switches to it.
builder.forBrowser|=|Chooses the browser, e.g. \`chrome\`, \`firefox\` or \`MicrosoftEdge\`.
builder.usingServer|=|Uses the browser of a Selenium Grid or another server at this address.
builder.withCapabilities|=|Sets the capabilities of the session.
builder.setChromeOptions|=|Uses these options for Chrome.
builder.setFirefoxOptions|=|Uses these options for Firefox.
builder.setEdgeOptions|=|Uses these options for Edge.
builder.setSafariOptions|=|Uses these options for Safari.
builder.setChromeService|=|Settings for starting chromedriver.
builder.setFirefoxService|=|Settings for starting geckodriver.
builder.setProxy|=|Uses this proxy.
builder.build|driver|Starts the browser. Selenium finds or downloads the driver by itself.
options.addArguments|=|Passes options to the browser, e.g. \`--headless\`.
options.windowSize|=|Size of the window.
options.setBinary|=|Path of the browser.
options.setPreference|=|Changes a setting of Firefox.
options.setUserPreferences|=|Changes settings of Chrome or Edge.
options.addExtensions|=|Installs browser extensions.
driver.get|p|Opens the address and waits until the page has loaded.
driver.findElement|element|Finds the first element that fits. It fails at once if there is none.
driver.findElements|elements|Finds all elements that fit. It gives an empty array if there are none.
driver.wait|wait|Waits until the condition is true, at most this many milliseconds.
driver.sleep|p|Waits for a fixed time in milliseconds.
driver.quit|p|Closes the browser and ends the session.
driver.close|p|Closes only the current window or tab. The session goes on; \`quit\` ends it.
driver.getTitle|p|Gives the title of the page.
driver.getCurrentUrl|p|Gives the address of the page.
driver.getPageSource|p|Gives the HTML of the page.
driver.takeScreenshot|p|Takes a picture of the window, as PNG in Base64 text.
driver.printPage|p|Makes a PDF of the page, as Base64 text.
driver.executeScript|p|Runs JavaScript in the page and gives back what it returns.
driver.executeAsyncScript|p|Runs JavaScript in the page and waits until it calls the callback.
driver.getWindowHandle|p|Gives the id of the current window or tab.
driver.getAllWindowHandles|p|Gives the ids of all windows and tabs.
driver.getSession|p|Gives details of the session.
driver.getCapabilities|p|Gives the capabilities of the session.
driver.navigate|navigation|Goes back, forward or to another page.
driver.switchTo|switch|Switches to a frame, window, tab or dialog.
driver.manage|manage|Cookies, window and time limits.
driver.actions|actions|Starts a series of mouse and keyboard actions.
navigation.to|p|Opens the address.
navigation.back|p|Goes back.
navigation.forward|p|Goes forward.
navigation.refresh|p|Loads the page again.
switch.frame|p|Switches into this frame. Elements inside it are only found after that.
switch.defaultContent|p|Goes back to the main page.
switch.parentFrame|p|Goes to the frame around this one.
switch.window|p|Switches to the window or tab with this id.
switch.newWindow|p|Opens a new \`tab\` or \`window\` and switches to it.
switch.alert|alert|Gives the open dialog.
switch.activeElement|element|Gives the element that has the focus.
alert.accept|p|Clicks OK in the dialog.
alert.dismiss|p|Clicks Cancel in the dialog.
alert.getText|p|Gives the text of the dialog.
alert.sendKeys|p|Types into the dialog.
manage.window|window|Size and place of the window.
manage.setTimeouts|p|Sets time limits: \`implicit\`, \`pageLoad\` and \`script\`, in milliseconds.
manage.getTimeouts|p|Gives the time limits.
manage.addCookie|p|Adds a cookie for the current page.
manage.getCookie|p|Gives one cookie.
manage.getCookies|p|Gives all cookies of the page.
manage.deleteCookie|p|Deletes one cookie.
manage.deleteAllCookies|p|Deletes all cookies of the page.
manage.logs|other|Logs of the browser.
window.maximize|p|Makes the window as large as possible.
window.minimize|p|Minimizes the window.
window.fullscreen|p|Shows the window on the whole screen.
window.setRect|p|Sets size and place of the window.
window.getRect|p|Gives size and place of the window.
element.click|p|Clicks the element. It must be visible and not covered.
element.sendKeys|p|Types text or keys. On a file field, it chooses the file with this path.
element.clear|p|Empties the field.
element.submit|p|Sends the form of this element.
element.getText|p|Gives the visible text.
element.getAttribute|p|Gives an attribute, or the property with this name.
element.getDomAttribute|p|Gives the attribute as it stands in the HTML.
element.getProperty|p|Gives the current value of a property, e.g. \`value\`.
element.getCssValue|p|Gives a computed CSS value.
element.getTagName|p|Gives the name of the tag.
element.getRect|p|Gives size and place of the element.
element.getAriaRole|p|Gives the role for screen readers.
element.getAccessibleName|p|Gives the name for screen readers.
element.getShadowRoot|p|Gives the shadow root, to find elements inside it.
element.isDisplayed|p|Tells whether the element is visible.
element.isEnabled|p|Tells whether the element can be used.
element.isSelected|p|Tells whether the element is selected or checked.
element.takeScreenshot|p|Takes a picture of the element, as PNG in Base64 text.
element.findElement|element|Finds the first fitting element inside this one.
element.findElements|elements|Finds all fitting elements inside this one.
actions.move|=|Moves the mouse, e.g. to \`{ origin: element }\`.
actions.click|=|Clicks, at this element if one is given.
actions.doubleClick|=|Double-clicks.
actions.contextClick|=|Clicks with the right button.
actions.dragAndDrop|=|Drags one element to another.
actions.press|=|Holds the mouse button down.
actions.release|=|Lets the mouse button go.
actions.keyDown|=|Holds a key down.
actions.keyUp|=|Lets the key go.
actions.sendKeys|=|Types into the element that has the focus.
actions.scroll|=|Scrolls with the wheel.
actions.pause|=|Waits between two actions.
actions.clear|p|Lets all keys and buttons go.
actions.perform|p|Runs the actions. Without it, nothing happens.
`;
export const METHODS = new Map(DATA.trim().split('\n').map(l => { const [k, gives, ...t] = l.split('|'); return [k, { gives, text: t.join('|') }] as const; }));

export const KEYS = table(`
ENTER|Enter key.
RETURN|Return key.
TAB|Tab key.
ESCAPE|Escape key.
SPACE|Space bar.
BACK_SPACE|Backspace key.
DELETE|Delete key.
CONTROL|Ctrl key.
SHIFT|Shift key.
ALT|Alt key.
COMMAND|Command key of a Mac.
META|Command or Windows key.
ARROW_UP|Arrow up.
ARROW_DOWN|Arrow down.
ARROW_LEFT|Arrow left.
ARROW_RIGHT|Arrow right.
HOME|Home key.
END|End key.
PAGE_UP|Page up.
PAGE_DOWN|Page down.
chord|Presses keys together, e.g. \`Key.chord(Key.CONTROL, "a")\`.
`);
