/** Small calculations for Arduino circuits and timers. */

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];

const positive = (n: number, what: string) => { if (!Number.isFinite(n) || n <= 0) throw new Error(`${what} must be larger than 0.`); return n; };

/** Resistor for an LED: exact value, next larger value that is sold (E12), and the power it turns into heat. */
export function ledResistor(supply: number, led: number, milliamps: number): { exact: number; standard: number; current: number; power: number } {
  positive(supply, 'The supply voltage'); positive(led, 'The voltage of the LED'); positive(milliamps, 'The current');
  if (led >= supply) throw new Error('The supply voltage must be larger than the voltage of the LED.');
  const exact = ((supply - led) / milliamps) * 1000;
  let scale = 10 ** Math.floor(Math.log10(exact) - 1);
  let standard = E12.map(v => v * scale).find(v => v >= exact * (1 - 1e-9));
  if (standard === undefined) { scale *= 10; standard = E12[0] * scale; }
  const amps = (supply - led) / standard;
  return { exact, standard: +standard.toPrecision(3), current: amps * 1000, power: amps * amps * standard };
}

/** Voltage for a result of analogRead. `bits` is the size of the result: 10 on an Uno, 12 on an ESP32. */
export function analogVoltage(value: number, reference: number, bits: number): number {
  positive(reference, 'The reference voltage');
  const max = 2 ** bits - 1;
  if (!Number.isInteger(value) || value < 0 || value > max) throw new Error(`With ${bits} bits, the value is a whole number from 0 to ${max}.`);
  return (value * reference) / max;
}

/** Settings of Timer1 (16 bits, ATmega328P) that call an interrupt at this frequency. */
export function timer1(hertz: number, clock = 16_000_000): { prescaler: number; compare: number; actual: number; code: string } {
  positive(hertz, 'The frequency'); positive(clock, 'The clock');
  const BITS: Record<number, string> = { 1: '(1 << CS10)', 8: '(1 << CS11)', 64: '(1 << CS11) | (1 << CS10)', 256: '(1 << CS12)', 1024: '(1 << CS12) | (1 << CS10)' };
  for (const prescaler of [1, 8, 64, 256, 1024]) {
    const compare = Math.round(clock / (prescaler * hertz)) - 1;
    if (compare > 65535) continue;
    if (compare < 1) break;
    const actual = clock / (prescaler * (compare + 1));
    return { prescaler, compare, actual, code: `volatile bool tick = false;

ISR(TIMER1_COMPA_vect) {
  tick = true;
}

void setup() {
  noInterrupts();
  TCCR1A = 0;
  TCCR1B = (1 << WGM12) | ${BITS[prescaler]};
  TCNT1 = 0;
  OCR1A = ${compare};
  TIMSK1 |= (1 << OCIE1A);
  interrupts();
}

void loop() {
  if (tick) {
    tick = false;
    // Your code: runs with ${+actual.toPrecision(6)} Hz.
  }
}
` };
  }
  throw new Error(`Timer1 can do ${+(clock / (1024 * 65536)).toPrecision(3)} Hz to ${clock / 2} Hz with this clock.`);
}
