import {
	type Bundle,
	type Draw,
	type Flowsheet,
	type FlowsheetStream,
	type Ingredient,
	type Item,
	isChance,
	isItemId,
	isTagId,
	type Mode,
	type Output,
	type Process,
	type RateUnit,
	type Recipe,
	type Stream,
	streamKey,
	type Tag,
	type Target,
} from "../../../bundle";
import { Fraction } from "../../../fraction";
// The name made from an ID is part of this format and of URL format version 2.
import { nameFromId } from "../../v2";
import type { Context, Model } from "./model";
import {
	codeText,
	type Difference,
	difference,
	IdCoder,
	lastWord,
	listUnder,
	longestGuessed,
	longestWord,
	swap,
} from "./texts";

// The walk through a Bundle that share-link format version 1 (ADR-0015) codes. The
// writer walks the Bundle it is given, and the reader the one it reads, with
// the same code, so they can't come apart: each value is coded from the
// values before it, given when writing and undefined when reading. Every
// context, order, and number here is part of the format.

/** What the walk keeps of a coded Recipe to guess later ones from. */
interface Coded {
	machine: number;
	/** Each Output's Item, as its index among the Items, its amount, and its chance as text, or "". */
	outputs: { item: number; amount: number; chance: string }[];
	/** Each Ingredient's Item or Tag, as its index among the Items and then the Tags, and its amount. */
	ingredients: { of: number; amount: number }[];
}

/** An earlier Recipe like the one being coded, and how their first Outputs' IDs differ. */
interface Like {
	recipe: Coded;
	difference: Difference;
}

/** How an Item or a Tag is named: by the name made from its ID, not at all, or by a name of its own. */
const [madeName, noName, ownName] = [0, 1, 2];
/** How a Process is fixed: not at all, at its Runs, or at the rate of an Output. */
const [notFixed, fixedRuns, fixedOutput] = [0, 1, 2];

// What the numbers below stand for, by index. The orders are part of the format.
const modes: readonly Mode[] = ["total", "rate"];
const rateUnits: readonly RateUnit[] = ["second", "minute", "hour"];

/** How far back a Tag looks for an earlier Tag like it. */
const tagsLookedBack = 128;

function fail(reason: string): never {
	throw new Error(reason);
}

/**
 * Codes `given`, or reads a Bundle when it is undefined. `room` is how many
 * more bits the payload can hold, so that a count that claims more than that
 * fails at once.
 */
export function walk(
	model: Model,
	room: () => number,
	given: Bundle | undefined,
): Bundle {
	const ids = new IdCoder(model);

	/** Codes how many things of a kind there are. */
	const count = (
		set: string,
		contexts: Context[],
		value: number | undefined,
	) => {
		const n = model.number(set, contexts, value);
		if (n > room()) fail("The payload holds less than it claims");
		return n;
	};

	const itemCount = count("n", [0], given?.items.length);
	const tagCount = count("n", [1], given?.tags.length);
	const recipeCount = count("n", [2], given?.recipes.length);
	const flowsheetCount = count("n", [3], given?.flowsheets.length);
	const name = codeText(model, "B", given?.name);

	/** The last name of its own an Item and a Tag had, and the name made from its ID, by the set it was coded in. */
	const ownNames = new Map<string, { name: string; made: string }>();
	const named = (
		set: string,
		id: string,
		previous: number,
		value: { name: string } | undefined,
	): { naming: number; name: string } => {
		const made = nameFromId(id);
		const naming = model.symbol(
			"k",
			2,
			[set, previous],
			value &&
				(value.name === "" ? noName : value.name === made ? madeName : ownName),
		);
		if (naming === madeName) return { naming, name: made };
		if (naming === noName) return { naming, name: "" };
		if (naming !== ownName) fail("Expected how it is named");
		// A name like the last one of its own, as "Calcite Stone Types" after
		// "Asurine Stone Types" for `#create:stone_types/calcite`.
		const last = ownNames.get(set);
		const alike =
			last &&
			last.made !== "" &&
			last.name.length <= longestGuessed &&
			last.name.includes(last.made)
				? last.name.replace(last.made, () => made)
				: undefined;
		const name = codeText(model, set, value?.name, [made, alike]);
		ownNames.set(set, { name, made });
		return { naming, name };
	};

	const items: Item[] = [];
	let previousNaming = madeName;
	for (let i = 0; i < itemCount; i++) {
		const item = given?.items[i];
		const id = ids.code("i", item?.id);
		if (!isItemId(id)) fail("Expected an Item's ID");
		const unit = model.flag(
			"u",
			[items.at(-1)?.unit === "mB", lastWord(id)],
			item && item.unit === "mB",
		)
			? "mB"
			: "pieces";
		const { naming, name } = named("N", id, previousNaming, item);
		previousNaming = naming;
		items.push({ id, name, unit });
	}
	const itemIds = items.map(({ id }) => id);
	const itemIndex = new Map(itemIds.map((id, i) => [id, i]));
	/** For each Item, the next Item after it with the same last word, or -1. */
	const nextAlike = itemIds.map(() => -1);
	{
		const after = new Map<string, number>();
		for (let i = itemIds.length - 1; i >= 0; i--) {
			const word = lastWord(itemIds[i] ?? "");
			nextAlike[i] = after.get(word) ?? -1;
			after.set(word, i);
		}
	}

	const tags: Tag[] = [];
	previousNaming = madeName;
	for (let t = 0; t < tagCount; t++) {
		const tag = given?.tags[t];
		const id = `#${ids.code("g", tag?.id.slice(1))}`;
		if (!isTagId(id)) fail("Expected a Tag's ID");
		const { naming, name } = named("T", id, previousNaming, tag);
		previousNaming = naming;
		const unit = model.flag(
			"U",
			[tags.at(-1)?.unit === "mB"],
			tag && tag.unit === "mB",
		)
			? "mB"
			: "pieces";

		let like: { tag: Tag; difference: Difference } | undefined;
		for (const earlier of tags.slice(-tagsLookedBack)) {
			const d = difference(earlier.id, id);
			if (!like || d.same >= like.difference.same) {
				like = { tag: earlier, difference: d };
			}
		}
		const length = count(
			"tn",
			[
				"t",
				like && like.difference.same > 0 ? like.tag.items.length : -1,
				like?.tag.items.length,
			],
			tag?.items.length,
		);
		const read: number[] = [];
		for (let k = 0; k < length; k++) {
			const before = read.at(-1) ?? -1;
			const likeItem = like && itemIndex.get(like.tag.items[k] ?? "");
			const analog =
				like && likeItem !== undefined && likeItem >= 0
					? (itemIndex.get(swap(itemIds[likeItem] ?? "", like.difference)) ??
						-1)
					: -1;
			const stepped =
				read.length > 1
					? (itemIndex.get(
							swap(
								itemIds[before] ?? "",
								difference(
									itemIds[read.at(-2) ?? 0] ?? "",
									itemIds[before] ?? "",
								),
							),
						) ?? -1)
					: -1;
			const alike = read.length ? (nextAlike[before] ?? -1) : -1;
			const value = tag?.items[k];
			read.push(
				reference(
					model,
					"t",
					itemCount,
					[`k${Math.min(k, 2)}`],
					[analog, before + 1, alike, stepped, likeItem ?? -1],
					value === undefined ? undefined : itemIndex.get(value),
				),
			);
		}
		const tagItems = read.map((i) => itemIds[i] ?? "");
		if (new Set(tagItems).size !== tagItems.length) {
			fail("A Tag has an Item twice");
		}
		tags.push({ id, name, unit, items: tagItems });
	}

	/** The IDs of the Items and then the Tags, which Ingredients refer to by index. */
	const all = [...itemIds, ...tags.map(({ id }) => id)];
	const allIndex = new Map(all.map((id, i) => [id, i]));
	const find = (id: string) => allIndex.get(id) ?? -1;
	/** The Item or Tag whose ID is that of `index` with `like`'s difference swapped in, or -1. */
	const analog = (index: number | undefined, like: Like | undefined) =>
		index === undefined || !like
			? -1
			: find(swap(all[index] ?? "", like.difference));
	/** The last word of each, cut to its last `longestWord` characters. */
	const lastWords = all.map((id) => lastWord(id).slice(-longestWord));
	/** For each Item, the Item whose ID is its own without its last word, or -1. */
	const stems = itemIds.map((id) =>
		find(id.slice(0, Math.max(0, id.lastIndexOf("_")))),
	);

	const machines: string[] = [];
	const coded: Coded[] = [];
	const recipes: Recipe[] = [];
	/** The Recipes so far, by their first Output's last word, and by their Machine. */
	const byLastWord = new Map<string, number[]>();
	const byMachine = new Map<number, number[]>();
	/** The highest index of an Item that an Output so far had. */
	let highest = -1;

	for (let k = 0; k < recipeCount; k++) {
		const recipe = given?.recipes[k];
		const previous = coded[k - 1];
		const beforeThat = coded[k - 2];

		// What came after an earlier Recipe like the previous one: the next
		// Recipe of an earlier family.
		let next: Like | undefined;
		if (previous) {
			const firstItem = previous.outputs[0]?.item ?? -1;
			const first = all[firstItem] ?? "";
			let best:
				| { score: number; place: number; difference: Difference }
				| undefined;
			for (const place of (
				byLastWord.get(lastWords[firstItem] ?? "") ?? []
			).slice(-30)) {
				if (place >= k - 1) continue;
				const earlier = coded[place];
				if (!earlier) continue;
				const d = difference(all[earlier.outputs[0]?.item ?? -1] ?? "", first);
				const score =
					d.same * 4 +
					(earlier.machine === previous.machine ? 3 : 0) +
					place / k;
				if (!best || score >= best.score)
					best = { score, place, difference: d };
			}
			const after = best && coded[best.place + 1];
			if (best && after) next = { recipe: after, difference: best.difference };
		}

		let machine = recipe ? machines.indexOf(recipe.machine) : undefined;
		if (machine === -1) machine = machines.length;
		machine = model.symbol(
			"m",
			Math.max(1, 32 - Math.clz32(machines.length)),
			[
				previous?.machine,
				`${previous?.machine}_${beforeThat?.machine}`,
				`s${next?.recipe.machine}`,
				`S${next?.recipe.machine}_${previous?.machine}`,
				`o${highest}`,
			],
			machine,
		);
		if (machine > machines.length) fail("Expected a Machine");
		if (machine === machines.length) {
			machines.push(codeText(model, "M", recipe?.machine));
		}

		const outputCount =
			model.number(
				"N",
				[
					machine,
					`${machine}_${previous?.outputs.length}`,
					`s${next?.recipe.outputs.length}${machine}`,
				],
				recipe && recipe.outputs.length - 1,
			) + 1;
		if (outputCount > room()) fail("The payload holds less than it claims");
		const outputs: Coded["outputs"] = [];
		let like: Like | undefined;
		const codeOutput = (x: number) => {
			const output = recipe?.outputs[x];
			const before = previous?.outputs[x]?.item ?? -1;
			const nextOutput = next?.recipe.outputs[x];
			const likeOutput = x > 0 ? like?.recipe.outputs[x] : undefined;
			const fromNext = analog(nextOutput?.item, next);
			const fromLike = analog(likeOutput?.item, like);
			const item = reference(
				model,
				"o",
				itemCount,
				[
					`x${Math.min(x, 2)}_${machine}`,
					`M${machine}_${outputs[0]?.item ?? before}_${x}`,
				],
				[
					x ? fromLike : fromNext,
					highest + 1,
					before + 1,
					before,
					likeOutput?.item ?? -1,
					x ? (outputs[x - 1]?.item ?? -1) : -1,
				],
				output && itemIndex.get(output.item),
			);
			const guide = like ? like.recipe.outputs[x] : nextOutput;
			const amount =
				model.number(
					"a",
					[
						`${machine}_${x}`,
						`p${previous?.outputs[x]?.amount}_${machine}`,
						`a${guide?.amount}_${machine}`,
						`w${lastWords[item]}${machine}`,
						`i${item}`,
					],
					output && output.amount - 1,
				) + 1;
			const chanced = model.flag(
				"c",
				[
					`${machine}_${x}`,
					`p${previous?.outputs[x]?.chance}_${x}`,
					`a${like?.recipe.outputs[x]?.chance}_${x}`,
					`i${item}`,
				],
				output && output.chance !== undefined,
			);
			let chance = "";
			if (chanced) {
				chance = codeText(
					model,
					"C",
					output?.chance === undefined ? undefined : String(output.chance),
					[guide?.chance || previous?.outputs[x]?.chance || undefined],
				);
				if (!isChance(Number(chance)) || String(Number(chance)) !== chance) {
					fail("Expected a chance above 0 and below 100");
				}
			}
			outputs.push({ item, amount, chance });
			highest = Math.max(highest, item);
		};

		codeOutput(0);
		const madeItem = outputs[0]?.item ?? -1;
		const made = all[madeItem] ?? "";
		const madeWord = lastWords[madeItem] ?? "";
		{
			let best: { score: number; like: Like } | undefined;
			for (const place of [
				...(byLastWord.get(madeWord) ?? []).slice(-60),
				...(byMachine.get(machine) ?? []).slice(-12),
			]) {
				const earlier = coded[place];
				if (!earlier) continue;
				const d = difference(all[earlier.outputs[0]?.item ?? -1] ?? "", made);
				const score =
					(earlier.machine === machine ? 6 : 0) + d.same * 3 + place / (k + 1);
				if (!best || score >= best.score) {
					best = { score, like: { recipe: earlier, difference: d } };
				}
			}
			like = best?.like;
		}
		for (let x = 1; x < outputCount; x++) codeOutput(x);

		const same = Math.min(like?.difference.same ?? 0, 4);
		const ingredientCount = count(
			"I",
			[
				machine,
				`${machine}_${like?.recipe.ingredients.length}_${same}`,
				`p${previous?.ingredients.length}${machine}`,
				`w${madeWord}${machine}`,
			],
			recipe?.ingredients.length,
		);
		const ingredients: Coded["ingredients"] = [];
		for (let x = 0; x < ingredientCount; x++) {
			const ingredient = recipe?.ingredients[x];
			const before = previous?.ingredients[x]?.of ?? -1;
			const likeIngredient = like?.recipe.ingredients[x];
			const nextIngredient = next?.recipe.ingredients[x];
			const of = reference(
				model,
				"r",
				all.length,
				[
					`x${Math.min(x, 3)}_${machine}`,
					`M${machine}_${before}_${x}`,
					`l${ingredients.at(-1)?.of ?? -1}_${machine}`,
					`w${madeWord}${x}`,
					`y${x}_${ingredientCount}_${ingredients[0]?.of ?? -1}`,
				],
				[
					analog(likeIngredient?.of, like),
					likeIngredient?.of ?? -1,
					before,
					analog(nextIngredient?.of, next),
					stems[outputs[0]?.item ?? -1] ?? -1,
					x ? (ingredients[x - 1]?.of ?? -2) + 1 : before + 1,
				],
				ingredient &&
					("item" in ingredient
						? itemIndex.get(ingredient.item)
						: find(ingredient.tag)),
			);
			const amount =
				model.number(
					"b",
					[
						`${machine}_${x}`,
						`a${likeIngredient?.amount}_${machine}${Math.min(same, 3)}`,
						`p${previous?.ingredients[x]?.amount}_${machine}`,
						`r${of}_${machine}`,
						`w${madeWord}${x}${ingredientCount}`,
						`l${ingredients.at(-1)?.amount}_${ingredientCount}${x}`,
					],
					ingredient && ingredient.amount - 1,
				) + 1;
			ingredients.push({ of, amount });
		}

		coded.push({ machine, outputs, ingredients });
		listUnder(byLastWord, madeWord, k);
		listUnder(byMachine, machine, k);
		recipes.push({
			machine: machines[machine] ?? "",
			ingredients: ingredients.map(
				({ of, amount }): Ingredient =>
					of < itemCount
						? { item: all[of] ?? "", amount }
						: { tag: all[of] ?? "", amount },
			),
			outputs: outputs.map(({ item, amount, chance }): Output => {
				const output = { item: itemIds[item] ?? "", amount };
				return chance === "" ? output : { ...output, chance: Number(chance) };
			}),
		});
	}

	// Default Recipes: for each Item a Recipe makes, whether the player chose
	// one, and which of those that make it.
	const making = itemIds.map((): number[] => []);
	coded.forEach(({ outputs }, k) => {
		for (const { item } of outputs) {
			const list = making[item];
			if (list && list.at(-1) !== k) list.push(k);
		}
	});
	let chosePrevious = false;
	items.forEach((item, i) => {
		const list = making[i] ?? [];
		if (list.length === 0) return;
		const chosen = given?.items[i]?.chosenRecipe;
		const rank = chosen === undefined ? -1 : list.indexOf(chosen);
		const chose = model.flag(
			"d",
			[Math.min(list.length, 3), chosePrevious],
			given && rank >= 0,
		);
		chosePrevious = chose;
		if (!chose) return;
		const read =
			list.length > 1
				? model.number("D", [Math.min(list.length, 4)], given && rank)
				: 0;
		const recipe = list[read];
		if (recipe === undefined) fail("Expected a Recipe that makes the Item");
		item.chosenRecipe = recipe;
	});

	const flowsheets = Array.from({ length: flowsheetCount }, (_, f) =>
		codeFlowsheet(model, count, given?.flowsheets[f], {
			itemIds,
			tagIds: tags.map(({ id }) => id),
			recipeCount,
		}),
	);

	return { name, items, tags, recipes, flowsheets };
}

/**
 * Codes a reference to one of `size` things, by its index, one bit at a time
 * from the first. It is guessed from `contexts`, and from `candidates`: what
 * it is likely to be, each as an index, or -1. As the bits go, the candidates
 * whose bits so far differ drop out.
 */
function reference(
	model: Model,
	set: string,
	size: number,
	contexts: Context[],
	candidates: number[],
	value: number | undefined,
): number {
	if (size === 0) fail("Expected something to refer to");
	const bits = 32 - Math.clz32(Math.max(1, size - 1));
	const fits = candidates.map((c) => c >= 0 && c < size);
	const hashes = model.hashes(contexts);
	const first = contexts[0];
	let node = 1;
	for (let i = bits - 1; i >= 0; i--) {
		const at = candidates.map((c, k) => (fits[k] ? (c >> i) & 1 : 2));
		const pattern = (from: number, to?: number) => at.slice(from, to).join("");
		const guesses = model
			.hashes([
				`A${pattern(0)}`,
				`B${pattern(0, 3)}${first}`,
				`C${pattern(2, 5)}${i}`,
				`D${at[0]}${at[1]}${first}`,
				`E${pattern(4)}${first}`,
			])
			.map((hash) => hash ^ 0x5bd1e995);
		const bit = model.bit(
			set + (i > 6 ? "h" : "l"),
			[...hashes, ...guesses],
			node,
			value === undefined ? undefined : (value >> i) & 1,
			{ from: hashes.length, node: i },
		);
		node = node * 2 + bit;
		candidates.forEach((c, k) => {
			if (fits[k] && ((c >> i) & 1) !== bit) fits[k] = false;
		});
	}
	const read = node - (1 << bits);
	if (read >= size) fail("Expected the index of something there is");
	return read;
}

/** What a Flowsheet refers to. */
interface Lists {
	itemIds: string[];
	tagIds: string[];
	recipeCount: number;
}

/** Codes a Flowsheet, or reads one. */
function codeFlowsheet(
	model: Model,
	count: (
		set: string,
		contexts: Context[],
		value: number | undefined,
	) => number,
	flowsheet: Flowsheet | undefined,
	{ itemIds, tagIds, recipeCount }: Lists,
): Flowsheet {
	/** Codes an index into a list of `size`, or -1 for none when `orNone`. */
	const index = (
		set: string,
		size: number,
		contexts: Context[],
		value: number | undefined,
		orNone = false,
	): number => {
		const shift = orNone ? 1 : 0;
		const read =
			model.number(
				set,
				contexts,
				value === undefined ? undefined : value + shift,
			) - shift;
		if (read >= size || read < -shift) fail(`Expected an index in ${set}`);
		return read;
	};
	const amount = (set: string, value: Fraction | undefined): Fraction =>
		Fraction.parse(codeText(model, set, value?.toString())) ??
		fail("Expected an amount");

	const name = codeText(model, "F", flowsheet?.name);
	const mode = modes[
		model.flag("fm", [], flowsheet && flowsheet.mode === "rate") ? 1 : 0
	] as Flowsheet["mode"];
	const rateUnit: RateUnit =
		rateUnits[
			model.symbol(
				"fu",
				2,
				[mode],
				flowsheet && rateUnits.indexOf(flowsheet.rateUnit),
			)
		] ?? fail("Expected a rate unit");
	const [streamCount, targetCount, processCount, drawCount, putCount] = [
		flowsheet?.streams,
		flowsheet?.targets,
		flowsheet?.processes,
		flowsheet?.draws,
		flowsheet?.puts,
	].map((list, kind) => count("fc", [kind], list?.length)) as [
		number,
		number,
		number,
		number,
		number,
	];

	const itemIndex = new Map(itemIds.map((id, i) => [id, i]));
	const streams: FlowsheetStream[] = [];
	for (let s = 0; s < streamCount; s++) {
		const given = flowsheet?.streams[s];
		const item =
			itemIds[
				index("fi", itemIds.length, [], given && itemIndex.get(given.item))
			] ?? "";
		const stream = model.number("fn", [], given && given.stream - 1) + 1;
		const fixed = model.flag("fx", [], given && given.fixed !== undefined);
		streams.push(
			fixed
				? { item, stream, fixed: amount("fa", given?.fixed) }
				: { item, stream },
		);
	}
	const keys = streams.map(streamKey);
	const streamOf = (given: Stream | undefined): Stream => {
		const at = index(
			"fs",
			streams.length,
			[],
			given && keys.indexOf(streamKey(given)),
		);
		const { item, stream } = streams[at] ?? fail("Expected a Stream");
		return { item, stream };
	};

	const targets: Target[] = [];
	for (let t = 0; t < targetCount; t++) {
		const given = flowsheet?.targets[t];
		targets.push({ ...streamOf(given), amount: amount("ft", given?.amount) });
	}

	const processes: Process[] = [];
	for (let p = 0; p < processCount; p++) {
		const given = flowsheet?.processes[p];
		const recipe = index("fr", recipeCount, [], given?.recipe);
		const fix = model.symbol(
			"ff",
			2,
			[],
			given &&
				(given.fixed === undefined
					? notFixed
					: "runs" in given.fixed
						? fixedRuns
						: fixedOutput),
		);
		if (fix === notFixed) {
			processes.push({ recipe });
		} else if (fix === fixedRuns) {
			const runs =
				given?.fixed && "runs" in given.fixed ? given.fixed.runs : undefined;
			processes.push({ recipe, fixed: { runs: amount("fq", runs) } });
		} else if (fix === fixedOutput) {
			const fixed =
				given?.fixed && "output" in given.fixed ? given.fixed : undefined;
			const output =
				itemIds[
					index("fo", itemIds.length, [], fixed && itemIndex.get(fixed.output))
				] ?? "";
			processes.push({
				recipe,
				fixed: { output, rate: amount("fq", fixed?.rate) },
			});
		} else {
			fail("Expected how a Process is fixed");
		}
	}

	const processOf = (given: number | undefined) =>
		index("fp", processes.length, [], given);
	const draws: Draw[] = [];
	for (let d = 0; d < drawCount; d++) {
		const given = flowsheet?.draws[d];
		const process = processOf(given?.process);
		const stream = streamOf(given);
		const tag = index(
			"fg",
			tagIds.length,
			[],
			given && (given.tag === undefined ? -1 : tagIds.indexOf(given.tag)),
			true,
		);
		const draw = { process, ...stream };
		draws.push(tag < 0 ? draw : { ...draw, tag: tagIds[tag] ?? "" });
	}
	const puts = Array.from({ length: putCount }, (_, p) => {
		const given = flowsheet?.puts[p];
		return { process: processOf(given?.process), ...streamOf(given) };
	});

	return { name, mode, rateUnit, streams, targets, processes, draws, puts };
}
