import {
	type Bundle,
	type ItemId,
	type ItemOrTag,
	type Stream,
	streamKey,
} from "../bundle";
import { Fraction } from "../fraction";
import type { Solution } from "../solver/solve";

/** An amount of an Item. */
export interface ItemAmount {
	item: ItemId;
	amount: Fraction;
}

/** An amount of an Item, or of a Tag when any of its Items will do. */
export type InputAmount = ItemOrTag & { amount: Fraction };

/**
 * A solved Flowsheet as the left panel sums it up, per Item: what the player
 * gathers and what is left over.
 */
export interface Summary {
	/**
	 * What the player gathers: the Inputs into Streams and at Ingredients. Those
	 * of Tags come after those of Items.
	 */
	inputs: InputAmount[];
	/** What is left over: in Streams, and at Outputs that go into no Stream. */
	leftovers: ItemAmount[];
}

/**
 * Sums up `solution` per Item and per Tag, each listed in the order of
 * `bundle`, the Bundle it is of: two Streams of Sticks with 1 left over each
 * come to 2 Sticks left over. An Input of a Tag isn't one of its Items.
 */
export function summarize(
	solution: Solution,
	bundle: Pick<Bundle, "items" | "tags">,
): Summary {
	const perItem = (amounts: InputAmount[]) =>
		sumPerId(
			amounts.flatMap((of) =>
				"tag" in of ? [] : [{ id: of.item, amount: of.amount }],
			),
			bundle.items,
		).map(({ id, amount }): ItemAmount => ({ item: id, amount }));
	const perTag = (amounts: InputAmount[]) =>
		sumPerId(
			amounts.flatMap((of) =>
				"tag" in of ? [{ id: of.tag, amount: of.amount }] : [],
			),
			bundle.tags,
		).map(({ id, amount }) => ({ tag: id, amount }));
	const inputs = [...solution.inputs, ...solution.gathered];
	return {
		inputs: [...perItem(inputs), ...perTag(inputs)],
		leftovers: perItem([...solution.leftovers, ...solution.outputLeftovers]),
	};
}

/** An amount of the Item or the Tag whose ID is `id`. */
interface AmountOfId {
	id: string;
	amount: Fraction;
}

/**
 * `amounts` summed per ID, in the order of `listed`, which has every ID. One
 * that comes to nothing is left out, such as what a Process that runs 0 times
 * would gather.
 */
function sumPerId(
	amounts: AmountOfId[],
	listed: { id: string }[],
): AmountOfId[] {
	const sums = new Map<string, Fraction>();
	for (const { id, amount } of amounts) {
		sums.set(id, (sums.get(id) ?? Fraction.zero).plus(amount));
	}
	return listed.flatMap(({ id }) => {
		const amount = sums.get(id);
		return amount && !amount.isZero() ? [{ id, amount }] : [];
	});
}

/**
 * Whether the Flowsheet `solution` is of makes all of the Target `target`:
 * its Stream gathers nothing. A Target nothing makes yet gathers all of it,
 * and one its Processes make only part of, such as when the player fixed them
 * at fewer Runs, gathers the rest.
 */
export function isTargetMet(solution: Solution, target: Stream): boolean {
	const key = streamKey(target);
	return !solution.inputs.some(
		(input) => streamKey(input) === key && input.amount.isPositive(),
	);
}
