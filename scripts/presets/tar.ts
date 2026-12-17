// Reads the files of a .tar.gz archive, such as one GitHub makes of a
// commit, in memory. Nothing is written to disk, so no path in the archive
// can reach outside it.

import { gunzipSync } from "node:zlib";

/**
 * The text of each regular file in the archive `gz` whose path `keep`
 * accepts, by its path in the archive.
 */
export function readTarGz(
	gz: Uint8Array,
	keep: (path: string) => boolean,
): Map<string, string> {
	const tar = gunzipSync(gz);
	const files = new Map<string, string>();
	/** The path a pax header gave the next entry. */
	let paxPath: string | undefined;
	for (let offset = 0; offset + 512 <= tar.length; ) {
		const header = tar.subarray(offset, offset + 512);
		if (header.every((byte) => byte === 0)) break;
		const size = Number.parseInt(field(header, 124, 12), 8);
		const type = field(header, 156, 1);
		const data = tar.subarray(offset + 512, offset + 512 + size);
		offset += 512 + Math.ceil(size / 512) * 512;

		if (type === "x") {
			paxPath = paxRecords(data).get("path");
			continue;
		}
		const prefix = field(header, 345, 155);
		const name = field(header, 0, 100);
		const path = paxPath ?? (prefix ? `${prefix}/${name}` : name);
		paxPath = undefined;
		if ((type === "0" || type === "") && keep(path))
			files.set(path, data.toString("utf8"));
	}
	return files;
}

/** The text in a header's field: up to its first zero byte. */
function field(header: Uint8Array, start: number, length: number): string {
	const bytes = header.subarray(start, start + length);
	const end = bytes.indexOf(0);
	return Buffer.from(end === -1 ? bytes : bytes.subarray(0, end)).toString(
		"utf8",
	);
}

/** The records of a pax header, each written as `<length> <key>=<value>\n`. */
function paxRecords(data: Buffer): Map<string, string> {
	const records = new Map<string, string>();
	for (let offset = 0; offset < data.length; ) {
		const space = data.indexOf(0x20, offset);
		const length = Number.parseInt(
			data.subarray(offset, space).toString("utf8"),
			10,
		);
		if (space === -1 || !(length > 0)) break;
		const record = data
			.subarray(space + 1, offset + length - 1)
			.toString("utf8");
		const equals = record.indexOf("=");
		records.set(record.slice(0, equals), record.slice(equals + 1));
		offset += length;
	}
	return records;
}
