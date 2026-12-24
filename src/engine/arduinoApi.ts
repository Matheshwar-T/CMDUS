/** What the Arduino language offers: functions, objects, constants, types. Written after the Arduino language reference. */

/** Fewest values, most values, and a text made from the values as they are written in the code. */
export type Fn = [min: number, max: number, text: string | ((a: string[]) => string)];

const c = (s: string | undefined) => `\`${(s ?? '').replace(/`/g, "'").replace(/\s+/g, ' ').trim().slice(0, 60)}\``;
const num = (s: string | undefined) => (s && /^\d+(ul|lu|u|l)?$/i.test(s) ? parseInt(s, 10) : undefined);
const pin = (s: string | undefined) => (s === 'LED_BUILTIN' ? 'the pin of the LED on the board' : `pin ${c(s)}`);
const LEVEL: Record<string, string> = { HIGH: 'on (HIGH: 5 V or 3.3 V, depending on the board)', LOW: 'off (LOW: 0 V)' };
const EDGE: Record<string, string> = { RISING: 'changes from LOW to HIGH', FALLING: 'changes from HIGH to LOW', CHANGE: 'changes', LOW: 'is LOW', HIGH: 'is HIGH' };
const time = (s: string | undefined, unit: 'ms' | 'µs') => {
  const n = num(s), big = unit === 'ms' ? 1000 : 1_000_000;
  if (n === undefined) return `${c(s)} ${unit}`;
  return n >= big ? `${n} ${unit} (${+(n / big).toFixed(3)} s)` : `${n} ${unit}`;
};

export const FUNCTIONS: Record<string, Fn> = {
  pinMode: [2, 2, ([p, m]) => m === 'OUTPUT' ? `Makes ${pin(p)} an output, so the sketch can switch it on and off.`
    : m === 'INPUT_PULLUP' ? `Makes ${pin(p)} an input with a built-in resistor to the supply. A button between the pin and GND reads LOW when it is pressed.`
      : m === 'INPUT' ? `Makes ${pin(p)} an input. Without a resistor or signal, its value changes at random.` : `Sets ${pin(p)} to the mode ${c(m)}.`],
  digitalWrite: [2, 2, ([p, v]) => `Switches ${pin(p)} ${LEVEL[v] ?? `to the value of ${c(v)}`}.`],
  digitalRead: [1, 1, ([p]) => `Reads ${pin(p)}: gives HIGH or LOW.`],
  analogRead: [1, 1, ([p]) => `Measures the voltage on ${pin(p)}. Gives a number: 0 to 1023 on most AVR boards, up to 4095 on an ESP32.`],
  analogWrite: [2, 2, ([p, v]) => {
    const n = num(v);
    return `Sends a fast on-off signal (PWM) to ${pin(p)}, with ${n !== undefined && n <= 255 ? `${n} of 255, so it is on ${Math.round(n / 2.55)} % of the time` : `${c(v)} from 0 (always off) to 255 (always on)`}. Only some pins can do this.`;
  }],
  analogReference: [1, 1, ([m]) => `Sets the highest voltage that \`analogRead\` can measure to ${c(m)}.`],
  analogReadResolution: [1, 1, ([b]) => `Sets the size of the result of \`analogRead\` to ${c(b)} bits. Not available on AVR boards such as the Uno R3.`],
  analogWriteResolution: [1, 1, ([b]) => `Sets the size of the value for \`analogWrite\` to ${c(b)} bits. Not available on AVR boards such as the Uno R3.`],
  delay: [1, 1, ([t]) => `Waits ${time(t, 'ms')}. The sketch does nothing else in this time; interrupts still work.`],
  delayMicroseconds: [1, 1, ([t]) => `Waits ${time(t, 'µs')}. For longer times, use \`delay\`.`],
  millis: [0, 0, 'Milliseconds since the board started. Begins again at 0 after about 50 days.'],
  micros: [0, 0, 'Microseconds since the board started. Begins again at 0 after about 70 minutes.'],
  tone: [2, 3, ([p, f, d]) => `Plays a tone with ${c(f)} Hz on ${pin(p)}${d ? ` for ${time(d, 'ms')}. The sketch goes on meanwhile` : ' until `noTone` is called'}.`],
  noTone: [1, 1, ([p]) => `Stops the tone on ${pin(p)}.`],
  pulseIn: [2, 3, ([p, v, t]) => `Measures how long ${pin(p)} stays ${v}, in microseconds. Gives 0 when no pulse starts within ${t ? time(t, 'µs') : 'one second'}.`],
  pulseInLong: [2, 3, ([p, v, t]) => `Measures how long ${pin(p)} stays ${v}, in microseconds. Better than \`pulseIn\` for long pulses. Gives 0 when no pulse starts within ${t ? time(t, 'µs') : 'one second'}.`],
  shiftIn: [3, 3, ([d, k, o]) => `Reads one byte, bit by bit, from ${pin(d)} with the clock on ${pin(k)} (${c(o)}).`],
  shiftOut: [4, 4, ([d, k, o, v]) => `Sends the byte ${c(v)}, bit by bit, to ${pin(d)} with the clock on ${pin(k)} (${c(o)}).`],
  attachInterrupt: [3, 3, ([i, f, m]) => `Calls ${c(f)} at once whenever the pin of ${c(i)} ${EDGE[m] ?? `has the state ${c(m)}`}. This interrupts the rest of the sketch.`],
  detachInterrupt: [1, 1, ([i]) => `Turns off the interrupt of ${c(i)}.`],
  digitalPinToInterrupt: [1, 1, ([p]) => `Gives the interrupt number of ${pin(p)}. On an Uno R3, only the pins 2 and 3 have one.`],
  interrupts: [0, 0, 'Allows interrupts again.'],
  noInterrupts: [0, 0, 'Stops interrupts. Keep this time short: `millis` and the serial port need them.'],
  random: [1, 2, ([a, b]) => (b ? `Random whole number from ${c(a)} to one less than ${c(b)}.` : `Random whole number from 0 to one less than ${c(a)}.`)],
  randomSeed: [1, 1, ([s]) => `Starts the random numbers at a place that depends on ${c(s)}. Without it, some boards give the same numbers after every start.`],
  map: [5, 5, ([v, a, b, x, y]) => `Converts ${c(v)} from the range ${a} to ${b} into the range ${x} to ${y}. Uses whole numbers and does not limit the result.`],
  constrain: [3, 3, ([v, a, b]) => `Limits ${c(v)} to the range ${a} to ${b}.`],
  abs: [1, 1, ([v]) => `Value of ${c(v)} without its sign.`],
  min: [2, 2, ([a, b]) => `The smaller one of ${c(a)} and ${c(b)}.`],
  max: [2, 2, ([a, b]) => `The larger one of ${c(a)} and ${c(b)}.`],
  pow: [2, 2, ([a, b]) => `${c(a)} to the power of ${c(b)}, as a decimal number.`],
  sq: [1, 1, ([a]) => `${c(a)} times itself.`],
  sqrt: [1, 1, ([a]) => `Square root of ${c(a)}.`],
  round: [1, 1, ([a]) => `${c(a)} rounded to a whole number.`],
  sin: [1, 1, ([a]) => `Sine of the angle ${c(a)} in radians.`],
  cos: [1, 1, ([a]) => `Cosine of the angle ${c(a)} in radians.`],
  tan: [1, 1, ([a]) => `Tangent of the angle ${c(a)} in radians.`],
  bit: [1, 1, ([n]) => `Number in which only bit ${n} is 1.`],
  bitRead: [2, 2, ([x, n]) => `Bit ${n} of ${c(x)}: 0 or 1. Bit 0 is the smallest.`],
  bitWrite: [3, 3, ([x, n, b]) => `Sets bit ${n} of ${c(x)} to ${c(b)}.`],
  bitSet: [2, 2, ([x, n]) => `Sets bit ${n} of ${c(x)} to 1.`],
  bitClear: [2, 2, ([x, n]) => `Sets bit ${n} of ${c(x)} to 0.`],
  highByte: [1, 1, ([x]) => `Upper byte of ${c(x)} (the second lowest byte of a larger number).`],
  lowByte: [1, 1, ([x]) => `Lowest byte of ${c(x)}.`],
  isAlpha: [1, 1, ([x]) => `Checks whether ${c(x)} is a letter.`],
  isAlphaNumeric: [1, 1, ([x]) => `Checks whether ${c(x)} is a letter or digit.`],
  isAscii: [1, 1, ([x]) => `Checks whether ${c(x)} is an ASCII character.`],
  isControl: [1, 1, ([x]) => `Checks whether ${c(x)} is a control character.`],
  isDigit: [1, 1, ([x]) => `Checks whether ${c(x)} is a digit.`],
  isGraph: [1, 1, ([x]) => `Checks whether ${c(x)} is a visible character.`],
  isHexadecimalDigit: [1, 1, ([x]) => `Checks whether ${c(x)} is a hexadecimal digit (0-9, A-F).`],
  isLowerCase: [1, 1, ([x]) => `Checks whether ${c(x)} is a small letter.`],
  isUpperCase: [1, 1, ([x]) => `Checks whether ${c(x)} is a capital letter.`],
  isPrintable: [1, 1, ([x]) => `Checks whether ${c(x)} can be printed. A space counts too.`],
  isPunct: [1, 1, ([x]) => `Checks whether ${c(x)} is a punctuation mark.`],
  isSpace: [1, 1, ([x]) => `Checks whether ${c(x)} is a space, tab or line break.`],
  isWhitespace: [1, 1, ([x]) => `Checks whether ${c(x)} is a space or tab.`],
  sizeof: [1, 1, ([x]) => `Size of ${c(x)} in bytes. For an array, this is the size of all elements together.`],
  F: [1, 1, 'Keeps this text in the flash memory, which saves RAM.'],
  strlen: [1, 1, ([s]) => `Number of characters in ${c(s)}.`],
  strcmp: [2, 2, ([a, b]) => `Compares the texts ${c(a)} and ${c(b)}. Gives 0 when they are equal.`],
  strcpy: [2, 2, ([a, b]) => `Copies the text ${c(b)} to ${c(a)}. It does not check whether there is enough space.`],
  strcat: [2, 2, ([a, b]) => `Adds the text ${c(b)} to the end of ${c(a)}. It does not check whether there is enough space.`],
  atoi: [1, 1, ([s]) => `Turns the text ${c(s)} into a whole number.`],
  atof: [1, 1, ([s]) => `Turns the text ${c(s)} into a decimal number.`],
  memset: [3, 3, ([a, v, n]) => `Fills ${n} bytes of ${c(a)} with ${c(v)}.`],
  memcpy: [3, 3, ([a, b, n]) => `Copies ${n} bytes from ${c(b)} to ${c(a)}.`],
  sprintf: [2, 99, ([a, f]) => `Writes text with values into ${c(a)}, in the form ${c(f)}. It does not check whether there is enough space. AVR boards cannot print \`%f\`.`],
  snprintf: [3, 99, ([a, n, f]) => `Writes text with values into ${c(a)}, at most ${n} bytes, in the form ${c(f)}. AVR boards cannot print \`%f\`.`],
  pgm_read_byte: [1, 1, ([a]) => `Reads one byte from the flash memory at ${c(a)}.`],
  pgm_read_word: [1, 1, ([a]) => `Reads two bytes from the flash memory at ${c(a)}.`],
};

const STREAM: Record<string, Fn> = {
  available: [0, 0, 'Number of bytes that have arrived and can be read.'],
  read: [0, 0, 'Takes the next byte that has arrived. Gives -1 when there is none.'],
  peek: [0, 0, 'Shows the next byte without taking it. Gives -1 when there is none.'],
  flush: [0, 0, 'Waits until everything has been sent.'],
  print: [1, 2, ([v, f]) => `Sends ${c(v)} as text${f ? `, ${{ HEX: 'as a hexadecimal number', BIN: 'as a binary number', OCT: 'as an octal number', DEC: 'as a decimal number' }[f] ?? `with ${f} decimal places or in this number base`}` : ''}. The line does not end.`],
  println: [0, 2, ([v, f]) => (v ? `Sends ${c(v)} as text${f ? `, ${{ HEX: 'as a hexadecimal number', BIN: 'as a binary number', OCT: 'as an octal number', DEC: 'as a decimal number' }[f] ?? `with ${f} decimal places or in this number base`}` : ''}, and ends the line.` : 'Ends the line.')],
  write: [1, 2, ([v]) => `Sends ${c(v)} as raw bytes, not as text.`],
  find: [1, 2, ([v]) => `Reads until ${c(v)} arrives. Gives false when the time is over.`],
  findUntil: [2, 2, ([v, t]) => `Reads until ${c(v)} arrives, but stops at ${c(t)}.`],
  parseInt: [0, 2, 'Reads the next whole number from the text that arrives. Gives 0 when the time is over.'],
  parseFloat: [0, 2, 'Reads the next decimal number from the text that arrives. Gives 0 when the time is over.'],
  readBytes: [2, 2, ([b, n]) => `Reads up to ${n} bytes into ${c(b)}. Gives the number of bytes.`],
  readBytesUntil: [3, 3, ([t, b, n]) => `Reads up to ${n} bytes into ${c(b)} and stops at ${c(t)}. Gives the number of bytes.`],
  readString: [0, 0, 'Reads text until nothing arrives for a while (usually one second).'],
  readStringUntil: [1, 1, ([t]) => `Reads text up to ${c(t)}. The character itself is removed.`],
  setTimeout: [1, 1, ([t]) => `Waits at most ${time(t, 'ms')} for data when reading.`],
  getTimeout: [0, 0, 'Longest time to wait for data, in milliseconds.'],
};
const HW_SERIAL: Record<string, Fn> = {
  ...STREAM,
  begin: [1, 4, ([s]) => `Starts the serial connection with ${c(s)} bits per second. The serial monitor must use the same speed.`],
  end: [0, 0, 'Ends the serial connection, so the pins can be used for other things.'],
  availableForWrite: [0, 0, 'Number of bytes that can be sent without waiting.'],
};
const TEXT_OUT: Record<string, Fn> = { print: [1, 2, ([v]) => `Shows ${c(v)}.`], write: [1, 1, ([v]) => `Shows the character ${c(v)}.`] };

export const CLASSES: Record<string, { text: string; methods: Record<string, Fn> }> = {
  Serial: { text: 'Serial connection to the computer or to another device.', methods: HW_SERIAL },
  SoftwareSerial: { text: 'Serial connection on normal pins, made by software.', methods: { ...HW_SERIAL,
    listen: [0, 0, 'Receives on this connection. Only one can receive at a time.'], isListening: [0, 0, 'Checks whether this connection receives now.'], overflow: [0, 0, 'Checks whether data was lost because it was not read in time.'] } },
  Wire: { text: 'I2C bus: two wires (SDA and SCL) for several devices.', methods: { ...STREAM,
    begin: [0, 4, ([a]) => (a ? `Joins the I2C bus with the address ${c(a)}.` : 'Joins the I2C bus as the controller.')],
    end: [0, 0, 'Leaves the I2C bus.'],
    beginTransmission: [1, 1, ([a]) => `Starts a message to the device with the I2C address ${c(a)}.`],
    endTransmission: [0, 1, 'Sends the message. Gives 0 when it worked, 2 when no device answers at this address.'],
    requestFrom: [2, 5, ([a, n]) => `Asks the device with the I2C address ${c(a)} for ${n} bytes.`],
    write: [1, 2, ([v]) => `Adds ${c(v)} to the message.`],
    setClock: [1, 1, ([s]) => `Sets the speed of the I2C bus to ${c(s)} Hz.`],
    onReceive: [1, 1, ([f]) => `Calls ${c(f)} when a message arrives.`],
    onRequest: [1, 1, ([f]) => `Calls ${c(f)} when the controller asks for data.`],
    setWireTimeout: [0, 2, 'Sets the longest time to wait for the bus.'], getWireTimeoutFlag: [0, 0, 'Checks whether a wait for the bus took too long.'], clearWireTimeoutFlag: [0, 0, 'Clears the sign that a wait took too long.'] } },
  SPI: { text: 'SPI bus: a fast connection to displays, memory cards and sensors.', methods: {
    begin: [0, 4, 'Starts the SPI bus.'], end: [0, 0, 'Ends the SPI bus.'],
    beginTransaction: [1, 1, 'Reserves the SPI bus with these settings.'], endTransaction: [0, 0, 'Releases the SPI bus.'],
    transfer: [1, 2, ([v]) => `Sends ${c(v)} and gives back what arrives at the same time.`], transfer16: [1, 1, ([v]) => `Sends the two bytes of ${c(v)} and gives back what arrives at the same time.`],
    setBitOrder: [1, 1, ([o]) => `Sets the order of the bits to ${c(o)}. Old form of \`beginTransaction\`.`], setClockDivider: [1, 1, ([d]) => `Sets the speed as a part of the processor clock: ${c(d)}. Old form of \`beginTransaction\`.`], setDataMode: [1, 1, ([m]) => `Sets the clock mode to ${c(m)}. Old form of \`beginTransaction\`.`],
    usingInterrupt: [1, 1, ([i]) => `Says that the interrupt ${c(i)} uses the SPI bus too.`] } },
  Servo: { text: 'Servo motor.', methods: {
    attach: [1, 3, ([p]) => `Connects the servo to ${pin(p)}.`], write: [1, 1, ([a]) => `Turns the servo to ${c(a)} degrees (0 to 180). On a servo that turns without end, this sets the speed; 90 stops it.`],
    writeMicroseconds: [1, 1, ([a]) => `Sets the servo with a pulse of ${c(a)} µs. Usual values are 1000 to 2000.`], read: [0, 0, 'Angle that was last sent to the servo. It is not measured.'],
    attached: [0, 0, 'Checks whether the servo is connected to a pin.'], detach: [0, 0, 'Releases the servo. It no longer holds its position.'] } },
  EEPROM: { text: 'Memory that keeps its content without power.', methods: {
    read: [1, 1, ([a]) => `Reads the byte at the address ${c(a)}.`], write: [2, 2, ([a, v]) => `Writes ${c(v)} to the address ${c(a)}. Each place lasts for about 100,000 writes.`],
    update: [2, 2, ([a, v]) => `Writes ${c(v)} to the address ${c(a)}, but only when it is different. This saves the memory.`], get: [2, 2, ([a, v]) => `Reads the variable ${c(v)} from the address ${c(a)}.`],
    put: [2, 2, ([a, v]) => `Writes the variable ${c(v)} to the address ${c(a)}, but only the bytes that are different.`], length: [0, 0, 'Size of the memory in bytes.'],
    begin: [0, 1, ([n]) => (n ? `Prepares ${c(n)} bytes. Needed on ESP boards.` : 'Start of the memory.')], commit: [0, 0, 'Saves the changes. Needed on ESP boards.'], end: [0, 0, 'End of the memory. On ESP boards: saves the changes and stops.'] } },
  LiquidCrystal: { text: 'Text display (LCD).', methods: { ...TEXT_OUT,
    begin: [2, 3, ([w, h]) => `Starts a display with ${w} columns and ${h} rows.`], clear: [0, 0, 'Clears the display and goes to the first place.'], home: [0, 0, 'Goes to the first place.'],
    setCursor: [2, 2, ([x, y]) => `Goes to column ${x}, row ${y}. Both count from 0.`], cursor: [0, 0, 'Shows the cursor.'], noCursor: [0, 0, 'Hides the cursor.'], blink: [0, 0, 'Makes the cursor blink.'], noBlink: [0, 0, 'Stops the blinking.'],
    display: [0, 0, 'Shows the text again.'], noDisplay: [0, 0, 'Hides the text without deleting it.'], scrollDisplayLeft: [0, 0, 'Moves the text one place to the left.'], scrollDisplayRight: [0, 0, 'Moves the text one place to the right.'],
    autoscroll: [0, 0, 'Moves the old text on with each new character.'], noAutoscroll: [0, 0, 'Stops moving the text on.'], leftToRight: [0, 0, 'Writes from left to right.'], rightToLeft: [0, 0, 'Writes from right to left.'],
    createChar: [2, 2, ([n]) => `Defines your own character with the number ${n} (0 to 7).`] } },
  Keyboard: { text: 'Lets the board act as a USB keyboard. It types into the computer, so keep a way to stop it.', methods: {
    begin: [0, 1, 'Starts to act as a keyboard.'], end: [0, 0, 'Stops acting as a keyboard.'], press: [1, 1, ([k]) => `Presses ${c(k)} and holds it.`], release: [1, 1, ([k]) => `Releases ${c(k)}.`], releaseAll: [0, 0, 'Releases all keys.'],
    print: [1, 2, ([v]) => `Types ${c(v)}.`], println: [0, 2, ([v]) => (v ? `Types ${c(v)} and presses Enter.` : 'Presses Enter.')], write: [1, 2, ([k]) => `Presses and releases ${c(k)}.`] } },
  Mouse: { text: 'Lets the board act as a USB mouse. Keep a way to stop it.', methods: {
    begin: [0, 0, 'Starts to act as a mouse.'], end: [0, 0, 'Stops acting as a mouse.'], click: [0, 1, 'Clicks. Without a value: the left button.'], move: [2, 3, ([x, y, w]) => `Moves the pointer by ${x} to the right and ${y} down${w ? `, and the wheel by ${w}` : ''}.`],
    press: [0, 1, 'Presses a button and holds it. Without a value: the left one.'], release: [0, 1, 'Releases a button. Without a value: the left one.'], isPressed: [0, 1, 'Checks whether a button is pressed. Without a value: the left one.'] } },
  String: { text: 'Text that can change its length.', methods: {
    charAt: [1, 1, ([n]) => `Character number ${n}, counted from 0.`], compareTo: [1, 1, ([s]) => `Compares with ${c(s)}. Gives 0 when both are equal.`], concat: [1, 1, ([s]) => `Adds ${c(s)} to the end.`], c_str: [0, 0, 'The text as a C string, for functions that need `const char*`.'],
    endsWith: [1, 1, ([s]) => `Checks whether the text ends with ${c(s)}.`], startsWith: [1, 2, ([s]) => `Checks whether the text starts with ${c(s)}.`], equals: [1, 1, ([s]) => `Checks whether the text is equal to ${c(s)}.`], equalsIgnoreCase: [1, 1, ([s]) => `Compares with ${c(s)}; capital and small letters count as equal.`],
    getBytes: [2, 3, ([b, n]) => `Copies up to ${n} bytes to ${c(b)}.`], toCharArray: [2, 3, ([b, n]) => `Copies up to ${n} characters to ${c(b)}.`], indexOf: [1, 2, ([s]) => `Place of the first ${c(s)}, counted from 0. Gives -1 when it is not found.`], lastIndexOf: [1, 2, ([s]) => `Place of the last ${c(s)}. Gives -1 when it is not found.`],
    length: [0, 0, 'Number of characters.'], remove: [1, 2, ([a, n]) => (n ? `Removes ${n} characters from place ${a} on.` : `Removes everything from place ${a} on.`)], replace: [2, 2, ([a, b]) => `Replaces every ${c(a)} with ${c(b)}.`], reserve: [1, 1, ([n]) => `Reserves memory for ${n} characters.`],
    setCharAt: [2, 2, ([n, v]) => `Sets character number ${n} to ${c(v)}.`], substring: [1, 2, ([a, b]) => (b ? `Part of the text from place ${a} up to, but without, place ${b}.` : `Part of the text from place ${a} to the end.`)],
    toInt: [0, 0, 'Turns the text into a whole number. Gives 0 when it does not start with a number.'], toFloat: [0, 0, 'Turns the text into a decimal number.'], toDouble: [0, 0, 'Turns the text into a decimal number.'],
    toLowerCase: [0, 0, 'Changes all letters to small ones.'], toUpperCase: [0, 0, 'Changes all letters to capitals.'], trim: [0, 0, 'Removes spaces at the start and end.'] } },
};
/** Objects that exist without a declaration, and their class. */
export const OBJECTS: Record<string, string> = { Serial: 'Serial', Serial1: 'Serial', Serial2: 'Serial', Serial3: 'Serial', SerialUSB: 'Serial', Wire: 'Wire', Wire1: 'Wire', SPI: 'SPI', EEPROM: 'EEPROM', Keyboard: 'Keyboard', Mouse: 'Mouse' };
/** Header of each library, to notice a missing `#include`. */
export const HEADERS: Record<string, string> = { SoftwareSerial: 'SoftwareSerial.h', Wire: 'Wire.h', SPI: 'SPI.h', Servo: 'Servo.h', EEPROM: 'EEPROM.h', LiquidCrystal: 'LiquidCrystal.h', Keyboard: 'Keyboard.h', Mouse: 'Mouse.h' };
export const LIBRARIES: Record<string, string> = {
  'Arduino.h': 'the Arduino functions. The IDE adds it to `.ino` files on its own; `.cpp` files need it', 'Servo.h': 'servo motors', 'Wire.h': 'the I2C bus', 'SPI.h': 'the SPI bus', 'EEPROM.h': 'memory that keeps its content without power', 'SoftwareSerial.h': 'serial connections on other pins', 'LiquidCrystal.h': 'text displays (LCD)',
  'Keyboard.h': 'a board that acts as a USB keyboard', 'Mouse.h': 'a board that acts as a USB mouse', 'SD.h': 'SD memory cards', 'Stepper.h': 'stepper motors', 'Ethernet.h': 'network over a cable', 'WiFi.h': 'Wi-Fi', 'avr/pgmspace.h': 'data in the flash memory', 'avr/interrupt.h': 'interrupts of AVR chips', 'avr/sleep.h': 'sleep modes of AVR chips', 'avr/wdt.h': 'the watchdog of AVR chips', 'avr/io.h': 'the registers of AVR chips',
};

export const CONSTANTS: Record<string, string> = {
  HIGH: 'On: 5 V or 3.3 V at an output. At an input: a voltage above about half of the supply.', LOW: 'Off: 0 V.', INPUT: 'Pin mode: read a signal.', OUTPUT: 'Pin mode: send a signal.', INPUT_PULLUP: 'Pin mode: read a signal, with a built-in resistor to the supply.', LED_BUILTIN: 'Pin of the LED on the board. On an Uno, this is pin 13.',
  true: 'True (1).', false: 'False (0).', NULL: 'A pointer to nothing.', nullptr: 'A pointer to nothing.', RISING: 'When the pin changes from LOW to HIGH.', FALLING: 'When the pin changes from HIGH to LOW.', CHANGE: 'When the pin changes.', MSBFIRST: 'The largest bit comes first.', LSBFIRST: 'The smallest bit comes first.',
  HEX: 'Hexadecimal (base 16).', BIN: 'Binary (base 2).', OCT: 'Octal (base 8).', DEC: 'Decimal (base 10).', PI: 'The number 3.14159…', HALF_PI: 'Half of pi.', TWO_PI: 'Two times pi.', DEFAULT: 'Usual reference: the supply voltage of the board.', INTERNAL: 'Built-in reference voltage, 1.1 V on an Uno.', EXTERNAL: 'Reference is the voltage on the AREF pin. At most 5 V.',
  SPI_MODE0: 'SPI clock mode 0.', SPI_MODE1: 'SPI clock mode 1.', SPI_MODE2: 'SPI clock mode 2.', SPI_MODE3: 'SPI clock mode 3.', SERIAL_8N1: '8 data bits, no parity, 1 stop bit. This is the default.', this: 'The object that the function belongs to.',
};

export const TYPES: Record<string, string> = {
  void: 'no value', int: 'whole number: -32,768 to 32,767 on an Uno, larger on 32-bit boards', 'unsigned int': 'whole number without a sign: 0 to 65,535 on an Uno, larger on 32-bit boards', long: 'whole number: about -2 to 2 billion', 'unsigned long': 'whole number without a sign: 0 to about 4 billion',
  short: 'whole number: -32,768 to 32,767', 'unsigned short': 'whole number without a sign: 0 to 65,535', 'long long': 'whole number with 64 bits', 'unsigned long long': 'whole number with 64 bits, without a sign', char: 'one character', 'unsigned char': 'number from 0 to 255', 'signed char': 'number from -128 to 127', byte: 'number from 0 to 255', word: 'whole number without a sign: 0 to 65,535 on an Uno',
  bool: 'true or false', boolean: 'true or false', float: 'decimal number with about 7 correct digits', double: 'decimal number, on an Uno the same as `float`', size_t: 'size in bytes', String: 'text that can change its length', auto: 'type that the compiler finds out',
  uint8_t: 'number from 0 to 255', int8_t: 'number from -128 to 127', uint16_t: 'number from 0 to 65,535', int16_t: 'number from -32,768 to 32,767', uint32_t: 'number from 0 to about 4 billion', int32_t: 'number from about -2 to 2 billion', uint64_t: 'whole number with 64 bits, without a sign', int64_t: 'whole number with 64 bits', wchar_t: 'one wide character',
};
