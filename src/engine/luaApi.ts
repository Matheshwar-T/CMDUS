/** Names that the Lua explainer knows: the standard library, and common parts of LÖVE, Neovim and busted. */

/** Function → arguments and meaning. An entry without arguments is a value. */
export const API: Record<string, [string | null, string]> = {
  assert: ['value, message', 'Stops with an error if the value is `false` or `nil`. Otherwise returns it.'],
  collectgarbage: ['option', 'Controls the memory cleaner, e.g. `"count"` for the memory in use in KB.'],
  dofile: ['file', 'Runs a Lua file.'],
  error: ['message, level', 'Stops with an error. `pcall` can catch it.'],
  getmetatable: ['value', 'The metatable of a value, or `nil`.'],
  ipairs: ['list', 'For `for`: goes through the items 1, 2, 3 … of a list with their number. Stops at the first `nil`.'],
  load: ['code, name, mode, env', 'Compiles Lua code from a text and returns it as a function. Never use it with text from others.'],
  loadfile: ['file, mode, env', 'Compiles a Lua file and returns it as a function, without running it.'],
  loadstring: ['code', 'Compiles Lua code from a text (Lua 5.1). Later versions use `load`.'],
  module: ['name', 'Old way to write a module (Lua 5.1).'],
  next: ['table, key', 'The next key of a table with its value. `next(t) == nil` means that the table is empty.'],
  pairs: ['table', 'For `for`: goes through all keys and values of a table, in no fixed order.'],
  pcall: ['function, ...', 'Calls a function and catches errors. Returns `true` with the results, or `false` with the error.'],
  print: ['...', 'Writes the values to the screen, with a tab between them and a new line at the end.'],
  rawequal: ['a, b', 'Compares two values without metatables.'],
  rawget: ['table, key', 'Reads a key of a table without metatables.'],
  rawlen: ['value', 'The length of a table or text without metatables.'],
  rawset: ['table, key, value', 'Sets a key of a table without metatables.'],
  require: ['module', 'Loads a module once and returns its value. A dot in the name stands for a folder.'],
  select: ['n, ...', 'The arguments from number `n` on. `select("#", ...)` is their count.'],
  setfenv: ['function, table', 'Sets the globals of a function (Lua 5.1).'],
  getfenv: ['function', 'The globals of a function (Lua 5.1).'],
  setmetatable: ['table, metatable', 'Sets the metatable of a table and returns the table. A metatable changes how the table behaves.'],
  tonumber: ['value, base', 'Turns text into a number, or gives `nil` if it is not one.'],
  tostring: ['value', 'Turns a value into text.'],
  type: ['value', 'The type of a value as text, e.g. `"number"` or `"table"`.'],
  unpack: ['list', 'The items of a list as separate values (Lua 5.1). Later versions use `table.unpack`.'],
  warn: ['message', 'Shows a warning (Lua 5.4).'],
  xpcall: ['function, handler, ...', 'Like `pcall`, but calls the handler when an error happens.'],
  _G: [null, 'The table with all global variables.'],
  _ENV: [null, 'The table where this code looks up global variables.'],
  _VERSION: [null, 'The version of Lua as text, e.g. `"Lua 5.4"`.'],
  arg: [null, 'The values from the command line. `arg[1]` is the first one, `arg[0]` the name of the script.'],

  string: [null, 'The library for text.'],
  'string.byte': ['s, i, j', 'The code numbers of characters.'], 'string.char': ['...', 'Text from code numbers.'], 'string.dump': ['function', 'The bytecode of a function.'],
  'string.find': ['s, pattern, start, plain', 'Looks for a pattern and returns where it starts and ends, or `nil`. With `true` at the end, the pattern is plain text.'],
  'string.format': ['format, ...', 'Fills values into a text, e.g. `%d` for a whole number, `%s` for text and `%.2f` for two decimals.'],
  'string.gmatch': ['s, pattern', 'For `for`: goes through all matches of a pattern.'],
  'string.gsub': ['s, pattern, replacement, max', 'Replaces all matches of a pattern. Returns the new text and the number of replacements.'],
  'string.len': ['s', 'The length in bytes, the same as `#s`.'], 'string.lower': ['s', 'Lower-case text.'],
  'string.match': ['s, pattern, start', 'The first match of a pattern, or the parts in parentheses, or `nil`.'],
  'string.pack': ['format, ...', 'Packs values into bytes.'], 'string.packsize': ['format', 'The size of the bytes that `string.pack` makes.'], 'string.unpack': ['format, s, start', 'Reads values from bytes.'],
  'string.rep': ['s, n, separator', 'Repeats a text.'], 'string.reverse': ['s', 'The text backwards.'], 'string.sub': ['s, from, to', 'A part of a text. Negative positions count from the end.'], 'string.upper': ['s', 'Upper-case text.'],

  table: [null, 'The library for lists.'],
  'table.concat': ['list, separator, i, j', 'Joins the items of a list to a text.'], 'table.insert': ['list, position, value', 'Adds a value at the end of a list, or at a position.'],
  'table.move': ['list, from, to, target, other', 'Copies items to another place or list.'], 'table.pack': ['...', 'Makes a list of the arguments, with their count in `n`.'],
  'table.remove': ['list, position', 'Removes the last item, or the one at a position, and returns it.'], 'table.sort': ['list, less', 'Sorts a list in place. The function says whether the first value comes before the second.'],
  'table.unpack': ['list, i, j', 'The items of a list as separate values.'], 'table.create': ['size', 'Makes a table with room for this many items (Lua 5.5).'], 'table.maxn': ['table', 'The largest number that is a key (Lua 5.1).'],

  math: [null, 'The library for mathematics.'],
  'math.abs': ['x', 'The value without its sign.'], 'math.acos': ['x', 'Arc cosine in radians.'], 'math.asin': ['x', 'Arc sine in radians.'], 'math.atan': ['y, x', 'Arc tangent in radians.'], 'math.atan2': ['y, x', 'Arc tangent of `y / x` (Lua 5.1).'],
  'math.ceil': ['x', 'Rounds up.'], 'math.cos': ['x', 'Cosine of an angle in radians.'], 'math.deg': ['x', 'Radians to degrees.'], 'math.exp': ['x', 'e to the power of `x`.'], 'math.floor': ['x', 'Rounds down.'], 'math.fmod': ['x, y', 'Rest of a division, rounded toward zero.'],
  'math.huge': [null, 'Infinity.'], 'math.log': ['x, base', 'Logarithm. Without a base it is the natural one.'], 'math.log10': ['x', 'Logarithm to base 10 (Lua 5.1).'], 'math.max': ['...', 'The largest value.'], 'math.min': ['...', 'The smallest value.'],
  'math.maxinteger': [null, 'The largest whole number.'], 'math.mininteger': [null, 'The smallest whole number.'], 'math.modf': ['x', 'The whole part and the fraction.'], 'math.pi': [null, 'The number π.'], 'math.pow': ['x, y', '`x` to the power of `y` (Lua 5.1). Use `x ^ y`.'],
  'math.rad': ['x', 'Degrees to radians.'], 'math.random': ['from, to', 'A random number: without arguments from 0 to 1, with one from 1 to it, with two between them. Not for passwords.'], 'math.randomseed': ['x', 'Starts the random numbers at a chosen point.'],
  'math.sin': ['x', 'Sine of an angle in radians.'], 'math.sqrt': ['x', 'Square root.'], 'math.tan': ['x', 'Tangent of an angle in radians.'], 'math.tointeger': ['x', 'The value as a whole number, or `nil` if it is not one.'], 'math.type': ['x', '`"integer"`, `"float"` or `nil`.'], 'math.ult': ['a, b', 'Compares whole numbers without sign.'],
  'math.cosh': ['x', 'Hyperbolic cosine (Lua 5.1).'], 'math.sinh': ['x', 'Hyperbolic sine (Lua 5.1).'], 'math.tanh': ['x', 'Hyperbolic tangent (Lua 5.1).'], 'math.frexp': ['x', 'Splits a number into fraction and power of 2.'], 'math.ldexp': ['m, e', '`m` times 2 to the power of `e`.'],

  io: [null, 'The library for files.'],
  'io.close': ['file', 'Closes a file.'], 'io.flush': ['', 'Writes everything to the output now.'], 'io.input': ['file', 'Sets or gives the file that `io.read` reads.'], 'io.lines': ['file, format', 'For `for`: goes through the lines of a file.'],
  'io.open': ['file, mode', 'Opens a file: `"r"` reads, `"w"` replaces it, `"a"` adds at the end. Returns `nil` and a message if it fails.'], 'io.output': ['file', 'Sets or gives the file that `io.write` writes.'],
  'io.popen': ['command, mode', 'Runs a command of the system and gives its output as a file. Never build the command from text of others.'], 'io.read': ['format', 'Reads from the input: `"l"` a line, `"n"` a number, `"a"` everything.'],
  'io.tmpfile': ['', 'Opens a temporary file.'], 'io.type': ['value', '`"file"`, `"closed file"` or `nil`.'], 'io.write': ['...', 'Writes values without a new line.'],
  'io.stdin': [null, 'The standard input.'], 'io.stdout': [null, 'The standard output.'], 'io.stderr': [null, 'The output for errors.'],

  os: [null, 'The library for the system.'],
  'os.clock': ['', 'The processor time that the program has used, in seconds.'], 'os.date': ['format, time', 'Date and time as text, e.g. `os.date("%Y-%m-%d")`, or as a table with `"*t"`.'], 'os.difftime': ['a, b', 'Seconds between two times.'],
  'os.execute': ['command', 'Runs a command of the system. Never build it from text of others.'], 'os.exit': ['code, close', 'Ends the program.'], 'os.getenv': ['name', 'The value of an environment variable, or `nil`.'], 'os.remove': ['file', 'Deletes a file.'],
  'os.rename': ['old, new', 'Renames or moves a file.'], 'os.setlocale': ['locale, category', 'Sets the language rules of the program.'], 'os.time': ['table', 'The time in seconds since 1970, now or for a given date.'], 'os.tmpname': ['', 'A name for a temporary file.'],

  coroutine: [null, 'The library for functions that can pause.'],
  'coroutine.create': ['function', 'Makes a coroutine: a function that can pause.'], 'coroutine.resume': ['coroutine, ...', 'Starts a coroutine or lets it go on. Returns `false` and a message after an error.'], 'coroutine.yield': ['...', 'Pauses the coroutine and hands values to `resume`.'],
  'coroutine.status': ['coroutine', '`"running"`, `"suspended"`, `"normal"` or `"dead"`.'], 'coroutine.wrap': ['function', 'Makes a coroutine that is called like a function.'], 'coroutine.isyieldable': ['', 'True if the code can pause here.'], 'coroutine.running': ['', 'The coroutine that runs now.'], 'coroutine.close': ['coroutine', 'Ends a paused coroutine.'],

  utf8: [null, 'The library for text with letters of all languages (Lua 5.3 or later).'],
  'utf8.char': ['...', 'Text from Unicode numbers.'], 'utf8.charpattern': [null, 'A pattern that matches one letter.'], 'utf8.codes': ['s', 'For `for`: goes through the letters with position and number.'], 'utf8.codepoint': ['s, i, j', 'The Unicode numbers of letters.'], 'utf8.len': ['s', 'The number of letters, where `#s` counts bytes.'], 'utf8.offset': ['s, n', 'The byte where letter `n` starts.'],

  package: [null, 'The library behind `require`.'],
  'package.path': [null, 'Where `require` looks for Lua files. `?` stands for the name.'], 'package.cpath': [null, 'Where `require` looks for C modules.'], 'package.loaded': [null, 'The modules that are loaded already.'], 'package.preload': [null, 'Functions that provide modules without a file.'], 'package.config': [null, 'Signs that this system uses in paths.'],
  'package.searchers': [null, 'Functions that look for modules.'], 'package.loaders': [null, 'Functions that look for modules (Lua 5.1).'], 'package.loadlib': ['library, function', 'Loads a C library.'], 'package.searchpath': ['name, path', 'Looks for the file of a module.'], 'package.seeall': ['module', 'Lets a module see the globals (Lua 5.1).'],

  debug: [null, 'The library for debugging.'],
  'debug.debug': ['', 'Opens an interactive prompt.'], 'debug.gethook': ['', 'The hook that is set.'], 'debug.getinfo': ['function or level, what', 'Information about a function, such as its file and line.'], 'debug.getlocal': ['level, n', 'Name and value of a local variable.'], 'debug.getmetatable': ['value', 'The metatable of a value, even if it is protected.'],
  'debug.getregistry': ['', 'The table where C code keeps its values.'], 'debug.getupvalue': ['function, n', 'Name and value of an outer variable of a function.'], 'debug.getuservalue': ['data, n', 'A Lua value that belongs to C data.'], 'debug.sethook': ['hook, mask, count', 'Calls a function for each line, call or return.'], 'debug.setlocal': ['level, n, value', 'Changes a local variable.'],
  'debug.setmetatable': ['value, table', 'Sets the metatable of any value.'], 'debug.setupvalue': ['function, n, value', 'Changes an outer variable of a function.'], 'debug.setuservalue': ['data, value, n', 'Sets a Lua value that belongs to C data.'], 'debug.traceback': ['message', 'The list of calls that led here, as text.'], 'debug.upvalueid': ['function, n', 'Identifies an outer variable of a function.'], 'debug.upvaluejoin': ['f1, n1, f2, n2', 'Lets two functions share an outer variable.'],
  'debug.setcstacklimit': ['limit', 'Old function of Lua 5.4 that has no effect any more.'], 'debug.getfenv': ['value', 'The globals of a value (Lua 5.1).'], 'debug.setfenv': ['value, table', 'Sets the globals of a value (Lua 5.1).'],

  bit32: [null, 'The library for single bits (Lua 5.2).'], bit: [null, 'The library for single bits (LuaJIT).'], jit: [null, 'Control of the compiler of LuaJIT.'], ffi: [null, 'The library of LuaJIT that calls C functions.'],
  'ffi.cdef': ['text', 'Declares C functions and types.'], 'ffi.load': ['name', 'Loads a C library.'], 'ffi.new': ['type', 'Makes a C value.'], 'ffi.C': [null, 'C functions that are always there.'], 'ffi.string': ['pointer, length', 'Turns C text into Lua text.'],

  love: [null, 'LÖVE, the framework for 2D games.'],
  'love.load': ['args', 'LÖVE calls this once at the start.'], 'love.update': ['dt', 'LÖVE calls this before every picture. `dt` is the time since the last one, in seconds.'], 'love.draw': ['', 'LÖVE calls this to draw every picture.'],
  'love.keypressed': ['key, scancode, isrepeat', 'LÖVE calls this when a key is pressed.'], 'love.keyreleased': ['key', 'LÖVE calls this when a key is released.'], 'love.mousepressed': ['x, y, button', 'LÖVE calls this when a mouse button is pressed.'], 'love.mousereleased': ['x, y, button', 'LÖVE calls this when a mouse button is released.'], 'love.mousemoved': ['x, y, dx, dy', 'LÖVE calls this when the mouse moves.'], 'love.textinput': ['text', 'LÖVE calls this when text is typed.'], 'love.resize': ['width, height', 'LÖVE calls this when the size of the window changes.'], 'love.quit': ['', 'LÖVE calls this before the game ends. `true` keeps it open.'], 'love.conf': ['t', 'LÖVE calls this in `conf.lua` to read the settings.'],
  'love.graphics.print': ['text, x, y', 'Draws text.'], 'love.graphics.printf': ['text, x, y, width, align', 'Draws text with line breaks.'], 'love.graphics.rectangle': ['mode, x, y, width, height', 'Draws a rectangle, `"fill"` or `"line"`.'], 'love.graphics.circle': ['mode, x, y, radius', 'Draws a circle, `"fill"` or `"line"`.'], 'love.graphics.line': ['x1, y1, x2, y2', 'Draws a line.'], 'love.graphics.polygon': ['mode, ...', 'Draws a shape from corner points.'], 'love.graphics.draw': ['image, x, y, angle, sx, sy', 'Draws an image.'],
  'love.graphics.setColor': ['red, green, blue, alpha', 'Sets the color for drawing, each part from 0 to 1.'], 'love.graphics.setBackgroundColor': ['red, green, blue', 'Sets the color of the background.'], 'love.graphics.newImage': ['file', 'Loads an image.'], 'love.graphics.newFont': ['file, size', 'Loads a font.'], 'love.graphics.setFont': ['font', 'Sets the font for text.'], 'love.graphics.getWidth': ['', 'Width of the window.'], 'love.graphics.getHeight': ['', 'Height of the window.'], 'love.graphics.getDimensions': ['', 'Width and height of the window.'], 'love.graphics.push': ['', 'Saves the position and angle of the drawing.'], 'love.graphics.pop': ['', 'Goes back to the saved position and angle.'], 'love.graphics.translate': ['x, y', 'Moves everything that is drawn next.'], 'love.graphics.rotate': ['angle', 'Rotates everything that is drawn next, in radians.'], 'love.graphics.scale': ['sx, sy', 'Scales everything that is drawn next.'],
  'love.keyboard.isDown': ['key', 'True while the key is held down.'], 'love.mouse.getPosition': ['', 'Position of the mouse.'], 'love.mouse.isDown': ['button', 'True while the mouse button is held down.'], 'love.audio.newSource': ['file, type', 'Loads a sound: `"static"` for short ones, `"stream"` for music.'], 'love.audio.play': ['source', 'Plays a sound.'], 'love.window.setMode': ['width, height', 'Sets the size of the window.'], 'love.window.setTitle': ['title', 'Sets the title of the window.'], 'love.timer.getFPS': ['', 'Pictures per second.'], 'love.timer.getTime': ['', 'Time in seconds, for measuring.'], 'love.event.quit': ['', 'Ends the game.'], 'love.filesystem.read': ['file', 'Reads a file of the game.'], 'love.filesystem.write': ['file, data', 'Writes a file into the save folder of the game.'],

  vim: [null, 'Neovim, the interface for its settings and plugins.'],
  'vim.opt': [null, 'Settings of Neovim, as with `:set`.'], 'vim.opt_local': [null, 'Settings for this window or file only.'], 'vim.o': [null, 'Settings of Neovim as simple values.'], 'vim.bo': [null, 'Settings of the open file.'], 'vim.wo': [null, 'Settings of the window.'], 'vim.g': [null, 'Global variables of Vim. Many plugins read their settings from here.'], 'vim.b': [null, 'Variables of the open file.'], 'vim.env': [null, 'Environment variables.'], 'vim.fn': [null, 'The functions of Vim script.'], 'vim.api': [null, 'The basic interface of Neovim.'], 'vim.log.levels': [null, 'How important a message is.'],
  'vim.cmd': ['command', 'Runs a command of Vim.'], 'vim.keymap.set': ['mode, keys, action, options', 'Sets a key: mode (`"n"` normal, `"i"` insert, `"v"` selection), keys, and what they do.'], 'vim.keymap.del': ['mode, keys', 'Removes a key.'], 'vim.notify': ['message, level', 'Shows a message.'], 'vim.schedule': ['function', 'Runs a function as soon as Neovim is ready for it.'], 'vim.defer_fn': ['function, ms', 'Runs a function after some milliseconds.'], 'vim.inspect': ['value', 'Shows a value, also a table, as text.'], 'vim.print': ['...', 'Shows values, also tables.'],
  'vim.tbl_extend': ['behavior, ...', 'Merges tables. `"force"`: the last value wins.'], 'vim.tbl_deep_extend': ['behavior, ...', 'Merges tables, also the tables inside them. `"force"`: the last value wins.'], 'vim.split': ['text, separator', 'Splits text into a list.'], 'vim.trim': ['text', 'Removes spaces at both ends.'], 'vim.loop': [null, 'The library for files, processes and timers.'], 'vim.uv': [null, 'The library for files, processes and timers.'], 'vim.system': ['command, options', 'Runs a program of the system.'], 'vim.lsp': [null, 'Language servers.'], 'vim.lsp.enable': ['names', 'Turns language servers on.'], 'vim.lsp.config': ['name, settings', 'Settings of a language server.'], 'vim.diagnostic': [null, 'Errors and warnings in the code.'], 'vim.treesitter': [null, 'The parser for syntax colors.'],
  'vim.api.nvim_create_autocmd': ['event, options', 'Runs something when an event happens, e.g. `"BufWritePre"` before saving.'], 'vim.api.nvim_create_augroup': ['name, options', 'Makes a group for automatic commands.'], 'vim.api.nvim_create_user_command': ['name, action, options', 'Adds a command.'], 'vim.api.nvim_set_keymap': ['mode, keys, action, options', 'Sets a key. `vim.keymap.set` is simpler.'], 'vim.api.nvim_buf_get_lines': ['buffer, from, to, strict', 'Reads lines of a file. The first line is 0.'], 'vim.api.nvim_buf_set_lines': ['buffer, from, to, strict, lines', 'Replaces lines of a file. The first line is 0.'], 'vim.api.nvim_get_current_buf': ['', 'Number of the open file.'], 'vim.api.nvim_set_hl': ['group, name, colors', 'Sets the colors of a syntax group.'],
};

/** Functions of the test program busted. They are only globals in its test files. */
export const BUSTED: Record<string, [string, string]> = {
  describe: ['name, function', 'Groups tests of busted.'], it: ['name, function', 'One test of busted.'], pending: ['name', 'A test that is not finished.'], before_each: ['function', 'Runs before each test.'], after_each: ['function', 'Runs after each test.'], setup: ['function', 'Runs once before the tests.'], teardown: ['function', 'Runs once after the tests.'], insulate: ['name, function', 'Groups tests and undoes their changes to globals.'], finally: ['function', 'Runs after this test, also when it fails.'], spy: ['', 'Watches how functions are called.'], stub: ['table, name', 'Replaces a function during a test.'],
};
/** Words of `assert.are.equal(...)`. */
export const ASSERTS: Record<string, string> = {
  equal: 'both values are equal', equals: 'both values are equal', same: 'both values have the same content, also in tables', is_true: 'the value is `true`', is_false: 'the value is `false`', is_nil: 'the value is `nil`', is_not_nil: 'the value is not `nil`', truthy: 'the value is neither `false` nor `nil`', falsy: 'the value is `false` or `nil`', error: 'the function stops with an error', has_error: 'the function stops with an error', errors: 'the function stops with an error', has_no: 'the opposite is true', matches: 'the text matches the pattern', near: 'the number is close enough',
};

/** Methods of an open file. */
export const FILE: Record<string, string> = {
  close: 'Closes the file.', flush: 'Writes everything to the file now.', lines: 'For `for`: goes through the lines of the file.', read: 'Reads from the file: `"l"` a line, `"n"` a number, `"a"` everything.', seek: 'Moves to a position in the file, or tells the position.', setvbuf: 'Sets how output is collected before it is written.', write: 'Writes to the file.',
};

/** Keys of a metatable. */
export const META: Record<string, string> = {
  __index: 'Where Lua looks for a key that the table does not have. This is how objects find their methods.', __newindex: 'What happens when a new key is set.', __call: 'Lets the table be called like a function.', __tostring: 'Makes the text for `tostring` and `print`.', __name: 'Name of the type in error messages.', __metatable: 'Protects the metatable. `getmetatable` gives this value.', __len: 'What `#` gives.', __eq: 'What `==` does with two tables.', __lt: 'What `<` does.', __le: 'What `<=` does.', __concat: 'What `..` does.', __add: 'What `+` does.', __sub: 'What `-` does.', __mul: 'What `*` does.', __div: 'What `/` does.', __mod: 'What `%` does.', __pow: 'What `^` does.', __unm: 'What `-` in front of a value does.', __idiv: 'What `//` does.', __band: 'What `&` does.', __bor: 'What `|` does.', __bxor: 'What `~` between two values does.', __bnot: 'What `~` in front of a value does.', __shl: 'What `<<` does.', __shr: 'What `>>` does.', __gc: 'Runs when the memory of the value is freed.', __close: 'Runs when a variable with `<close>` ends.', __mode: 'Weak table: `"k"` for keys, `"v"` for values. Entries can disappear when nothing else uses them.', __pairs: 'What `pairs` does.', __ipairs: 'What `ipairs` does (Lua 5.2).',
};

/** Modules that are common in Lua programs. */
export const MODULES: Record<string, string> = {
  lfs: 'LuaFileSystem, for folders and file information', cjson: 'a fast JSON library', 'cjson.safe': 'a fast JSON library that returns `nil` instead of an error', dkjson: 'a JSON library in Lua', socket: 'LuaSocket, for networks', 'socket.http': 'the HTTP part of LuaSocket', 'ssl.https': 'the HTTPS part of LuaSec', ltn12: 'tools of LuaSocket for streams of data', lpeg: 'LPeg, for parsing text', luaunit: 'LuaUnit, for tests', inspect: 'a library that shows tables as text', argparse: 'a library that reads options of the command line', penlight: 'Penlight, a collection of helpers', pl: 'Penlight, a collection of helpers', 'pl.pretty': 'the part of Penlight that shows tables', bit: 'the library of LuaJIT for single bits', ffi: 'the library of LuaJIT that calls C functions', telescope: 'the search plugin Telescope of Neovim', lspconfig: 'the plugin with settings for language servers in Neovim', lazy: 'the plugin manager lazy.nvim of Neovim',
};

/** Names in a rockspec, the description of a package for LuaRocks. */
export const ROCKSPEC: Record<string, string> = {
  rockspec_format: 'Version of the format of this file.', package: 'Name of the rock.', version: 'Version of the rock with the revision of the rockspec, e.g. `1.0-1`.', source: 'Where the source code comes from.', description: 'Information for people.', dependencies: 'What the rock needs, e.g. `lua >= 5.1`.', build: 'How to build and install the rock.', build_dependencies: 'What only the build needs.', test_dependencies: 'What only the tests need.', test: 'How to run the tests.', supported_platforms: 'Systems where the rock works.', external_dependencies: 'C libraries that the rock needs.', deploy: 'How to install the files.',
  'source.url': 'Address of the source code.', 'source.tag': 'Git tag to download.', 'source.branch': 'Git branch to download.', 'source.dir': 'Folder in the download with the code.', 'description.summary': 'Description in one line.', 'description.detailed': 'Longer description.', 'description.homepage': 'Website of the rock.', 'description.license': 'License of the rock.', 'description.maintainer': 'Who looks after the rock.', 'description.labels': 'Words for the search.', 'build.type': 'Kind of build: `builtin`, `make`, `cmake`, `command` or `none`.', 'build.modules': 'Modules with their files.', 'build.install': 'Further files to install.', 'build.copy_directories': 'Folders to copy, e.g. documentation.',
};
