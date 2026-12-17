import type { Context, Model } from "./model";

// How share-link format version 1 (ADR-0015) codes text: one character at a time,
// each a symbol of 7 bits guessed from the characters before it, and for IDs
// also from the IDs before it. Every number and every order here is part of
// the format.

/**
 * The characters with a symbol of their own, from symbol 1: those of Minecraft
 * IDs first, then the rest of the printable ASCII characters. Symbol 0 ends a
 * text, and `escapeSymbol` stands before any other UTF-16 code unit, which follows
 * as a number.
 */
const alphabet = (() => {
	const first = "abcdefghijklmnopqrstuvwxyz0123456789_:/#.- ";
	let rest = "";
	for (let code = 0x20; code < 0x7f; code++) {
		const char = String.fromCharCode(code);
		if (!first.includes(char)) rest += char;
	}
	return first + rest;
})();
const symbolBits = 7;
const end = 0;
const escapeSymbol = alphabet.length + 1;
const symbolOf = new Map([...alphabet].map((char, i) => [char, i + 1]));

/** What contexts show for a guess that no longer fits, or for no guess. */
const noGuess = "￿";

/**
 * The longest ID that guesses are made from or for. Longer IDs are coded as
 * well, only without them, so a link with a very long ID can't make reading
 * slow.
 */
export const longestGuessed = 100;

/** The words of an ID: the parts between `_`, `:`, and `/`. */
export function wordsOf(id: string): string[] {
	return id.split(/[_:/]/);
}

/** The last word of an ID, such as `planks` in `minecraft:oak_planks`. */
export function lastWord(id: string): string {
	return wordsOf(id).at(-1) ?? "";
}

/**
 * What turns ID `from` into ID `to`, such as `oak` → `birch` from
 * `minecraft:oak_planks` to `minecraft:birch_planks`: the words between their
 * common start and their common end. `same` counts the words and separators
 * they share, not their first word when it is the same.
 */
export interface Difference {
	from: string;
	to: string;
	same: number;
}

const noDifference: Difference = { from: "", to: "", same: 0 };

export function difference(from: string, to: string): Difference {
	if (from.length > longestGuessed || to.length > longestGuessed) {
		return noDifference;
	}
	const x = from.split(/([_:/])/);
	const y = to.split(/([_:/])/);
	let start = 0;
	while (start < x.length && start < y.length && x[start] === y[start]) {
		start++;
	}
	let tail = 0;
	while (
		tail < x.length - start &&
		tail < y.length - start &&
		x[x.length - 1 - tail] === y[y.length - 1 - tail]
	) {
		tail++;
	}
	return {
		from: x.slice(start, x.length - tail).join(""),
		to: y.slice(start, y.length - tail).join(""),
		same: start + tail - (x[0] === y[0] ? 2 : 0),
	};
}

/** `id` changed as `difference` says, such as `minecraft:birch_stairs` from `minecraft:oak_stairs`: the same when it can't be. */
export function swap(id: string, { from, to }: Difference): string {
	if (from === "" || id.length > longestGuessed || !id.includes(from)) {
		return id;
	}
	return id.replace(from, () => to);
}

/** Adds `value` to the list at `key`. */
export function listUnder<K, V>(map: Map<K, V[]>, key: K, value: V): void {
	const list = map.get(key);
	if (list) list.push(value);
	else map.set(key, [value]);
}

/**
 * Codes the characters of a text, one symbol each, and then its end; a code
 * unit without a symbol as `escapeSymbol` and then its number. `contextsOf` gives
 * the contexts of the next symbol; `coded` is told each character coded.
 */
function codeCharacters(
	model: Model,
	set: string,
	value: string | undefined,
	contextsOf: () => Context[],
	coded: (char: string) => void,
): string {
	let text = "";
	/** The last code unit coded after `escapeSymbol`. */
	let lastEscaped = 0;
	for (let i = 0; ; i++) {
		const char = value?.[i];
		const symbol = model.symbol(
			set,
			symbolBits,
			contextsOf(),
			value === undefined
				? undefined
				: char === undefined
					? end
					: (symbolOf.get(char) ?? escapeSymbol),
		);
		if (symbol === end) return text;
		let read: string;
		if (symbol === escapeSymbol) {
			const unit = model.number("e", [lastEscaped >> 8], char?.charCodeAt(0));
			lastEscaped = unit;
			read = String.fromCharCode(unit);
			if (unit > 0xffff || symbolOf.has(read)) {
				throw new Error("Expected a code unit without a symbol");
			}
		} else {
			read = alphabet[symbol - 1] ?? "";
			if (read === "") throw new Error("Expected a symbol");
		}
		text += read;
		coded(read);
	}
}

/** The last characters of a text, with "\n" before its start, up to `length`. */
class Tail {
	private text = "\n";
	private readonly length: number;
	constructor(length: number) {
		this.length = length;
	}
	add(char: string): void {
		this.text = (this.text + char).slice(-this.length);
	}
	last(n: number): string {
		return this.text.slice(-n);
	}
}

/** The longest a word is in contexts: longer ones are cut to their last characters. */
export const longestWord = 32;

/** The words of a text so far, each cut to its last `longestWord` characters. */
class Words {
	readonly list = [""];
	private readonly separators: string;
	/** Words are between any of `separators`. */
	constructor(separators = "_:/") {
		this.separators = separators;
	}
	add(char: string): void {
		if (this.separators.includes(char)) {
			this.list.push("");
			return;
		}
		const at = this.list.length - 1;
		this.list[at] = ((this.list[at] ?? "") + char).slice(-longestWord);
	}
	get word(): string {
		return this.list.at(-1) ?? "";
	}
	get before(): string {
		return this.list.at(-2) ?? "";
	}
}

/** Follows a guess at a text as long as the text matches it. */
class Guess {
	private at = 0;
	private fits: boolean;
	private readonly text: string | undefined;
	/** `text`, or undefined for no guess. An empty guess guesses the end. */
	constructor(text: string | undefined) {
		this.text = text;
		this.fits = text !== undefined;
	}
	/** The character the guess gives next, "\n" for the end, or `noGuess`. */
	get next(): string {
		return this.fits ? (this.text?.[this.at] ?? "\n") : noGuess;
	}
	add(char: string): void {
		if (this.next !== char) this.fits = false;
		this.at++;
	}
}

/**
 * A guess at a text that stays lined up with it by place, also after the text
 * differs from it, as a name differs from the one made from its ID only in
 * the case of a word.
 */
class LinedUpGuess {
	private at = 0;
	private fitsSoFar = true;
	private readonly text: string | undefined;
	/** The word of `text` at each place, between spaces. */
	private readonly words: string[];
	/** `text`, or undefined for no guess. An empty guess guesses the end. */
	constructor(text: string | undefined) {
		this.text = text === undefined ? undefined : guessable(text) || undefined;
		this.words = [];
		let start = 0;
		const guessed = this.text ?? "";
		for (let i = 0; i <= guessed.length; i++) {
			if (i === guessed.length || guessed[i] === " ") {
				const word = guessed.slice(start, i);
				for (let j = start; j < i; j++) this.words.push(word);
				this.words.push("");
				start = i + 1;
			}
		}
	}
	/** The character the guess has at the next place, "\n" past its end, or `noGuess`. */
	get next(): string {
		return this.text === undefined ? noGuess : (this.text[this.at] ?? "\n");
	}
	/** The guess's word at the next place. */
	get word(): string {
		return this.words[this.at] ?? "";
	}
	/** Whether the text so far is the guess's start. */
	get fits(): boolean {
		return this.fitsSoFar;
	}
	add(char: string): void {
		if (this.next !== char) this.fitsSoFar = false;
		this.at++;
	}
}

/**
 * Codes text that isn't an ID, such as a name or a Machine: guessed from its
 * last characters, its word so far, and `guesses`, up to two texts it is
 * likely to be, each undefined for none.
 */
export function codeText(
	model: Model,
	set: string,
	value: string | undefined,
	guesses: (string | undefined)[] = [],
): string {
	const tail = new Tail(5);
	const words = new Words(" ");
	const [first, second] = [0, 1].map((i) => new LinedUpGuess(guesses[i])) as [
		LinedUpGuess,
		LinedUpGuess,
	];
	return codeCharacters(
		model,
		set,
		value,
		() => {
			const next = first.next;
			const last = tail.last(1);
			return [
				`${set}g${next}${first.fits}`,
				`${set}G${next}${last}`,
				`${set}V${first.word}|${next}`,
				`${set}h${second.next}${second.fits}`,
				`${set}1${last}`,
				`${set}2${tail.last(2)}`,
				`${set}3${tail.last(3)}`,
				`${set}5${tail.last(5)}`,
				`${set}w${words.word}`,
				`${set}W${words.word}${next}`,
			];
		},
		(char) => {
			tail.add(char);
			words.add(char);
			first.add(char);
			second.add(char);
		},
	);
}

/**
 * Codes IDs, guessing each from those before it: their characters, and by
 * analogy, the ID that followed an earlier one like the one before. After
 * `minecraft:acacia_planks` came `minecraft:acacia_stairs`, so after
 * `minecraft:birch_planks` it guesses `minecraft:birch_stairs`.
 */
export class IdCoder {
	private readonly model: Model;
	/** Every ID coded so far. */
	private readonly ids: string[] = [];
	/** The places in `ids` of those guesses are made from, by their last word and by their first part before a `_`. */
	private readonly byLastWord = new Map<string, number[]>();
	private readonly byStart = new Map<string, number[]>();
	/** Every ID so far, each ended with "\n", after a "\n". */
	private readonly history = ["\n"];
	/** Where each text of 1 to 3 characters last ended in `history`. */
	private readonly ends = new Map<string, number>();

	constructor(model: Model) {
		this.model = model;
	}

	/** Codes the ID `value` of `set`, or reads one. */
	code(set: string, value?: string): string {
		const [first, second] = this.guesses();
		const previous = guessable(this.ids.at(-1) ?? "");
		const previousWords = wordsOf(previous);
		const tail = new Tail(7);
		const words = new Words();
		const guessed = new Guess(first || undefined);
		const alsoGuessed = new Guess(second || undefined);
		const aligned = new Guess(previous || undefined);
		let length = 0;
		/** Where the text before the next character last came in `history`: then what came after it there. */
		let match = -1;
		let matched = 0;

		const id = codeCharacters(
			this.model,
			set,
			value,
			() => {
				if (match < 0 && this.history.length >= 3) {
					match = this.ends.get(tail.last(3)) ?? -1;
					if (match >= 0) matched = 3;
				}
				const matchNext = this.history[match] ?? noGuess;
				const n0 = guessed.next;
				const n1 = alsoGuessed.next;
				const np = aligned.next;
				const { word, before } = words;
				const last = tail.last(1);
				return [
					`0${n0}${n1}`,
					last,
					tail.last(2),
					tail.last(3),
					tail.last(4),
					tail.last(5),
					tail.last(7),
					`w${word}`,
					`${before}_${word}`,
					`g${n0}${Math.min(length, 6)}`,
					`G${n1}${last}`,
					`p${np}${last}`,
					`m${matchNext}${Math.min(matched, 12)}`,
					`q${previousWords[words.list.length - 1] ?? ""}|${word}`,
					`v${n0}${np}${matchNext}`,
					`x${words.list.length > 2 ? words.list[1] : ""}|${word}`,
				];
			},
			(char) => {
				if (match >= 0) {
					if (this.history[match] === char) {
						match++;
						matched++;
					} else {
						match = -1;
						matched = 0;
					}
				}
				tail.add(char);
				words.add(char);
				guessed.add(char);
				alsoGuessed.add(char);
				aligned.add(char);
				length++;
			},
		);
		this.remember(id);
		return id;
	}

	private remember(id: string): void {
		const place = this.ids.push(id) - 1;
		if (id.length <= longestGuessed) {
			listUnder(this.byLastWord, lastWord(id), place);
			listUnder(this.byStart, id.split("_")[0] ?? "", place);
		}
		for (const char of `${id}\n`) {
			this.history.push(char);
			const at = this.history.length;
			for (let n = 1; n <= 3 && n <= at; n++) {
				this.ends.set(this.history.slice(at - n).join(""), at);
			}
		}
	}

	/**
	 * The two best guesses at the next ID: for the earlier IDs most like the
	 * one before, the ID that followed each, changed as the one before differs
	 * from it.
	 */
	private guesses(): [string, string] {
		const last = this.ids.length - 1;
		const previous = this.ids[last];
		if (
			last < 1 ||
			previous === undefined ||
			previous.length > longestGuessed
		) {
			return ["", ""];
		}
		type Candidate = { score: number; place: number; difference: Difference };
		let best: Candidate | undefined;
		let second: Candidate | undefined;
		for (const place of [
			...(this.byLastWord.get(lastWord(previous)) ?? []).slice(-40),
			...(this.byStart.get(previous.split("_")[0] ?? "") ?? []).slice(-20),
		]) {
			if (place >= last) continue;
			const d = difference(this.ids[place] ?? "", previous);
			const score = d.same * 4 + (last - place < 200 ? 1 : 0) + place / last;
			const candidate = { score, place, difference: d };
			if (!best || score >= best.score) {
				second = best;
				best = candidate;
			} else if (!second || score >= second.score) {
				second = candidate;
			}
		}
		const follow = (candidate: Candidate | undefined) =>
			candidate
				? guessable(
						swap(this.ids[candidate.place + 1] ?? "", candidate.difference),
					)
				: "";
		return [follow(best), follow(second)];
	}
}

/** `id`, or nothing when it is too long to guess from. */
function guessable(id: string): string {
	return id.length > longestGuessed ? "" : id;
}
