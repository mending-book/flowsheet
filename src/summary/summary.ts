import { type Item, type ItemId, type Stream, streamKey } from "../bundle";
import { Fraction } from "../fraction";
import type { Solution } from "../solver/solve";

/** An amount of an Item. */
export interface ItemAmount {
	item: ItemId;
	amount: Fraction;
}

/**
 * A solved Flowsheet as the left panel sums it up, per Item: what the player
 * gathers and what is left over.
 */
export interface Summary {
	/** What the player gathers: the Inputs into Streams and at Ingredients. */
	inputs: ItemAmount[];
	/** What is left over: in Streams, and at Outputs that go into no Stream. */
	leftovers: ItemAmount[];
}

/**
 * Sums up `solution` per Item, listed in the order of the Bundle's `items`:
 * two Streams of Sticks with 1 left over each come to 2 Sticks left over.
 */
export function summarize(solution: Solution, items: Item[]): Summary {
	const order = new Map(items.map(({ id }, index) => [id, index]));
	const perItem = (amounts: ItemAmount[]) =>
		sumPerItem(amounts).sort(
			(a, b) => placeOf(order, a.item) - placeOf(order, b.item),
		);
	return {
		inputs: perItem([...solution.inputs, ...solution.gathered]),
		leftovers: perItem([...solution.leftovers, ...solution.outputLeftovers]),
	};
}

/** Where the Item `item` is listed, or after every listed Item when it isn't. */
function placeOf(order: Map<ItemId, number>, item: ItemId): number {
	return order.get(item) ?? order.size;
}

/**
 * `amounts` summed per Item. An Item that comes to nothing is left out, such
 * as what a Process that runs 0 times would gather.
 */
function sumPerItem(amounts: ItemAmount[]): ItemAmount[] {
	const sums = new Map<ItemId, Fraction>();
	for (const { item, amount } of amounts) {
		sums.set(item, (sums.get(item) ?? Fraction.zero).plus(amount));
	}
	return [...sums]
		.filter(([, amount]) => !amount.isZero())
		.map(([item, amount]) => ({ item, amount }));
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
