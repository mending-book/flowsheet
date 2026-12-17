// Makes the vanilla Minecraft and Create Presets from the games' files (#120):
//
//     node scripts/presets/build.ts
//
// It downloads each source at a fixed commit into a temporary folder, reads it
// as data only, and writes the Presets into scripts/presets/out/, which git
// ignores. Never commit what it makes or the games' files.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	compare,
	type LeftOutReason,
	type MadePreset,
	makePreset,
	type Source,
} from "./presets.ts";
import { createDefaultRecipes, minecraftDefaultRecipes } from "./tables.ts";
import { readTarGz } from "./tar.ts";

/** A repository's files at one commit, and the folders in it that hold data packs. */
interface Repository {
	repository: string;
	commit: string;
	dataFolders: string[];
}

/** Minecraft Java 1.21.1's data: the tag `1.21.1-data`. */
const minecraft: Repository = {
	repository: "misode/mcmeta",
	commit: "aacd2a457333b258d044a642f38270c8cddbc628",
	dataFolders: ["data"],
};

/** The `c:` Tags that mods share, from NeoForge for 1.21.1. */
const neoForge: Repository = {
	repository: "neoforged/NeoForge",
	commit: "2ffbdab6d4ef41bce895fbeb14cca0795af239f0",
	dataFolders: ["src/generated/resources/data"],
};

/** Create 6.0.11's code and data, under the MIT license. Its assets aren't read. */
const create: Repository = {
	repository: "Creators-of-Create/Create",
	commit: "00685161e16db89abd16457a7fbbae28094186b1",
	dataFolders: ["src/generated/resources/data", "src/main/resources/data"],
};

/** What a repository's data packs hold: Recipes and Tags, each by ID. */
type Pack = Pick<Source, "recipes" | "tags">;

/** Why Recipes were left out, said of any number of them. */
const reasons: Record<LeftOutReason, string> = {
	noFixedItems: "with no fixed Items",
	otherMod: "for another mod",
	emptyTag: "with a Tag that has no Items",
	fluidComponents: "with a fluid that has components, such as a potion",
	itself: "giving back just what goes in, as clearing a Filter does",
	duplicate: "exactly like another",
};

const read = async (repository: Repository) =>
	readPack(repository, await download(repository));
const [minecraftPack, neoForgePack, createPack] = await Promise.all([
	read(minecraft),
	read(neoForge),
	read(create),
]);

const minecraftPreset = makePreset({
	...minecraftPack,
	namespaces: ["minecraft"],
	defaultRecipes: minecraftDefaultRecipes,
	choosesFor: () => true,
});
const madeInMinecraft = new Set(minecraftPreset.makes);
const createPreset = makePreset({
	recipes: new Map(
		[...createPack.recipes].filter(([id]) => id.startsWith("create:")),
	),
	// The Tags of every pack the game loads with Create, in the order it loads them.
	tags: mergedTags([minecraftPack, neoForgePack, createPack]),
	namespaces: ["minecraft", "create", "c", "neoforge"],
	defaultRecipes: createDefaultRecipes,
	// When the two Presets start a Bundle together, the first one with a choice
	// for an Item decides it (#119): a choice here would win over Minecraft's
	// first Recipe for an Item that Minecraft makes.
	choosesFor: (item) => !madeInMinecraft.has(item),
});

const out = new URL("./out/", import.meta.url);
await mkdir(out, { recursive: true });
const presets = [
	["minecraft-1.21.1.json", minecraftPreset],
	["create-6.0.11.json", createPreset],
] as const;
for (const [name, made] of presets)
	await writeFile(new URL(name, out), made.text);
// The left-out Recipes first and the counts last, where they stay in sight.
for (const [name, made] of presets) console.log(leftOutRecipes(name, made));
for (const [name, made] of presets) console.log(counts(name, made));

/** The archive of `repository` at its commit, downloaded once into a temporary folder. */
async function download({ repository, commit }: Repository): Promise<Buffer> {
	const folder = join(tmpdir(), "flowsheet-presets");
	const file = join(folder, `${repository.replace("/", "-")}-${commit}.tar.gz`);
	try {
		return await readFile(file);
	} catch {
		const response = await fetch(
			`https://codeload.github.com/${repository}/tar.gz/${commit}`,
		);
		if (!response.ok)
			throw new Error(
				`${repository}: ${response.status} ${response.statusText}`,
			);
		const archive = Buffer.from(await response.arrayBuffer());
		await mkdir(folder, { recursive: true });
		await writeFile(`${file}.part`, archive);
		await rename(`${file}.part`, file);
		return archive;
	}
}

/** The Recipes and the item, fluid, and block Tags in the data packs of `repository`. */
function readPack(
	{ repository, dataFolders }: Repository,
	archive: Buffer,
): Pack {
	const pack: Pack = {
		recipes: new Map(),
		tags: { item: new Map(), fluid: new Map(), block: new Map() },
	};
	const files = readTarGz(archive, (path) => path.endsWith(".json"));
	for (const folder of dataFolders) {
		// The archive puts everything in one top folder, named after the repository and commit.
		const pattern = new RegExp(
			`^[^/]+/${folder}/([^/]+)/(?:recipe|tags/(item|fluid|block))/(.+)\\.json$`,
		);
		for (const [path, text] of [...files].sort(([a], [b]) => compare(a, b))) {
			const match = path.match(pattern);
			if (!match) continue;
			const [, namespace, kind, name] = match;
			const id = `${namespace}:${name}`;
			const json: unknown = JSON.parse(text);
			if (kind === "item" || kind === "fluid" || kind === "block") {
				pack.tags[kind].set(id, [...(pack.tags[kind].get(id) ?? []), json]);
			} else if (pack.recipes.has(id)) {
				throw new Error(`${repository} has the Recipe ${id} twice`);
			} else {
				pack.recipes.set(id, json);
			}
		}
	}
	return pack;
}

/** The Tags of all of `packs`, each Tag's files in the order of the packs. */
function mergedTags(packs: Pack[]): Pack["tags"] {
	const tags: Pack["tags"] = {
		item: new Map(),
		fluid: new Map(),
		block: new Map(),
	};
	for (const pack of packs) {
		for (const kind of ["item", "fluid", "block"] as const) {
			for (const [id, files] of pack.tags[kind]) {
				tags[kind].set(id, [...(tags[kind].get(id) ?? []), ...files]);
			}
		}
	}
	return tags;
}

/** The Recipes left out of `made`, by reason, for the person who runs the script. */
function leftOutRecipes(name: string, made: MadePreset): string {
	const lines = [`Left out of ${name}:`];
	for (const [reason, ids] of leftOutByReason(made)) {
		lines.push(`  ${reasons[reason]}:`, ...ids.map((id) => `    ${id}`));
	}
	return lines.join("\n");
}

/** How many Items, Tags, and Recipes `made` holds, and how many it left out by reason. */
function counts(name: string, made: MadePreset): string {
	const count = (n: number) => n.toLocaleString("en-US");
	const byReason = leftOutByReason(made);
	const total = byReason.reduce((sum, [, ids]) => sum + ids.length, 0);
	return [
		`${name}: ${count(made.items)} Items, ${count(made.tags)} Tags, ${count(made.recipes)} Recipes`,
		`  left out ${count(total)}:`,
		...byReason.map(
			([reason, ids]) => `    ${count(ids.length)} ${reasons[reason]}`,
		),
	].join("\n");
}

function leftOutByReason({ leftOut }: MadePreset): [LeftOutReason, string[]][] {
	return Object.entries(leftOut).map(([reason, ids]) => [
		reason as LeftOutReason,
		ids,
	]);
}
