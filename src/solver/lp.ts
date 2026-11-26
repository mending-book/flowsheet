import { Fraction } from "../fraction";

/** A sum of variables, each times its coefficient, by the variable's index. */
export type Linear = Map<number, Fraction>;

/**
 * A linear program over `variables` variables, each at least 0. Each row
 * makes its expression equal its value. The objectives are minimized one
 * after another, each among the answers that keep the ones before it at
 * their least, and the variables in `whole` must be whole numbers.
 */
export interface Program {
	variables: number;
	rows: { expression: Linear; value: Fraction }[];
	objectives: Linear[];
	/** In the order the search branches on them. */
	whole: number[];
	/**
	 * Whole variables that a first answer rounds up and holds there, which the
	 * search keeps unless it finds a better whole answer.
	 */
	roundedFirst?: number[];
}

/**
 * How many answers with fractional whole variables the search looks at
 * before it settles for the best whole answer it has found.
 */
const searchLimit = 2000;

/**
 * The value of each variable in the best answer to `program`, worked out
 * exactly: by the simplex method, and in branch and bound for the variables
 * that must be whole numbers. Throws when `program` has no answer, or its
 * objectives have no least value.
 */
export function solveProgram(program: Program): Fraction[] {
	const start = Tableau.of(program);
	const root = start && optimized(program, start);
	if (!root) throw new Error("The program has no answer");
	let best = roundedUp(program, root);
	const open: Answer[] = [root];
	for (let searched = 0; searched < searchLimit; searched++) {
		const answer = open.pop();
		if (!answer) break;
		if (best && !isBetter(answer.values, best.values)) continue;
		const variable = program.whole.find((v) => !at(answer.x, v).isWhole());
		if (variable === undefined) {
			best = answer;
			continue;
		}
		// Each branch starts from where this answer ended. The rounded-up branch
		// is searched first: rounding up usually leads straight to a whole
		// answer that rules out much of the rest.
		const value = at(answer.x, variable);
		for (const bound of [
			{ variable, atMost: true, value: value.floor() },
			{ variable, atMost: false, value: value.ceil() },
		]) {
			const branch = bounded(program, answer.tableau, [bound]);
			if (branch) open.push(branch);
		}
	}
	if (!best) throw new Error("No whole answer was found");
	return best.x;
}

/**
 * The value of each variable and of each objective at an answer, and the
 * tableau it ended in, which branches start from.
 */
interface Answer {
	x: Fraction[];
	values: Fraction[];
	tableau: Tableau;
}

/** A bound that a branch puts on a variable: at most `value`, or else at least `value`. */
interface Bound {
	variable: number;
	atMost: boolean;
	value: Fraction;
}

/** Whether `values` are less than `than`, comparing the first objective first. */
function isBetter(values: Fraction[], than: Fraction[]): boolean {
	for (const [i, value] of values.entries()) {
		const difference = value.minus(at(than, i));
		if (!difference.isZero()) return difference.isNegative();
	}
	return false;
}

/** `answer` with `program.roundedFirst` rounded up and held there, or null when that has no answer. */
function roundedUp(program: Program, answer: Answer): Answer | null {
	const rounded = program.roundedFirst ?? [];
	if (rounded.length === 0) return null;
	return bounded(
		program,
		answer.tableau,
		rounded.flatMap((variable) => {
			const value = at(answer.x, variable).ceil();
			return [
				{ variable, atMost: true, value },
				{ variable, atMost: false, value },
			];
		}),
	);
}

/**
 * The best answer to `program` with `bounds` added to the rows of `from`,
 * letting whole variables be fractions; or null when there is none.
 */
function bounded(
	program: Program,
	from: Tableau,
	bounds: Bound[],
): Answer | null {
	const tableau = from.copy();
	tableau.reopen();
	for (const bound of bounds) tableau.bound(bound);
	return tableau.findFeasible() ? optimized(program, tableau) : null;
}

/** The answer `tableau` ends in once it minimizes each objective of `program` in turn. */
function optimized(program: Program, tableau: Tableau): Answer {
	const values = program.objectives.map((objective) =>
		tableau.minimize(objective),
	);
	return {
		x: tableau.solution().slice(0, program.variables),
		values,
		tableau,
	};
}

/**
 * A simplex tableau of rows `Σ coefficient × variable = value`, every variable
 * at least 0, kept in the form that solves for its basic variables. Pivots
 * follow Bland's rule, so the exact arithmetic never cycles.
 */
class Tableau {
	private constructor(
		/** Each row's coefficients, one for each variable. */
		private rows: Fraction[][],
		/** Each row's value. */
		private values: Fraction[],
		/** The variable each row solves for. */
		private basis: number[],
		/** Whether each variable may enter the basis. */
		private open: boolean[],
		/**
		 * The artificial variables, which only help find where to start. Each
		 * starts as its row's basic variable, and is 0 in every answer.
		 */
		private artificial: Set<number>,
	) {}

	/**
	 * The rows of `program`. A row starts out solving for a variable that no
	 * other row has, if it has a positive coefficient for one, such as a
	 * slack; any other row gets an artificial variable to start from.
	 */
	static of(program: Program): Tableau | null {
		const tableau = new Tableau(
			[],
			[],
			[],
			Array.from({ length: program.variables }, () => true),
			new Set(),
		);
		const rowsWith = new Map<number, number>();
		for (const { expression } of program.rows) {
			for (const [variable, coefficient] of expression) {
				if (coefficient.isZero()) continue;
				rowsWith.set(variable, (rowsWith.get(variable) ?? 0) + 1);
			}
		}
		for (const { expression, value } of program.rows) {
			const sign = Fraction.of(value.isNegative() ? -1 : 1);
			const signed = new Map(
				[...expression].map(([variable, coefficient]) => [
					variable,
					coefficient.times(sign),
				]),
			);
			const start = [...signed].find(
				([variable, coefficient]) =>
					coefficient.isPositive() && rowsWith.get(variable) === 1,
			);
			tableau.addRow(signed, value.times(sign), start?.[0]);
		}
		return tableau.findFeasible() ? tableau : null;
	}

	copy(): Tableau {
		return new Tableau(
			this.rows.map((row) => [...row]),
			[...this.values],
			[...this.basis],
			[...this.open],
			new Set(this.artificial),
		);
	}

	/** Lets every variable but the artificial ones enter the basis again. */
	reopen() {
		this.open = this.open.map((_, c) => !this.artificial.has(c));
	}

	/**
	 * Adds the row `variable ≤ value` or `variable ≥ value`, with a slack
	 * variable of its own, written in terms of the current basis.
	 */
	bound({ variable, atMost, value }: Bound) {
		const slack = this.addColumn();
		const row = new Map([
			[variable, Fraction.of(1)],
			[slack, Fraction.of(atMost ? 1 : -1)],
		]);
		// The bounded variable may be basic, solved for by another row.
		let rest = value;
		const basic = this.basis.indexOf(variable);
		if (basic !== -1) {
			row.delete(variable);
			at(this.rows, basic).forEach((coefficient, c) => {
				if (c === variable || coefficient.isZero()) return;
				row.set(c, (row.get(c) ?? Fraction.zero).minus(coefficient));
			});
			rest = rest.minus(at(this.values, basic));
		}
		// The slack starts as the row's basic variable when that meets the row;
		// otherwise an artificial variable does.
		const sign = Fraction.of(rest.isNegative() ? -1 : 1);
		const signed = new Map(
			[...row].map(([c, coefficient]) => [c, coefficient.times(sign)]),
		);
		this.addRow(
			signed,
			rest.times(sign),
			signed.get(slack)?.isPositive() ? slack : undefined,
		);
	}

	/**
	 * Moves to a basis that meets every row with only the real variables;
	 * false when there is none.
	 */
	findFeasible(): boolean {
		const starting = this.basis.filter((v) => this.artificial.has(v));
		if (starting.length === 0) return true;
		const objective = new Map(starting.map((v) => [v, Fraction.of(1)]));
		if (this.minimize(objective).isPositive()) return false;
		// An artificial variable still in the basis is at 0: it is swapped for a
		// real one, or else its row says nothing the others don't, and goes.
		for (let r = this.rows.length - 1; r >= 0; r--) {
			if (!this.artificial.has(at(this.basis, r))) continue;
			const real = at(this.rows, r).findIndex(
				(coefficient, c) => !this.artificial.has(c) && !coefficient.isZero(),
			);
			if (real === -1) {
				this.rows.splice(r, 1);
				this.values.splice(r, 1);
				this.basis.splice(r, 1);
			} else this.pivot(r, real);
		}
		return true;
	}

	/**
	 * Minimizes `objective` and returns its least value. Every variable that
	 * would raise it from there is kept at 0 until `reopen`, so later
	 * objectives keep it at its least.
	 */
	minimize(objective: Linear): Fraction {
		for (;;) {
			const costs = this.reducedCosts(objective);
			const entering = costs.findIndex(
				(cost, c) => this.open[c] && cost.isNegative(),
			);
			if (entering === -1) {
				costs.forEach((cost, c) => {
					if (cost.isPositive()) this.open[c] = false;
				});
				return this.valueOf(objective);
			}
			this.pivot(this.leaving(entering), entering);
		}
	}

	/** The value of each variable in the current basis. */
	solution(): Fraction[] {
		const x = this.open.map(() => Fraction.zero);
		this.basis.forEach((variable, r) => {
			x[variable] = at(this.values, r);
		});
		return x;
	}

	/** Adds a variable, at 0 in every row so far, and returns its index. */
	private addColumn(): number {
		for (const row of this.rows) row.push(Fraction.zero);
		this.open.push(true);
		return this.open.length - 1;
	}

	/**
	 * Adds the row `expression = value`, with `value` at least 0, solving for
	 * `start`; or for a new artificial variable when `start` is undefined.
	 */
	private addRow(expression: Linear, value: Fraction, start?: number) {
		const basic = start ?? this.addColumn();
		if (start === undefined) {
			this.artificial.add(basic);
			this.open[basic] = false;
		}
		const by =
			start === undefined
				? Fraction.of(1)
				: (expression.get(start) ?? Fraction.of(1));
		const row = this.open.map(() => Fraction.zero);
		for (const [variable, coefficient] of expression) {
			row[variable] = coefficient.dividedBy(by);
		}
		row[basic] = Fraction.of(1);
		this.rows.push(row);
		this.values.push(value.dividedBy(by));
		this.basis.push(basic);
	}

	/** How much `objective` changes for each variable raised from 0 by 1. */
	private reducedCosts(objective: Linear): Fraction[] {
		const costs = this.open.map((_, c) => objective.get(c) ?? Fraction.zero);
		this.basis.forEach((variable, r) => {
			const cost = objective.get(variable);
			if (!cost || cost.isZero()) return;
			at(this.rows, r).forEach((coefficient, c) => {
				if (!coefficient.isZero()) {
					costs[c] = at(costs, c).minus(cost.times(coefficient));
				}
			});
		});
		return costs;
	}

	/**
	 * The row whose basic variable leaves when `entering` enters: the one that
	 * reaches 0 first, and of those the one with the lowest variable. Throws
	 * when none does, as the objective then has no least value.
	 */
	private leaving(entering: number): number {
		let leaving = -1;
		let least = Fraction.zero;
		this.rows.forEach((row, r) => {
			const coefficient = at(row, entering);
			if (!coefficient.isPositive()) return;
			const ratio = at(this.values, r).dividedBy(coefficient);
			const difference = leaving === -1 ? null : ratio.minus(least);
			if (
				difference === null ||
				difference.isNegative() ||
				(difference.isZero() && at(this.basis, r) < at(this.basis, leaving))
			) {
				leaving = r;
				least = ratio;
			}
		});
		if (leaving === -1) throw new Error("The objective has no least value");
		return leaving;
	}

	/** Makes `entering` the basic variable of the row at `r`. */
	private pivot(r: number, entering: number) {
		const pivotRow = at(this.rows, r);
		const pivot = at(pivotRow, entering);
		const scaled = pivotRow.map((value) =>
			value.isZero() ? value : value.dividedBy(pivot),
		);
		const value = at(this.values, r).dividedBy(pivot);
		this.rows = this.rows.map((row, i) => {
			if (i === r) return scaled;
			const factor = at(row, entering);
			if (factor.isZero()) return row;
			this.values[i] = at(this.values, i).minus(factor.times(value));
			return row.map((entry, c) => {
				const by = at(scaled, c);
				return by.isZero() ? entry : entry.minus(factor.times(by));
			});
		});
		this.values[r] = value;
		this.basis[r] = entering;
	}

	private valueOf(objective: Linear): Fraction {
		let value = Fraction.zero;
		this.basis.forEach((variable, r) => {
			const cost = objective.get(variable);
			if (cost) value = value.plus(cost.times(at(this.values, r)));
		});
		return value;
	}
}

/** The entry at `index` of `list`, which must have one. */
function at<T>(list: readonly T[], index: number): T {
	const entry = list[index];
	if (entry === undefined) throw new Error(`Nothing at ${index}`);
	return entry;
}
