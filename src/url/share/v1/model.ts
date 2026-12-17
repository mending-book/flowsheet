import { type Coder, squash, stretch } from "./coder";

// The model of share-link format version 1 (ADR-0015): several small models each
// guess the next bit from something different, a context, and their guesses
// are mixed, with weights that learn as it goes. The writer and the reader run
// this same code, so they make the same guesses. Every number here is part of
// the format, and only arithmetic every browser does alike is used, as
// `coder.ts` says.

/** How many probabilities the model keeps: what each context has seen, by the context's hash. */
const tableBits = 22;
const tableMask = (1 << tableBits) - 1;

/** The weight each input starts with. */
const firstWeight = 0.12;
/** How fast the weights learn. */
const learningRate = 0.006;
/** How fast a probability follows what its context sees: by 1 / (count + `adaptation`). */
const adaptation = 1.1;
/** The most a context's count goes up to, so it keeps following: contexts at odd places follow slowly, at even places fast. */
const slowLimit = 250;
const fastLimit = 12;
/** The count up to which the refined probability's contexts go. */
const refineLimit = 100;
/** How much of the final probability comes from the refined one. */
const refineShare = 0.25;

/** The most contexts one bit can have. */
const mostContexts = 40;

/** A hash of `text`, from `seed`. */
export function hashText(text: string, seed: number): number {
	let hash = seed;
	for (let i = 0; i < text.length; i++) {
		hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	}
	return hash;
}

/** `hash` mixed with `n`. */
export function mixHash(hash: number, n: number): number {
	let mixed = Math.imul(hash ^ n, 0x9e3779b1);
	mixed ^= mixed >>> 15;
	mixed = Math.imul(mixed, 0x85ebca6b);
	return mixed ^ (mixed >>> 13);
}

/** What a context is made of: any values, written as `String` writes them. */
export type Context = string | number | boolean | undefined;

/** 2 to the power of each whole number up to 53, made by doubling. */
const powersOfTwo = Array.from({ length: 54 }, (_, n) => {
	let power = 1;
	for (let i = 0; i < n; i++) power *= 2;
	return power;
});

/** The longest a number's binary digits can be, so it stays a safe integer. */
const longestNumber = 52;

/**
 * Codes bits, symbols, numbers, and flags through a `Coder`, each guessed
 * from its contexts. A value to write is given; a value to read is left
 * undefined. Each method returns the value.
 *
 * Bits of the same `set` share the weights their contexts' guesses are mixed
 * with, so they must all have as many contexts. Contexts are told apart only
 * by their text and their place in the list, so the same context in two sets
 * shares what it has seen.
 */
export class Model {
	private readonly coder: Coder;
	private readonly probabilities = new Float32Array(1 << tableBits).fill(0.5);
	private readonly counts = new Uint8Array(1 << tableBits);
	private readonly sets = new Map<
		string,
		{ weights: Float64Array; hash: number }
	>();
	private readonly inputs = new Float64Array(2 * mostContexts);
	private readonly slots = new Int32Array(mostContexts);

	constructor(coder: Coder) {
		this.coder = coder;
	}

	/** The hashes of `contexts`, for `bit`. */
	hashes(contexts: Context[]): number[] {
		return contexts.map((context, i) =>
			hashText(String(context), 0x811c9dc5 ^ i),
		);
	}

	/**
	 * Codes one bit of `set`, guessed from the contexts with `hashes`, each at
	 * `node`: where the bit is in what is being coded. The contexts from the
	 * place `general.from` on are at `general.node` instead, so what they saw
	 * counts wherever else the bit is, such as at the same bit of any index.
	 */
	bit(
		set: string,
		hashes: number[],
		node: number,
		bit?: number,
		general?: { from: number; node: number },
	): number {
		const generalFrom = general?.from ?? Number.POSITIVE_INFINITY;
		const n = hashes.length;
		if (n > mostContexts) throw new Error("Too many contexts");
		const { probabilities, counts, inputs, slots } = this;
		let shared = this.sets.get(set);
		if (!shared) {
			shared = {
				weights: new Float64Array(2 * n).fill(firstWeight),
				hash: hashText(set, 77),
			};
			this.sets.set(set, shared);
		}
		const { weights } = shared;
		if (weights.length !== 2 * n) {
			throw new Error(`The bits of ${set} must all have as many contexts`);
		}

		let sum = 0;
		let seen = 0;
		for (let i = 0; i < n; i++) {
			const slot =
				mixHash(
					(hashes[i] ?? 0) + i * 7919,
					i >= generalFrom ? (general?.node ?? 0) : node,
				) & tableMask;
			slots[i] = slot;
			const count = counts[slot] ?? 0;
			const p = probabilities[slot] ?? 0.5;
			if (count) {
				seen++;
				inputs[2 * i] = stretch(p);
				inputs[2 * i + 1] = (p - 0.5) * (count > 30 ? 6 : count * 0.2 + 0.6);
			} else {
				inputs[2 * i] = 0;
				inputs[2 * i + 1] = 0;
			}
			sum +=
				(weights[2 * i] ?? 0) * (inputs[2 * i] ?? 0) +
				(weights[2 * i + 1] ?? 0) * (inputs[2 * i + 1] ?? 0);
		}
		const mixed = squash(sum);
		const refineSlot =
			mixHash(
				shared.hash,
				Math.round(Math.max(-8, Math.min(8, sum)) * 3) * 64 + seen,
			) & tableMask;
		const refined =
			(counts[refineSlot] ?? 0) > 3
				? (probabilities[refineSlot] ?? 0.5)
				: mixed;
		const coded = this.coder.code(
			mixed * (1 - refineShare) + refined * refineShare,
			bit,
		);

		const error = (coded - mixed) * learningRate;
		for (let i = 0; i < 2 * n; i++) {
			weights[i] = (weights[i] ?? 0) + error * (inputs[i] ?? 0);
		}
		for (let i = 0; i < n; i++) {
			this.learn(slots[i] ?? 0, i % 2 ? slowLimit : fastLimit, coded);
		}
		this.learn(refineSlot, refineLimit, coded);
		return coded;
	}

	private learn(slot: number, limit: number, bit: number): void {
		const count = this.counts[slot] ?? 0;
		const p = this.probabilities[slot] ?? 0.5;
		this.probabilities[slot] = Math.min(
			Math.max(p + (bit - p) / (count + adaptation), 0.0002),
			0.9998,
		);
		if (count < limit) this.counts[slot] = count + 1;
	}

	/** Codes a symbol of `bits` bits, from its first bit. */
	symbol(
		set: string,
		bits: number,
		contexts: Context[],
		value?: number,
	): number {
		const hashes = this.hashes(contexts);
		let node = 1;
		for (let i = bits - 1; i >= 0; i--) {
			const bit = value === undefined ? undefined : (value >> i) & 1;
			node = node * 2 + this.bit(set, hashes, node, bit);
		}
		return node - (1 << bits);
	}

	/**
	 * Codes a whole number of 0 or above, below 2^53 - 1: how many binary
	 * digits it has, and then the digits.
	 */
	number(set: string, contexts: Context[], value?: number): number {
		const hashes = this.hashes([...contexts, "z"]);
		const plus1 = value === undefined ? undefined : value + 1;
		const length = plus1 === undefined ? undefined : binaryLength(plus1) - 1;
		let digits = 0;
		while (
			this.bit(
				`${set}L`,
				hashes,
				1000 + digits,
				length === undefined ? undefined : digits < length ? 1 : 0,
			)
		) {
			digits++;
			if (digits > longestNumber) throw new Error("A number is too large");
		}
		let read = 1;
		for (let i = digits - 1; i >= 0; i--) {
			const bit =
				plus1 === undefined
					? undefined
					: Math.floor(plus1 / (powersOfTwo[i] ?? 1)) % 2;
			read =
				read * 2 +
				this.bit(`${set}B`, hashes, 2000 + digits * 65536 + read, bit);
		}
		return read - 1;
	}

	/** Codes a yes or no, as 1 or 0. */
	flag(set: string, contexts: Context[], value?: boolean): boolean {
		const bit = value === undefined ? undefined : value ? 1 : 0;
		return this.bit(set, this.hashes(contexts), 1, bit) === 1;
	}
}

/** How many binary digits `n`, a whole number above 0, has. */
function binaryLength(n: number): number {
	let length = 0;
	while ((powersOfTwo[length] ?? Number.POSITIVE_INFINITY) <= n) length++;
	return length;
}
