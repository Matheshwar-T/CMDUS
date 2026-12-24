import { describe, expect, it } from 'vitest';
import categories from '../data/categories.json';
import sheets from '../data/cheatsheets.json';
import tips from '../data/tips.json';
import { looksLikeArduino } from '../src/engine/arduino';
import { detect } from '../src/engine/detect';
import { explain } from '../src/engine/explain';
import type { Environment, SyntaxNode } from '../src/engine/types';
import { analogVoltage, ledResistor, timer1 } from '../src/toolbox/arduino';

const flat = (ns: SyntaxNode[]): SyntaxNode[] => ns.flatMap(n => [n, ...flat(n.children)]);
const ino = (s: string) => explain(s, 'arduino');
const text = (s: string, raw: string, env: Environment = 'arduino') => flat(explain(s, env).nodes).find(n => n.raw === raw)?.explanation;
const messages = (s: string) => ino(s).diagnostics.map(d => d.message).join('\n');
const sketch = (setup: string, loop = '', top = '') => `${top}\nvoid setup() {\n${setup}\n}\nvoid loop() {\n${loop}\n}`;

const FULL = `#include <Servo.h>
#define LED 13
Servo arm;
const int button = 2;
volatile bool pressed = false;
unsigned long last = 0;
int values[3] = {1, 2, 3};
void onPress() { pressed = true; }
int average(int a, int b = 2) { return (a + b) / 2; }
class Lamp {
public:
  Lamp(int p) : pin(p) {}
  void on() { digitalWrite(pin, HIGH); }
private:
  int pin;
};
Lamp lamp(4);
void setup() {
  Serial.begin(9600);
  pinMode(LED, OUTPUT); // comment
  arm.attach(9);
  attachInterrupt(digitalPinToInterrupt(button), onPress, FALLING);
}
void loop() {
  if (millis() - last >= 1000UL) {
    last = millis();
    Serial.println(analogRead(A0) * (5.0 / 1023), 2);
  } else if (pressed) { pressed = false; lamp.on(); }
  for (int i = 0; i < 3; i++) analogWrite(9, values[i]);
  switch (average(1, 2)) { case 1: delay(10); break; default: break; }
  do { delayMicroseconds(5); } while (digitalRead(button) == LOW);
}`;

describe('Arduino sketches', () => {
  it('explains a whole sketch without a message', () => {
    const r = explain(FULL);
    expect(r.env).toBe('arduino');
    expect(r.diagnostics).toEqual([]);
    const all = flat(r.nodes);
    expect(all.filter(n => n.confidence === 'unknown')).toEqual([]);
    for (const n of all) expect(n.raw).toBe(FULL.slice(n.start, n.end));
  });
  it.each([
    ['pinMode(LED, OUTPUT)', 'an output'], ['pin(p)', 'Gives `pin` the start value `p`'], ['arm.attach(9)', 'Connects the servo to pin `9`'], ['lamp.on()', 'Calls the function `on` of `lamp`'], ['average(1, 2)', 'of this sketch'], ['#define LED 13', 'Replaces each `LED` with `13`'],
    ['// comment', 'Comment'], ['1000UL', 'without a sign'], ['A0', 'Analog input 0'], ['<Servo.h>', 'Header'], ['delay(10)', 'Waits 10 ms'],
  ])('%s', (raw, part) => { expect(text(FULL, raw)).toContain(part); });
  it('says what the values mean', () => {
    expect(text('digitalWrite(13, LOW);', 'digitalWrite(13, LOW)')).toBe('Switches pin `13` off (LOW: 0 V).');
    expect(text('delay(1500);', 'delay(1500)')).toContain('1500 ms (1.5 s)');
    expect(text('analogWrite(9, 128);', 'analogWrite(9, 128)')).toContain('50 %');
    expect(text('int x = 0xFF;', '0xFF')).toContain('255');
  });
  it('never guesses functions it does not know', () => {
    const n = flat(ino('strip.show(); foo(1);').nodes).filter(x => x.confidence === 'unknown').map(x => x.raw);
    expect(n).toEqual(['strip.show()', 'foo(1)']);
  });
  it.each([
    [sketch('pinMode(1, OUTPUT)\ndelay(1);'), 'semicolon'], ['int a = 1\nint b = 2;', 'semicolon'], [sketch('digitalwrite(13, HIGH);'), '`digitalWrite`: capital'], ['serial.begin(9600);', '`Serial`: capital'], [sketch('Serial.Begin(9600);'), '`Serial.begin`: capital'],
    ['pinMode(13);', 'needs 2 values, but has 1'], ['if (x = 5) { delay(1); }', 'Use `==`'], ['if (x == 5); { delay(1); }', 'ends the `if`'], [sketch('Serial.println("a");'), '`Serial.begin(9600)` is missing'], [sketch('delay(60 * 1000);'), '60UL'],
    ['analogWrite(9, 300);', '0 to 255'], ['int t = millis();', '`unsigned long`'], ['attachInterrupt(digitalPinToInterrupt(2), f(), RISING);', 'without brackets'], ['attachInterrupt(2, f, RISING);', 'digitalPinToInterrupt'],
    [sketch('attachInterrupt(digitalPinToInterrupt(2), f, RISING);', '', 'int n;\nvoid f() { n++; }'), '`volatile`'], [sketch('attachInterrupt(digitalPinToInterrupt(2), f, RISING);', '', 'void f() { delay(5); }'), 'does not work in an interrupt'],
    [sketch('s.attach(9);', '', 'Servo s;'), '#include <Servo.h>'], ['#define LED 13;\n', 'semicolon becomes part'], ['switch (x) { case 1: delay(1); case 2: break; }', 'No `break`'], ['int x = 010;', 'octal'], ['for (int i = 0, i < 3, i++) {}', 'separated by semicolons'],
    ['byte b = 300;', 'limit is 255'], ['int i = 40000;', '32,767'], ['int f = 3.7;', 'whole numbers'], ['int f() { delay(1); }', 'no `return`'], ['void setup() {}', 'void loop()'], [`delay(1);\n${sketch('')}`, 'inside a function'], ['Serial.println(“hi”);', 'straight quotes'], ['struct P { int x; }\nint y;', 'after the `}`'],
  ])('warns: %s', (s, part) => { expect(messages(s)).toContain(part); });
  it('reports an unclosed bracket once', () => { expect(ino('void setup() {\n  delay(1);\n').diagnostics.map(d => d.message)).toEqual(['This `{` is not closed. A `}` is missing.']); });
  it('reports a too large product once', () => { expect(ino(sketch('delay(60 * 1000);')).diagnostics).toHaveLength(1); });
  it.each(['while (!Serial);', '#define SERIAL Serial\nSERIAL.println(1);', 'x = (int) 3.5; y = b ? 1 : 2;', 'const char* names[] = {"a", "b"};', 'std::vector<int> v; for (auto &x : v) delay(x);', 'ISR(TIMER1_COMPA_vect) { PORTB ^= (1 << 5); }', 'unsigned long t = 60UL * 1000;', 'typedef struct { int a; } P; P p; p.a = 3;', 'enum State { OFF, ON = 5 }; State s = OFF;', 'int max3(int a, int b);', 'switch (x) { case 1: case 2: delay(1); break; }'])('accepts: %s', s => { expect(ino(s).diagnostics).toEqual([]); });
  it('is found automatically, and other languages are not taken for it', () => {
    for (const s of ['void loop() {\n}', 'digitalWrite(13, HIGH);', '#include <Wire.h>\nint a;', '// Blink\nvoid setup() {}']) expect(detect(s)[0].env).toBe('arduino');
    for (const s of ['grep "pinMode(" a.ino', 'arduino-cli compile Blink', '#include <stdio.h>', 'const setup = () => {}', 'function setup() {}', '# void setup()', '{"void loop()":1}']) expect(looksLikeArduino(s)).toBe(false);
  });
  it('stays fast and exact on hostile input', () => {
    for (const s of ['a('.repeat(9000), '{'.repeat(19000), 'if(a)'.repeat(4000), 'else '.repeat(4000), 'int a,'.repeat(3000), 'a<'.repeat(9000), '((((a))))'.repeat(2000), 'a.b('.repeat(5000), '1*'.repeat(9000), 'void f(){'.repeat(2000), 'case 1:'.repeat(2800), 'const '.repeat(3000), 'switch(a){case 1:'.repeat(1100), '#define a \\\n'.repeat(1600), 'enum{a,'.repeat(2500), "'".repeat(19000), 'do '.repeat(6000), 'a\n'.repeat(9000), 'template<'.repeat(2000), '/*'.repeat(9000), ' '.repeat(19000) + 'x']) {
      const t = performance.now(), r = ino(s); detect(s);
      expect([s.slice(0, 12), performance.now() - t < 1500]).toEqual([s.slice(0, 12), true]);
      for (const n of flat(r.nodes)) if (n.raw !== s.slice(n.start, n.end)) throw new Error(s.slice(0, 12));
    }
  });
  it('survives names from the object prototype', () => { expect(() => ino('constructor(1); toString(); Serial.constructor(); __proto__.x(); String valueOf; valueOf.hasOwnProperty(1);')).not.toThrow(); });
});

describe('Arduino commands', () => {
  it.each([
    'arduino-cli compile --fqbn arduino:avr:uno --warnings all -e Blink', 'arduino-cli upload -p COM3 -b arduino:avr:uno Blink', 'arduino-cli lib install Servo@1.2.2 --no-deps', 'arduino-cli core install arduino:avr esp32:esp32', 'arduino-cli config set library.enable_unsafe_install true', 'arduino-cli profile lib add Servo -m uno', 'arduino-cli monitor -p /dev/ttyACM0 -c baudrate=115200',
    'avrdude -c arduino -p m328p -P /dev/ttyACM0 -b 115200 -D -U flash:w:a.hex:i', 'avrdude -c usbasp -p m328p -vv -t', 'esptool --chip esp32 -p COM3 write-flash -z --flash-mode dio 0x1000 boot.bin 0x10000 app.bin', 'esptool.py --port COM3 write_flash --flash_size detect 0x0 a.bin', 'esptool erase-region 0x9000 0x6000',
    'pio run -e uno -t upload --upload-port COM3', 'platformio device monitor -b 115200 -f time --rts 0', 'pio pkg install -l bblanchon/ArduinoJson', 'pio test -e native -vv', 'pio project init --board uno --ide vscode', 'pio system completion install bash', 'pio remote agent start -n desk',
  ])('%s', s => { const r = explain(s, 'bash'); expect(r.diagnostics.filter(d => d.severity === 'error')).toEqual([]); expect(flat(r.nodes).filter(n => n.confidence === 'unknown' || n.confidence === 'tldr').map(n => n.raw)).toEqual([]); });
  it('marks commands that erase', () => { for (const s of ['esptool erase-flash', 'avrdude -c usbasp -p m328p -e', 'esptool write-flash 0 a.bin']) expect(explain(s, 'bash').risks).toContain('data-loss'); });
});

describe('Arduino calculator', () => {
  it('finds the resistor for an LED', () => {
    expect(ledResistor(5, 2, 10)).toMatchObject({ exact: 300, standard: 330 });
    expect(ledResistor(5, 1.7, 10).standard).toBe(330);
    expect(ledResistor(12, 2, 11).standard).toBe(1000);
    expect(ledResistor(5, 4.99, 20).standard).toBe(0.56);
    for (const [a, b, c] of [[2, 3, 10], [5, 2, 0], [NaN, 2, 10]]) expect(() => ledResistor(a, b, c)).toThrow();
  });
  it('converts analogRead to volts', () => { expect(analogVoltage(1023, 5, 10)).toBe(5); expect(analogVoltage(0, 3.3, 12)).toBe(0); expect(() => analogVoltage(1024, 5, 10)).toThrow('0 to 1023'); });
  it('sets Timer1', () => {
    expect(timer1(1)).toMatchObject({ prescaler: 256, compare: 62499, actual: 1 });
    expect(timer1(1000)).toMatchObject({ prescaler: 1, compare: 15999 });
    expect(ino(timer1(2).code).diagnostics).toEqual([]);
    expect(() => timer1(0.01)).toThrow('Timer1 can do'); expect(() => timer1(16e6)).toThrow('Timer1 can do');
  });
});

describe('Arduino content', () => {
  const sheet = (sheets as { id: string; env: string; sections: { title: string; env?: string; blocks: { type: string; code?: string; env?: string; rows?: string[][] }[] }[] }[]).find(s => s.id === 'arduino')!;
  it('has a sheet, tip and category', () => { expect((tips as { id: string }[]).some(t => t.id === 'arduino')).toBe(true); expect((categories as { id: string; commands: string[] }[]).find(c => c.id === 'arduino')!.commands).toContain('arduino-cli'); });
  it('explains all code of the sheet without a message', () => {
    for (const s of sheet.sections) for (const b of s.blocks) {
      const env = (b.env ?? s.env ?? sheet.env) as Environment;
      for (const c of b.code ? (env === 'arduino' ? [b.code] : b.code.split('\n')) : (b.rows ?? []).map(r => r[0])) {
        const r = explain(c, env);
        expect([c, r.diagnostics, flat(r.nodes).filter(n => n.confidence === 'unknown').map(n => n.raw)]).toEqual([c, [], []]);
      }
    }
  });
});
