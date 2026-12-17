import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readTarGz } from "./tar.ts";

/** A tar entry as `git archive` writes one: a 512-byte header and the data, padded to 512 bytes. */
function entry(
	name: string,
	data: string,
	{ type = "0", prefix = "" }: { type?: string; prefix?: string } = {},
): Buffer {
	const header = Buffer.alloc(512);
	const body = Buffer.from(data);
	header.write(name, 0, 100);
	header.write("0000644\0", 100);
	header.write(`${body.length.toString(8).padStart(11, "0")}\0`, 124);
	header.write(type, 156);
	header.write("ustar\u000000", 257);
	header.write(prefix, 345, 155);
	return Buffer.concat([
		header,
		body,
		Buffer.alloc((512 - (body.length % 512)) % 512),
	]);
}

/** A pax header that gives the next entry's path. */
function pax(path: string): Buffer {
	const record = (length: number) => `${length} path=${path}\n`;
	let length = record(0).length;
	while (record(length).length !== length) length = record(length).length;
	return entry("pax_header", record(length), { type: "x" });
}

describe("readTarGz", () => {
	it("reads the files it keeps, with long paths from pax headers and ustar prefixes", () => {
		const long = `repo-abc/src/generated/resources/data/create/recipe/${"sequenced_".repeat(12)}assembly.json`;
		const archive = Buffer.concat([
			entry("pax_global_header", "52 comment=abc\n", { type: "g" }),
			entry("repo-abc/", "", { type: "5" }),
			entry("repo-abc/README.md", "# Repo"),
			entry("repo-abc/data/minecraft/recipe/stick.json", '{"type":"stick"}'),
			pax(long),
			entry(long.slice(0, 99), '{"type":"sequenced"}'),
			entry("stairs.json", '{"type":"stairs"}', {
				prefix: "repo-abc/data/minecraft/recipe",
			}),
			Buffer.alloc(1024),
		]);
		const files = readTarGz(gzipSync(archive), (path) =>
			path.endsWith(".json"),
		);
		expect(files).toEqual(
			new Map([
				["repo-abc/data/minecraft/recipe/stick.json", '{"type":"stick"}'],
				[long, '{"type":"sequenced"}'],
				["repo-abc/data/minecraft/recipe/stairs.json", '{"type":"stairs"}'],
			]),
		);
	});
});
