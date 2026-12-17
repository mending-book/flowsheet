// The binary arithmetic coder of share-link format version 1 (ADR-0015), and
// the logistic functions its model mixes with.
//
// Once a link is out, its reader must give the same bits forever, in every
// browser. So everything here uses only arithmetic that every browser does
// alike: whole numbers (`Math.imul`, shifts), and `+ - * /` on doubles, which
// JavaScript rounds the same everywhere. Never `Math.exp`, `Math.log`, or
// `Math.pow`, whose last digits differ between browsers. Every number here is
// part of the format.

/** e^x from `+ - * /` alone: halve x until it is small, sum its series, and square the sum back. */
function exp(x: number): number {
	let small = x;
	let halvings = 0;
	while (Math.abs(small) > 0.5) {
		small /= 2;
		halvings++;
	}
	let sum = 1;
	let term = 1;
	for (let n = 1; n < 14; n++) {
		term = (term * small) / n;
		sum += term;
	}
	for (; halvings > 0; halvings--) sum *= sum;
	return sum;
}

/** How many steps of `squashTable` make 1 of the logistic function's input. */
const steps = 170;
const middle = 2048;

/** The logistic function 1 / (1 + e^-x), at x from -2048/170 to 2048/170 in steps of 1/170. */
const squashTable = Float64Array.from(
	{ length: 2 * middle + 1 },
	(_, i) => 1 / (1 + exp(-(i - middle) / steps)),
);

/** The logistic function: a probability from a sum of stretched ones. */
export function squash(x: number): number {
	const at = Math.max(0, Math.min(2 * middle - 0.001, x * steps + middle));
	const i = Math.floor(at);
	const below = squashTable[i] ?? 0;
	const above = squashTable[i + 1] ?? 0;
	return below + (above - below) * (at - i);
}

/** `stretch` at the middle of each 4096th of the probabilities. */
const stretchTable = (() => {
	const table = new Float64Array(4096);
	let j = 0;
	for (let i = 0; i < 4096; i++) {
		const p = (i + 0.5) / 4096;
		while (j < 4096 && (squashTable[j] ?? 1) < p) j++;
		table[i] = (j - middle) / steps;
	}
	return table;
})();

/** The inverse of `squash`: ln(p / (1 - p)), in 4096 steps. */
export function stretch(p: number): number {
	return stretchTable[Math.min(4095, Math.floor(p * 4096))] ?? 0;
}

/**
 * Codes one bit at a time, each with the probability a model gives that it is
 * 1, so that a bit it saw coming costs little. The writer and the reader both
 * call `code` with the same probabilities in the same order.
 */
export interface Coder {
	/**
	 * Codes a bit that is 1 with probability `p`: writes `bit`, or reads one
	 * when `bit` is undefined. Returns the bit.
	 */
	code(p: number, bit?: number): number;
}

/** The least probability `code` gives either value of a bit, so no bit costs more than 16 bits. */
const least = 1 / 65536;

/**
 * The interval coding works in, `low` to `high`, as whole numbers of 32 bits.
 * Once both start with the same byte, that byte can't change any more and is
 * shifted out.
 */
abstract class Interval {
	protected low = 0;
	protected high = 0xffffffff;
	/** How many bits were coded. */
	decisions = 0;
	/** A hash of every bit coded so far, which the reader checks against the writer's. */
	hash = 0x811c9dc5;

	/** Where the interval splits for a bit that is 1 with probability `p`: up to `mid` for 1. */
	protected mid(p: number): number {
		const clamped = Math.min(Math.max(p, least), 1 - least);
		return this.low + Math.floor((this.high - this.low) * clamped);
	}

	/** Narrows the interval to the side of `bit`, and shifts out the bytes it settled. */
	protected narrow(bit: number, mid: number): void {
		if (bit) this.high = mid;
		else this.low = mid + 1;
		this.decisions++;
		this.hash = Math.imul(this.hash ^ (bit + 1), 0x01000193);
		while (((this.low ^ this.high) & 0xff000000) === 0) {
			this.shift(this.high >>> 24);
			this.low = (this.low << 8) >>> 0;
			this.high = ((this.high << 8) | 255) >>> 0;
		}
	}

	/** Shifts out the settled first byte, `byte`. */
	protected abstract shift(byte: number): void;
}

/** Writes bits as bytes. */
export class Encoder extends Interval implements Coder {
	private readonly bytes: number[] = [];

	code(p: number, bit?: number): number {
		if (bit !== 0 && bit !== 1) throw new Error("Expected a bit to write");
		this.narrow(bit, this.mid(p));
		return bit;
	}

	protected shift(byte: number): void {
		this.bytes.push(byte);
	}

	/**
	 * The bytes written, ended with one byte. The reader reads 255 past the end,
	 * so that byte followed by 255s is in the interval: the first byte of `high`
	 * is above the first byte of `low`.
	 */
	end(): Uint8Array<ArrayBuffer> {
		return Uint8Array.from([...this.bytes, this.low >>> 24]);
	}
}

/**
 * The bytes past the end that the reader of a whole payload reads: it starts
 * with 4, and the writer ends with 1.
 */
const pastEnd = 3;

/** Reads the bits an `Encoder` wrote. */
export class Decoder extends Interval implements Coder {
	private readonly bytes: Uint8Array;
	private readonly budget: number;
	/** The next byte to read. */
	private at = 0;
	/** The first 4 bytes not yet shifted out. */
	private value = 0;

	/**
	 * Reads `bytes`. Throws once it has read more than `budget` bits, or more
	 * past their end than a whole payload makes it, so a cut-off or changed
	 * payload can't keep it reading.
	 */
	constructor(bytes: Uint8Array, budget: number) {
		super();
		this.bytes = bytes;
		this.budget = budget;
		for (let i = 0; i < 4; i++) {
			this.value = ((this.value << 8) | this.next()) >>> 0;
		}
	}

	code(p: number): number {
		if (this.decisions >= this.budget) {
			throw new Error("The payload holds less than it claims");
		}
		const mid = this.mid(p);
		const bit = this.value <= mid ? 1 : 0;
		this.narrow(bit, mid);
		return bit;
	}

	protected shift(): void {
		this.value = ((this.value << 8) | this.next()) >>> 0;
	}

	/** How many more bits it may read. */
	get room(): number {
		return this.budget - this.decisions;
	}

	private next(): number {
		const at = this.at++;
		if (at >= this.bytes.length + pastEnd) {
			throw new Error("The payload ends too soon");
		}
		return this.bytes[at] ?? 255;
	}

	/** Throws unless the bits read so far are all the payload holds. */
	end(): void {
		if (this.at - pastEnd !== this.bytes.length) {
			throw new Error("Data is left over");
		}
	}
}
