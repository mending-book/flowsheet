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
