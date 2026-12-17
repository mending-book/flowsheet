/** Raw DEFLATE (RFC 1951), which every major browser has built in (ADR-0005). */
export function deflateRaw(
	bytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
	return pipe(bytes, new CompressionStream("deflate-raw"));
}

/** Rejects when `bytes` isn't complete raw DEFLATE data. */
export function inflateRaw(
	bytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
	return pipe(bytes, new DecompressionStream("deflate-raw"));
}

async function pipe(
	bytes: Uint8Array<ArrayBuffer>,
	transform: TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>,
): Promise<Uint8Array<ArrayBuffer>> {
	const output = new Blob([bytes]).stream().pipeThrough(transform);
	return new Uint8Array(await new Response(output).arrayBuffer());
}

/** Base64url (RFC 4648 §5) without padding. */
export function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}

/** Reads base64url (RFC 4648 §5), with or without padding. Throws when `text` isn't base64url. */
export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
	const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
	return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/**
 * `numbers`, whole numbers of 0 or above, as bytes: each in base 128, its
 * lowest digit first, with 128 added to every digit but its last. A number
 * below 128 is one byte.
 */
export function numbersToBytes(numbers: number[]): number[] {
	return numbers.flatMap((number) => {
		const digits: number[] = [];
		// A bit shift would cut a number down to 32 bits.
		let rest = number;
		while (rest >= 128) {
			digits.push((rest % 128) + 128);
			rest = Math.floor(rest / 128);
		}
		return [...digits, rest];
	});
}

/** Reads the numbers `numbersToBytes` wrote. Throws when `bytes` isn't whole numbers JavaScript can hold exactly. */
export function bytesToNumbers(bytes: Uint8Array): number[] {
	const numbers: number[] = [];
	let number = 0;
	let digit = 1;
	for (const byte of bytes) {
		number += (byte % 128) * digit;
		digit *= 128;
		if (byte >= 128) continue;
		if (!Number.isSafeInteger(number)) throw new Error("A number is too large");
		numbers.push(number);
		number = 0;
		digit = 1;
	}
	if (digit !== 1) throw new Error("The last number is cut off");
	return numbers;
}
